const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');
const requireRoles = require('../middlewares/requireRoles');
const {
  loadRuntimeMeta,
  startLabRuntime,
  stopLabRuntime,
  shouldAutoStop,
  computeCooldownRemainingSeconds,
  buildTargetUrl
} = require('../services/lab-runtime');

const router = express.Router();

function normalizeStatus(status) {
  const raw = String(status || '').trim().toLowerCase();
  if (!raw) return 'running';
  if (raw === 'running' || raw === 'stopped' || raw === 'error') {
    return raw;
  }
  return 'running';
}

function mapInstance(row) {
  return {
    ...row,
    target_url: row.container_ip || '',
    entry_path: row.entry_path || '/',
    host_port: row.host_port || null,
    cooldown_remaining_seconds: Number(row.cooldown_remaining_seconds || 0),
    cooldown_total_seconds: Number(row.cooldown_total_seconds || 0)
  };
}

async function getExperimentById(experimentId) {
  const rows = await db.query(
    `SELECT id, lab_key, lab_status, title, entry_path, host_port, compose_path, manifest_path
     FROM \`experiment\`
     WHERE id = ?
     LIMIT 1`,
    [experimentId]
  );
  return rows[0] || null;
}

async function getMyRunningInstances(userId) {
  return db.query(
    `SELECT li.id,
            li.user_id,
            li.experiment_id,
            li.container_id,
            li.container_ip,
            li.status,
            li.start_time,
            li.stop_time,
            li.update_time,
            e.title AS experiment_title,
            e.lab_key,
            e.entry_path,
            e.host_port,
            e.compose_path,
            e.manifest_path
     FROM \`lab_instance\` li
     LEFT JOIN \`experiment\` e ON e.id = li.experiment_id
     WHERE li.user_id = ? AND li.status = 'running'
     ORDER BY li.id DESC`,
    [userId]
  );
}

async function markInstanceStopped(instanceId, status = 'stopped') {
  await db.query(
    'UPDATE \`lab_instance\` SET status = ?, stop_time = CURRENT_TIMESTAMP WHERE id = ?',
    [status, instanceId]
  );
}

async function cleanupExpiredInstances(userId) {
  const runningRows = await getMyRunningInstances(userId);

  for (const row of runningRows) {
    try {
      const runtime = loadRuntimeMeta(row);
      if (!shouldAutoStop(row.start_time, runtime.autoStopMinutes)) {
        continue;
      }
      await stopLabRuntime(row, row, { force: true });
      await markInstanceStopped(row.id, 'stopped');
    } catch (error) {
      await markInstanceStopped(row.id, 'error');
    }
  }
}

router.post('/instances', authenticateToken, async (req, res, next) => {
  try {
    const experimentId = Number.parseInt(req.body.experiment_id, 10);
    if (!Number.isFinite(experimentId) || experimentId <= 0) {
      return res.status(400).json({ success: false, message: 'experiment_id 不能为空' });
    }

    const experiment = await getExperimentById(experimentId);
    if (!experiment) {
      return res.status(404).json({ success: false, message: '实验不存在' });
    }

    const canUseDraft = req.user.role === 'teacher' || req.user.role === 'admin';
    if (!canUseDraft && experiment.lab_status === 'draft') {
      return res.status(403).json({ success: false, message: '该实验尚未发布，暂不可启动' });
    }

    await cleanupExpiredInstances(req.user.id);

    const runtimeMeta = loadRuntimeMeta(experiment);
    const runningRows = await getMyRunningInstances(req.user.id);

    const sameExperiment = runningRows.find((item) => Number(item.experiment_id) === experimentId);
    if (sameExperiment) {
      return res.status(200).json({
        success: true,
        data: {
          id: sameExperiment.id,
          experiment_id: sameExperiment.experiment_id,
          status: sameExperiment.status,
          target_url: sameExperiment.container_ip || buildTargetUrl(sameExperiment.host_port, sameExperiment.entry_path),
          host_port: sameExperiment.host_port,
          entry_path: sameExperiment.entry_path,
          reused: true
        },
        message: '已存在运行中的同实验实例，直接复用'
      });
    }

    if (runningRows.length >= runtimeMeta.maxConcurrentPerUser) {
      const blocking = runningRows[0] || null;
      return res.status(409).json({
        success: false,
        message: '你当前已有运行中的实验环境，请先关闭后再启动新的实验',
        data: blocking
          ? {
              blocking_instance_id: blocking.id,
              blocking_experiment_id: blocking.experiment_id,
              blocking_experiment_title: blocking.experiment_title || ''
            }
          : null
      });
    }

    const recentRows = await db.query(
      `SELECT id, stop_time, update_time, start_time
       FROM \`lab_instance\`
       WHERE user_id = ? AND experiment_id = ? AND status = 'stopped'
       ORDER BY COALESCE(stop_time, update_time, start_time) DESC
       LIMIT 1`,
      [req.user.id, experimentId]
    );

    if (recentRows.length > 0 && runtimeMeta.cooldownSeconds > 0) {
      const latest = recentRows[0];
      const remainingSeconds = computeCooldownRemainingSeconds(
        latest.stop_time || latest.update_time || latest.start_time,
        runtimeMeta.cooldownSeconds
      );

      if (remainingSeconds > 0) {
        return res.status(429).json({
          success: false,
          message: `当前实验环境冷却中，请 ${remainingSeconds} 秒后再试`,
          data: { retry_after_seconds: remainingSeconds }
        });
      }
    }

    const runtimeResult = await startLabRuntime(experiment, req.user.id);

    const result = await db.query(
      `INSERT INTO \`lab_instance\` (user_id, experiment_id, container_id, container_ip, status)
       VALUES (?, ?, ?, ?, ?)`,
      [
        req.user.id,
        experimentId,
        runtimeResult.containerLabel || null,
        runtimeResult.targetUrl || null,
        'running'
      ]
    );

    res.status(201).json({
      success: true,
      data: {
        id: result.insertId,
        experiment_id: experimentId,
        status: normalizeStatus(req.body.status || 'running'),
        target_url: runtimeResult.targetUrl || null,
        host_port: runtimeResult.hostPort || runtimeMeta.hostPort || null,
        entry_path: runtimeResult.runtime.entryPath || experiment.entry_path || '/',
        reused: false
      }
    });
  } catch (error) {
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('access is denied') || message.includes('permission denied')) {
      return res.status(503).json({
        success: false,
        message: 'Docker 权限不足，请使用管理员终端启动后端，或重新登录系统后重试'
      });
    }
    if (message.includes('docker') || message.includes('compose')) {
      return res.status(503).json({
        success: false,
        message: '启动靶机失败，请确认 Docker Desktop 已启动并稍后重试'
      });
    }
    next(error);
  }
});

