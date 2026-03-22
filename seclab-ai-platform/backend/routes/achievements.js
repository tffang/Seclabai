const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');
const requireRoles = require('../middlewares/requireRoles');

const router = express.Router();

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query('SELECT id, name, description, icon FROM `achievement` ORDER BY id ASC');
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.post('/', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const { name, description, icon } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: '成就名称不能为空' });
    }
    const result = await db.query(
      'INSERT INTO `achievement` (name, description, icon) VALUES (?, ?, ?)',
      [name, description || null, icon || null]
    );
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    next(error);
  }
});

router.get('/my', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT ua.id, ua.unlock_time, a.name, a.description, a.icon
       FROM \`user_achievement\` ua
       JOIN \`achievement\` a ON a.id = ua.achievement_id
       WHERE ua.user_id = ?
       ORDER BY ua.unlock_time DESC`,
      [req.user.id]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.post('/unlock/:achievementId', authenticateToken, async (req, res, next) => {
  try {
    await db.query(
      'INSERT IGNORE INTO `user_achievement` (user_id, achievement_id) VALUES (?, ?)',
      [req.user.id, req.params.achievementId]
    );
    res.status(200).json({ success: true, message: '成就解锁成功' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
