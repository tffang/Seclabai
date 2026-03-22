const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');
const requireRoles = require('../middlewares/requireRoles');

const router = express.Router();

router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const { content } = req.body;
    if (!content) {
      return res.status(400).json({ success: false, message: '反馈内容不能为空' });
    }
    const result = await db.query(
      'INSERT INTO `feedback` (user_id, content, status) VALUES (?, ?, ?)',
      [req.user.id, content, 'pending']
    );
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    next(error);
  }
});

router.get('/my', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      'SELECT id, content, status, create_time FROM `feedback` WHERE user_id = ? ORDER BY id DESC',
      [req.user.id]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.get('/', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT f.*, u.name AS user_name, u.student_id
       FROM \`feedback\` f
       JOIN \`user\` u ON u.id = f.user_id
       ORDER BY f.id DESC`
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const status = req.body.status || 'processed';
    await db.query('UPDATE `feedback` SET status = ? WHERE id = ?', [status, req.params.id]);
    res.status(200).json({ success: true, message: '反馈状态更新成功' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
