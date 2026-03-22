const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');

const router = express.Router();

router.post('/chat', authenticateToken, async (req, res, next) => {
  try {
    const question = req.body.question || '';
    if (!question.trim()) {
      return res.status(400).json({ success: false, message: '问题不能为空' });
    }

    const answer = `已收到你的问题：${question}。当前为数据库文档对齐版本，后续可接入真实AI服务。`;
    const result = await db.query(
      'INSERT INTO `ai_chat_record` (user_id, question, answer) VALUES (?, ?, ?)',
      [req.user.id, question, answer]
    );

    res.status(200).json({
      success: true,
      data: {
        id: result.insertId,
        question,
        answer
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/history', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      'SELECT id, question, answer, create_time FROM `ai_chat_record` WHERE user_id = ? ORDER BY id DESC',
      [req.user.id]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
