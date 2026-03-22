const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');
const requireRoles = require('../middlewares/requireRoles');

const router = express.Router();

const BASE_EXPERIMENT_SELECT =
  'SELECT id, lab_key, lab_status, title, description, difficulty, score, docker_image, manifest_path, compose_path, entry_path, host_port, create_time FROM `experiment`';

function canViewDraft(user) {
  return user?.role === 'teacher' || user?.role === 'admin';
}

function normalizeHostPort(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const sql = canViewDraft(req.user)
      ? `${BASE_EXPERIMENT_SELECT} ORDER BY id DESC`
      : `${BASE_EXPERIMENT_SELECT} WHERE lab_status IS NULL OR lab_status <> "draft" ORDER BY id DESC`;
    const rows = await db.query(sql);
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

router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(`${BASE_EXPERIMENT_SELECT} WHERE id = ?`, [req.params.id]);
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
      docker_image,
      manifest_path,
      compose_path,
      entry_path,
      host_port
    } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: '实验名称不能为空' });
    }

    const result = await db.query(
      `INSERT INTO \`experiment\` (
         lab_key, lab_status, title, description, difficulty, flag, score, docker_image, manifest_path, compose_path, entry_path, host_port
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        lab_key || null,
        lab_status || 'manual',
        title,
        description || null,
        difficulty || null,
        flag || null,
        score || 0,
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
      docker_image,
      manifest_path,
      compose_path,
      entry_path,
      host_port
    } = req.body;

    await db.query(
      `UPDATE \`experiment\`
       SET lab_key = COALESCE(?, lab_key),
           lab_status = COALESCE(?, lab_status),
           title = COALESCE(?, title),
           description = COALESCE(?, description),
           difficulty = COALESCE(?, difficulty),
           flag = COALESCE(?, flag),
           score = COALESCE(?, score),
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
