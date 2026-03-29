const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');
const requireRoles = require('../middlewares/requireRoles');

const router = express.Router();

const BASE_EXPERIMENT_SELECT =
  `SELECT e.id, e.lab_key, e.lab_status, e.title, e.description, e.difficulty, e.score, e.course_id,
          c.title AS course_title, e.docker_image, e.manifest_path, e.compose_path, e.entry_path, e.host_port, e.create_time
   FROM \`experiment\` e
   LEFT JOIN \`course\` c ON c.id = e.course_id`;

function canViewDraft(user) {
  return user?.role === 'teacher' || user?.role === 'admin';
}

function buildVisibleExperimentWhere(user) {
  const where = [];
  const params = [];

  if (!canViewDraft(user)) {
    where.push('(e.lab_status IS NULL OR e.lab_status <> "draft")');
  }

  return {
    whereSql: where.length > 0 ? ` WHERE ${where.join(' AND ')}` : '',
    params
  };
}

function normalizeHostPort(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeCourseId(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const { whereSql, params } = buildVisibleExperimentWhere(req.user);
    const courseId = normalizeCourseId(req.query.course_id ?? req.query.courseId);
    if (courseId) {
      const connector = whereSql ? ' AND ' : ' WHERE ';
      const sql = `${BASE_EXPERIMENT_SELECT}${whereSql}${connector}e.course_id = ? ORDER BY e.id DESC`;
      params.push(courseId);
      const rows = await db.query(sql, params);
      return res.status(200).json({ success: true, data: rows });
    }

    const rows = await db.query(`${BASE_EXPERIMENT_SELECT}${whereSql} ORDER BY e.id DESC`, params);
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.get('/my/progress', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT experiment_id,
              COUNT(*) AS submit_count,
              MAX(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS solved,
              SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_count,
              MAX(submit_time) AS last_submit_time
       FROM \`flag_submission\`
       WHERE user_id = ?
       GROUP BY experiment_id`,
      [req.user.id]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.get('/my/summary', authenticateToken, async (req, res, next) => {
  try {
    const { whereSql, params } = buildVisibleExperimentWhere(req.user);
    const visibleRows = await db.query(`SELECT e.id FROM \`experiment\` e${whereSql}`, params);
    const experimentIds = visibleRows
      .map((row) => Number(row.id))
      .filter((id) => Number.isFinite(id) && id > 0);

    if (experimentIds.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          total: 0,
          completed: 0,
          in_progress: 0,
          not_started: 0,
          status_by_experiment: {}
        }
      });
    }

    const idPlaceholders = experimentIds.map(() => '?').join(', ');

    const progressRows = await db.query(
      `SELECT experiment_id,
              COUNT(*) AS submit_count,
              MAX(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS solved
       FROM \`flag_submission\`
       WHERE user_id = ? AND experiment_id IN (${idPlaceholders})
       GROUP BY experiment_id`,
      [req.user.id, ...experimentIds]
    );

    const runningRows = await db.query(
      `SELECT DISTINCT experiment_id
       FROM \`lab_instance\`
       WHERE user_id = ? AND status = 'running' AND experiment_id IN (${idPlaceholders})`,
      [req.user.id, ...experimentIds]
    );

    const progressByExperiment = new Map();
    for (const row of progressRows) {
      const experimentId = Number(row.experiment_id);
      if (!Number.isFinite(experimentId) || experimentId <= 0) continue;
      progressByExperiment.set(experimentId, {
        submitCount: Number(row.submit_count || 0),
        solved: Number(row.solved || 0) === 1
      });
    }

    const runningExperimentSet = new Set(
      runningRows
        .map((row) => Number(row.experiment_id))
        .filter((id) => Number.isFinite(id) && id > 0)
    );

    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    const statusByExperiment = {};

    for (const experimentId of experimentIds) {
      const progress = progressByExperiment.get(experimentId);
      const solved = Boolean(progress?.solved);
      const hasSubmit = Number(progress?.submitCount || 0) > 0;
      const running = runningExperimentSet.has(experimentId);

      let status = 'not_started';
      if (solved) {
        status = 'completed';
        completed += 1;
      } else if (running || hasSubmit) {
        status = 'in_progress';
        inProgress += 1;
      } else {
        notStarted += 1;
      }

      statusByExperiment[experimentId] = status;
    }

    res.status(200).json({
      success: true,
      data: {
        total: experimentIds.length,
        completed,
        in_progress: inProgress,
        not_started: notStarted,
        status_by_experiment: statusByExperiment
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(`${BASE_EXPERIMENT_SELECT} WHERE e.id = ?`, [req.params.id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: '实验不存在' });
    }

    const experiment = rows[0];
    if (!canViewDraft(req.user) && experiment.lab_status === 'draft') {
      return res.status(404).json({ success: false, message: '实验不存在' });
    }

    res.status(200).json({ success: true, data: experiment });
  } catch (error) {
    next(error);
  }
});

router.post('/', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const {
      lab_key,
      lab_status,
      title,
      description,
      difficulty,
      flag,
      score,
      course_id,
      docker_image,
      manifest_path,
      compose_path,
      entry_path,
      host_port
    } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: '实验名称不能为空' });
    }

    const courseId = normalizeCourseId(course_id);
    if (course_id !== undefined && course_id !== null && course_id !== '' && !courseId) {
      return res.status(400).json({ success: false, message: '课程ID不合法' });
    }

    const result = await db.query(
      `INSERT INTO \`experiment\` (
         lab_key, lab_status, title, description, difficulty, flag, score, course_id, docker_image, manifest_path, compose_path, entry_path, host_port
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        lab_key || null,
        lab_status || 'manual',
        title,
        description || null,
        difficulty || null,
        flag || null,
        score || 0,
        courseId,
        docker_image || null,
        manifest_path || null,
        compose_path || null,
        entry_path || '/',
        normalizeHostPort(host_port)
      ]
    );

    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const {
      lab_key,
      lab_status,
      title,
      description,
      difficulty,
      flag,
      score,
      course_id,
      docker_image,
      manifest_path,
      compose_path,
      entry_path,
      host_port
    } = req.body;

    const courseId = normalizeCourseId(course_id);
    if (course_id !== undefined && course_id !== null && course_id !== '' && !courseId) {
      return res.status(400).json({ success: false, message: '课程ID不合法' });
    }

    await db.query(
      `UPDATE \`experiment\`
       SET lab_key = COALESCE(?, lab_key),
           lab_status = COALESCE(?, lab_status),
           title = COALESCE(?, title),
           description = COALESCE(?, description),
           difficulty = COALESCE(?, difficulty),
           flag = COALESCE(?, flag),
           score = COALESCE(?, score),
           course_id = COALESCE(?, course_id),
           docker_image = COALESCE(?, docker_image),
           manifest_path = COALESCE(?, manifest_path),
           compose_path = COALESCE(?, compose_path),
           entry_path = COALESCE(?, entry_path),
           host_port = COALESCE(?, host_port)
       WHERE id = ?`,
      [
        lab_key ?? null,
        lab_status ?? null,
        title ?? null,
        description ?? null,
        difficulty ?? null,
        flag ?? null,
        score ?? null,
        course_id === undefined ? null : courseId,
        docker_image ?? null,
        manifest_path ?? null,
        compose_path ?? null,
        entry_path ?? null,
        host_port === undefined ? null : normalizeHostPort(host_port),
        req.params.id
      ]
    );

    res.status(200).json({ success: true, message: '实验更新成功' });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM `experiment` WHERE id = ?', [req.params.id]);
    res.status(200).json({ success: true, message: '实验删除成功' });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/submissions/my', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT id, experiment_id, submitted_flag, is_correct, submit_time
       FROM \`flag_submission\`
       WHERE user_id = ? AND experiment_id = ?
       ORDER BY id DESC
       LIMIT 30`,
      [req.user.id, req.params.id]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/steps', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      'SELECT id, experiment_id, title, content, sort_order FROM `experiment_step` WHERE experiment_id = ? ORDER BY sort_order ASC, id ASC',
      [req.params.id]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/steps', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const { title, content, sort_order } = req.body;
    if (!title) {
      return res.status(400).json({ success: false, message: '步骤标题不能为空' });
    }

    const result = await db.query(
      `INSERT INTO \`experiment_step\` (experiment_id, title, content, sort_order)
       VALUES (?, ?, ?, ?)`,
      [req.params.id, title, content || null, sort_order || 0]
    );

    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    next(error);
  }
});

