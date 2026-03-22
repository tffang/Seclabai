const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');
const requireRoles = require('../middlewares/requireRoles');

const router = express.Router();

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      'SELECT id, title, content, source, create_time FROM `knowledge_document` ORDER BY id DESC'
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.post('/', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const { title, content, source } = req.body;
    if (!title) {
      return res.status(400).json({ success: false, message: '文档标题不能为空' });
    }

    const result = await db.query(
      'INSERT INTO `knowledge_document` (title, content, source) VALUES (?, ?, ?)',
      [title, content || null, source || null]
    );
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
