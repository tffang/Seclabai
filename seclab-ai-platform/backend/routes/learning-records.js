const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');

const router = express.Router();

router.get('/courses/my', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT r.*, c.title AS course_title
       FROM \`user_course_record\` r
       JOIN \`course\` c ON c.id = r.course_id
       WHERE r.user_id = ?
       ORDER BY r.update_time DESC`,
      [req.user.id]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

router.put('/courses/:courseId/progress', authenticateToken, async (req, res, next) => {
  try {
    const courseId = req.params.courseId;
    const progress = Number.parseInt(req.body.progress, 10) || 0;
    const lastVideoTime = Number.parseInt(req.body.last_video_time, 10) || 0;
    const finishStatus = req.body.finish_status ? 1 : 0;

    await db.query(
      `INSERT INTO \`user_course_record\` (user_id, course_id, progress, last_video_time, finish_status)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         progress = VALUES(progress),
         last_video_time = VALUES(last_video_time),
         finish_status = VALUES(finish_status),
         update_time = CURRENT_TIMESTAMP`,
      [req.user.id, courseId, progress, lastVideoTime, finishStatus]
    );

    res.status(200).json({ success: true, message: '学习进度更新成功' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