router.put('/steps/:stepId', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const { title, content, sort_order } = req.body;
    await db.query(
      `UPDATE \`experiment_step\`
       SET title = COALESCE(?, title),
           content = COALESCE(?, content),
           sort_order = COALESCE(?, sort_order)
       WHERE id = ?`,
      [title ?? null, content ?? null, sort_order ?? null, req.params.stepId]
    );
    res.status(200).json({ success: true, message: '实验步骤更新成功' });
  } catch (error) {
    next(error);
  }
});

router.delete('/steps/:stepId', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    await db.query('DELETE FROM `experiment_step` WHERE id = ?', [req.params.stepId]);
    res.status(200).json({ success: true, message: '实验步骤删除成功' });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/questions', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      'SELECT id, experiment_id, question_text, score FROM `question` WHERE experiment_id = ? ORDER BY id ASC',
      [req.params.id]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/questions', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const { question_text, answer, score } = req.body;
    if (!question_text || !answer) {
      return res.status(400).json({ success: false, message: '题目和答案不能为空' });
    }
    const result = await db.query(
      'INSERT INTO `question` (experiment_id, question_text, answer, score) VALUES (?, ?, ?, ?)',
      [req.params.id, question_text, answer, score || 0]
    );
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/submit-flag', authenticateToken, async (req, res, next) => {
  try {
    const submittedFlag = req.body.submitted_flag || req.body.flag;
    if (!submittedFlag) {
      return res.status(400).json({ success: false, message: '提交 Flag 不能为空' });
    }

    const expRows = await db.query('SELECT id, flag, score FROM `experiment` WHERE id = ? LIMIT 1', [req.params.id]);
    if (expRows.length === 0) {
      return res.status(404).json({ success: false, message: '实验不存在' });
    }

    const isCorrect = expRows[0].flag === submittedFlag;
    await db.query(
      `INSERT INTO \`flag_submission\` (user_id, experiment_id, submitted_flag, is_correct)
       VALUES (?, ?, ?, ?)`,
      [req.user.id, req.params.id, submittedFlag, isCorrect ? 1 : 0]
    );

    res.status(200).json({
      success: true,
      data: {
        is_correct: isCorrect,
        score: isCorrect ? expRows[0].score : 0
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
