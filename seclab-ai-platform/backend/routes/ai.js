const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');
const requireRoles = require('../middlewares/requireRoles');
const ragService = require('../services/rag-service');

const router = express.Router();

function toPositiveInt(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

function normalizeSummary(text, maxLength = 120) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength)}...`;
}

async function fetchExperimentContext(experimentId) {
  const id = toPositiveInt(experimentId);
  if (!id) return null;

  const [experimentRows, stepRows, questionRows] = await Promise.all([
    db.query('SELECT id, title, description FROM `experiment` WHERE id = ? LIMIT 1', [id]),
    db.query('SELECT title, content FROM `experiment_step` WHERE experiment_id = ? ORDER BY sort_order ASC, id ASC LIMIT 6', [id]),
    db.query('SELECT question_text FROM `question` WHERE experiment_id = ? ORDER BY id ASC LIMIT 5', [id])
  ]);

  if (!Array.isArray(experimentRows) || experimentRows.length === 0) {
    return null;
  }

  const experiment = experimentRows[0];
  const stepsSummary = stepRows
    .map((item) => normalizeSummary(`${item.title || ''} ${item.content || ''}`, 80))
    .filter(Boolean)
    .join(' | ');
  const questionsSummary = questionRows
    .map((item) => normalizeSummary(item.question_text, 80))
    .filter(Boolean)
    .join(' | ');

  return {
    id: experiment.id,
    title: experiment.title || '',
    description: experiment.description || '',
    stepsSummary,
    questionsSummary
  };
}

async function fetchRecentHistory(userId, limit = 4) {
  const safeLimit = Math.max(1, Math.min(10, toPositiveInt(limit) || 4));
  const rows = await db.query(
    `SELECT question, answer
     FROM \`ai_chat_record\`
     WHERE user_id = ?
     ORDER BY id DESC
     LIMIT ${safeLimit}`,
    [userId]
  );

  const ordered = [...rows].reverse();
  const history = [];

  for (const row of ordered) {
    const question = String(row.question || '').trim();
    const answer = String(row.answer || '').trim();
    if (question) {
      history.push({ role: 'user', content: question });
    }
    if (answer) {
      history.push({ role: 'assistant', content: answer });
    }
  }

  return history;
}

router.get('/status', authenticateToken, async (req, res, next) => {
  try {
    const status = await ragService.getStatus();
    res.status(200).json({
      success: true,
      data: {
        ...status,
        canReindex: req.user.role === 'teacher' || req.user.role === 'admin'
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post('/reindex', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const summary = await ragService.rebuildIndex({ requestedBy: req.user.id });
    res.status(200).json({
      success: true,
      message: 'RAG 索引重建完成',
      data: summary
    });
  } catch (error) {
    next(error);
  }
});

router.post('/chat', authenticateToken, async (req, res, next) => {
  try {
    const question = String(req.body.question || '').trim();
    if (!question) {
      return res.status(400).json({ success: false, message: '问题不能为空' });
    }

    const topK = toPositiveInt(req.body.top_k || req.body.topK);
    const experimentId = toPositiveInt(req.body.experiment_id || req.body.experimentId);

    const [experimentContext, history] = await Promise.all([
      fetchExperimentContext(experimentId),
      Array.isArray(req.body.history) ? Promise.resolve(req.body.history) : fetchRecentHistory(req.user.id, 4)
    ]);

    const ragResult = await ragService.answerQuestion({
      question,
      topK,
      history,
      experimentContext
    });

    const result = await db.query(
      'INSERT INTO `ai_chat_record` (user_id, question, answer) VALUES (?, ?, ?)',
      [req.user.id, question, ragResult.answer]
    );

    res.status(200).json({
      success: true,
      data: {
        id: result.insertId,
        question,
        answer: ragResult.answer,
        mode: ragResult.mode,
        model: ragResult.model,
        usage: ragResult.usage || null,
        sources: ragResult.sources || [],
        experiment: experimentContext ? { id: experimentContext.id, title: experimentContext.title } : null
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/history', authenticateToken, async (req, res, next) => {
  try {
    const limit = Math.max(1, Math.min(100, toPositiveInt(req.query.limit) || 30));
    const rows = await db.query(
      `SELECT id, question, answer, create_time
       FROM \`ai_chat_record\`
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT ${limit}`,
      [req.user.id]
    );

    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