router.get('/instances/my', authenticateToken, async (req, res, next) => {
  try {
    await cleanupExpiredInstances(req.user.id);

    const rows = await db.query(
      `SELECT li.id,
              li.user_id,
              li.experiment_id,
              li.container_id,
              li.container_ip,
              li.status,
              li.start_time,
              li.stop_time,
              li.update_time,
              e.title AS experiment_title,
              e.lab_key,
              e.entry_path,
              e.host_port,
              e.compose_path,
              e.manifest_path
       FROM \`lab_instance\` li
       LEFT JOIN \`experiment\` e ON e.id = li.experiment_id
       WHERE li.user_id = ?
       ORDER BY li.id DESC`,
      [req.user.id]
    );

    const mapped = rows.map((row) => {
      const runtimeMeta = loadRuntimeMeta(row);
      const cooldownTotalSeconds = runtimeMeta.cooldownSeconds || 0;
      const cooldownAnchor = row.stop_time || row.update_time || row.start_time;
      const cooldownRemainingSeconds =
        row.status === 'stopped' && cooldownTotalSeconds > 0
          ? computeCooldownRemainingSeconds(cooldownAnchor, cooldownTotalSeconds)
          : 0;
      const fallbackUrl = row.host_port ? buildTargetUrl(row.host_port, row.entry_path) : '';
      return mapInstance({
        ...row,
        container_ip: row.container_ip || fallbackUrl,
        cooldown_total_seconds: cooldownTotalSeconds,
        cooldown_remaining_seconds: cooldownRemainingSeconds
      });
    });

    res.status(200).json({ success: true, data: mapped });
  } catch (error) {
    next(error);
  }
});

router.patch('/instances/:id/status', authenticateToken, async (req, res, next) => {
  try {
    const instanceId = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(instanceId) || instanceId <= 0) {
      return res.status(400).json({ success: false, message: '实例ID无效' });
    }

    const status = normalizeStatus(req.body.status || 'stopped');

    const rows = await db.query(
      `SELECT li.id,
              li.user_id,
              li.experiment_id,
              li.container_id,
              li.container_ip,
              li.status,
              li.start_time,
              li.stop_time,
              e.id AS experiment_id_ref,
              e.entry_path,
              e.host_port,
              e.compose_path,
              e.manifest_path
       FROM \`lab_instance\` li
       LEFT JOIN \`experiment\` e ON e.id = li.experiment_id
       WHERE li.id = ? AND li.user_id = ?
       LIMIT 1`,
      [instanceId, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: '实例不存在或无权限' });
    }

    const current = rows[0];

    if (status === 'stopped') {
      await stopLabRuntime(current, current, { force: true });
      await markInstanceStopped(instanceId, 'stopped');
      return res.status(200).json({ success: true, message: '实例状态更新成功' });
    }

    const result = await db.query(
      'UPDATE \`lab_instance\` SET status = ? WHERE id = ? AND user_id = ?',
      [status, instanceId, req.user.id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: '实例不存在或无权限' });
    }

    res.status(200).json({ success: true, message: '实例状态更新成功' });
  } catch (error) {
    next(error);
  }
});

router.get('/instances', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT li.id,
              li.user_id,
              li.experiment_id,
              li.container_id,
              li.container_ip,
              li.status,
              li.start_time,
              li.stop_time,
              li.update_time,
              u.name AS user_name,
              u.student_id,
              e.title AS experiment_title,
              e.lab_key,
              e.entry_path,
              e.host_port
       FROM \`lab_instance\` li
       LEFT JOIN \`user\` u ON u.id = li.user_id
       LEFT JOIN \`experiment\` e ON e.id = li.experiment_id
       ORDER BY li.id DESC`
    );
    res.status(200).json({ success: true, data: rows.map(mapInstance) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
