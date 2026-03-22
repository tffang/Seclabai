const express = require('express');
const multer = require('multer');
const path = require('path');
const db = require('../db');
const config = require('../config');
const authenticateToken = require('../middlewares/authenticateToken');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.upload.directory),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});
const upload = multer({ storage });

function normalizeCourse(row) {
  return {
    id: row.id,
    title: row.title,
    name: row.title,
    description: row.description,
    video_url: row.video_url,
    ppt_url: row.ppt_url,
    manual_url: row.manual_url,
    teacher_id: row.teacher_id,
    teacher_name: row.teacher_name || null,
    create_time: row.create_time
  };
}

router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const title = req.body.title || req.body.name;
    const description = req.body.description || null;
    const videoUrl = req.body.video_url || null;
    const pptUrl = req.body.ppt_url || null;
    const manualUrl = req.body.manual_url || null;
    const teacherId = req.body.teacher_id ?? req.user.id;

    if (!title) {
      return res.status(400).json({ success: false, message: '课程标题不能为空' });
    }

    const result = await db.query(
      `INSERT INTO \`course\` (title, description, video_url, ppt_url, manual_url, teacher_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [title, description, videoUrl, pptUrl, manualUrl, teacherId]
    );

    const rows = await db.query(
      `SELECT c.*, u.name AS teacher_name
       FROM \`course\` c
       LEFT JOIN \`user\` u ON u.id = c.teacher_id
       WHERE c.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      data: normalizeCourse(rows[0])
    });
  } catch (error) {
    next(error);
  }
});

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT c.*, u.name AS teacher_name
       FROM \`course\` c
       LEFT JOIN \`user\` u ON u.id = c.teacher_id
       ORDER BY c.id DESC`
    );

    res.status(200).json({
      success: true,
      data: rows.map(normalizeCourse)
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT c.*, u.name AS teacher_name
       FROM \`course\` c
       LEFT JOIN \`user\` u ON u.id = c.teacher_id
       WHERE c.id = ?`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: '课程不存在' });
    }

    res.status(200).json({
      success: true,
      data: normalizeCourse(rows[0])
    });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', authenticateToken, async (req, res, next) => {
  try {
    const id = req.params.id;
    const title = req.body.title || req.body.name || null;
    const description = req.body.description ?? null;
    const videoUrl = req.body.video_url ?? null;
    const pptUrl = req.body.ppt_url ?? null;
    const manualUrl = req.body.manual_url ?? null;
    const teacherId = req.body.teacher_id ?? null;

    const exists = await db.query('SELECT id FROM `course` WHERE id = ? LIMIT 1', [id]);
    if (exists.length === 0) {
      return res.status(404).json({ success: false, message: '课程不存在' });
    }

    await db.query(
      `UPDATE \`course\`
       SET title = COALESCE(?, title),
           description = COALESCE(?, description),
           video_url = COALESCE(?, video_url),
           ppt_url = COALESCE(?, ppt_url),
           manual_url = COALESCE(?, manual_url),
           teacher_id = COALESCE(?, teacher_id)
       WHERE id = ?`,
      [title, description, videoUrl, pptUrl, manualUrl, teacherId, id]
    );

    const rows = await db.query(
      `SELECT c.*, u.name AS teacher_name
       FROM \`course\` c
       LEFT JOIN \`user\` u ON u.id = c.teacher_id
       WHERE c.id = ?`,
      [id]
    );

    res.status(200).json({
      success: true,
      data: normalizeCourse(rows[0])
    });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/upload-video', authenticateToken, upload.single('video'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '缺少视频文件' });
    }
    const id = req.params.id;
    const url = `http://localhost:${config.server.port}/${config.upload.directory}/${req.file.filename}`;
    await db.query('UPDATE `course` SET video_url = ? WHERE id = ?', [url, id]);
    res.status(200).json({ success: true, data: { videoUrl: url } });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/upload-ppt', authenticateToken, upload.single('ppt'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '缺少PPT文件' });
    }
    const id = req.params.id;
    const url = `http://localhost:${config.server.port}/${config.upload.directory}/${req.file.filename}`;
    await db.query('UPDATE `course` SET ppt_url = ? WHERE id = ?', [url, id]);
    res.status(200).json({ success: true, data: { pptUrl: url } });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/upload-manual', authenticateToken, upload.single('manual'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '缺少手册文件' });
    }
    const id = req.params.id;
    const url = `http://localhost:${config.server.port}/${config.upload.directory}/${req.file.filename}`;
    await db.query('UPDATE `course` SET manual_url = ? WHERE id = ?', [url, id]);
    res.status(200).json({ success: true, data: { manualUrl: url } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
