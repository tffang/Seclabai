const express = require('express');
const bcrypt = require('bcrypt');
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

function isBcryptHash(value) {
  return typeof value === 'string' && value.startsWith('$2') && value.length >= 59;
}

function normalizeUser(user) {
  return {
    id: user.id,
    username: user.name,
    studentId: user.student_id,
    student_id: user.student_id,
    name: user.name,
    gender: user.gender,
    major: user.major,
    role: user.role,
    create_time: user.create_time,
    avatar: user.avatar || null
  };
}

router.get('/me', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query('SELECT * FROM `user` WHERE id = ? LIMIT 1', [req.user.id]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: '未登录' });
    }
    res.status(200).json({
      success: true,
      data: normalizeUser(rows[0])
    });
  } catch (error) {
    next(error);
  }
});

router.put('/me', authenticateToken, async (req, res, next) => {
  try {
    const name = req.body.name ?? null;
    const studentId = req.body.studentId || req.body.student_id || null;
    const gender = req.body.gender ?? null;
    const major = req.body.major ?? null;

    if (studentId) {
      const duplicate = await db.query(
        'SELECT id FROM `user` WHERE student_id = ? AND id <> ? LIMIT 1',
        [studentId, req.user.id]
      );
      if (duplicate.length > 0) {
        return res.status(400).json({ success: false, message: '学号已被占用' });
      }
    }

    await db.query(
      `UPDATE \`user\`
       SET name = COALESCE(?, name),
           student_id = COALESCE(?, student_id),
           gender = COALESCE(?, gender),
           major = COALESCE(?, major)
       WHERE id = ?`,
      [name, studentId, gender, major, req.user.id]
    );

    const rows = await db.query('SELECT * FROM `user` WHERE id = ? LIMIT 1', [req.user.id]);
    res.status(200).json({
      success: true,
      data: {
        user: normalizeUser(rows[0])
      }
    });
  } catch (error) {
    next(error);
  }
});

router.put('/change-password', authenticateToken, async (req, res, next) => {
  try {
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword) {
      return res.status(400).json({ success: false, message: '缺少密码字段' });
    }

    const rows = await db.query('SELECT * FROM `user` WHERE id = ? LIMIT 1', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    const user = rows[0];
    let match = false;
    if (isBcryptHash(user.password)) {
      match = await bcrypt.compare(oldPassword, user.password);
    } else {
      match = oldPassword === user.password;
    }

    if (!match) {
      return res.status(400).json({ success: false, message: '原密码错误' });
    }

    const hashed = await bcrypt.hash(newPassword, config.bcrypt.saltRounds);
    await db.query('UPDATE `user` SET password = ? WHERE id = ?', [hashed, req.user.id]);

    res.status(200).json({ success: true, message: '密码修改成功' });
  } catch (error) {
    next(error);
  }
});

router.post('/upload-avatar', authenticateToken, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '缺少文件' });
    }

    const avatarUrl = `http://localhost:${config.server.port}/${config.upload.directory}/${req.file.filename}`;
    res.status(200).json({
      success: true,
      data: { avatar: avatarUrl }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/learning-stats', authenticateToken, async (req, res, next) => {
  try {
    const [courseDone] = await Promise.all([
      db.query(
        'SELECT COUNT(*) AS count FROM `user_course_record` WHERE user_id = ? AND finish_status = 1',
        [req.user.id]
      )
    ]);

    const scoreRows = await db.query(
      `SELECT COALESCE(SUM(e.score), 0) AS total
       FROM \`flag_submission\` fs
       JOIN \`experiment\` e ON e.id = fs.experiment_id
       WHERE fs.user_id = ? AND fs.is_correct = 1`,
      [req.user.id]
    );

    const rankingRows = await db.query(
      `SELECT 1 + COUNT(*) AS ranking
       FROM (
         SELECT u.id,
                COALESCE(SUM(CASE WHEN fs.is_correct = 1 THEN e.score ELSE 0 END), 0) AS total_score
         FROM \`user\` u
         LEFT JOIN \`flag_submission\` fs ON fs.user_id = u.id
         LEFT JOIN \`experiment\` e ON e.id = fs.experiment_id
         GROUP BY u.id
       ) score_board
       WHERE score_board.total_score > (
         SELECT COALESCE(SUM(CASE WHEN fs.is_correct = 1 THEN e.score ELSE 0 END), 0)
         FROM \`flag_submission\` fs
         LEFT JOIN \`experiment\` e ON e.id = fs.experiment_id
         WHERE fs.user_id = ?
       )`,
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      data: {
        completedCourses: courseDone[0].count,
        totalScore: scoreRows[0].total,
        ranking: rankingRows[0].ranking || 1,
        consecutiveDays: 0
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
