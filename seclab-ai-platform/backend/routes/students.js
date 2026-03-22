const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const config = require('../config');
const authenticateToken = require('../middlewares/authenticateToken');

const router = express.Router();

function toStudentDTO(row) {
  return {
    id: row.id,
    studentId: row.student_id,
    student_id: row.student_id,
    name: row.name,
    gender: row.gender,
    major: row.major,
    role: row.role,
    createTime: row.create_time,
    create_time: row.create_time,
    classId: (row.student_id || '').slice(0, 6),
    className: `${(row.student_id || '').slice(0, 4)}级`,
    status: 'active'
  };
}

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const page = Number.parseInt(req.query.page, 10) || 1;
    const pageSize = Number.parseInt(req.query.pageSize, 10) || 10;
    const keyword = req.query.keyword || '';
    const major = req.query.major || '';

    let where = 'WHERE role = "student"';
    const params = [];

    if (keyword) {
      where += ' AND (name LIKE ? OR student_id LIKE ?)';
      const like = `%${keyword}%`;
      params.push(like, like);
    }
    if (major) {
      where += ' AND major = ?';
      params.push(major);
    }

    const totalRows = await db.query(`SELECT COUNT(*) AS count FROM \`user\` ${where}`, params);
    const total = totalRows[0].count;

    const list = await db.query(
      `SELECT id, student_id, name, gender, major, role, create_time
       FROM \`user\`
       ${where}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize]
    );

    res.status(200).json({
      success: true,
      data: list.map(toStudentDTO),
      total
    });
  } catch (error) {
    next(error);
  }
});

router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const studentId = req.body.studentId || req.body.student_id;
    const name = req.body.name;
    const gender = req.body.gender || null;
    const major = req.body.major || null;
    const password = req.body.password || '123456';

    if (!studentId || !name) {
      return res.status(400).json({
        success: false,
        message: '缺少必填字段: studentId/name'
      });
    }

    const exists = await db.query('SELECT id FROM `user` WHERE student_id = ? LIMIT 1', [studentId]);
    if (exists.length > 0) {
      return res.status(400).json({ success: false, message: '学号已存在' });
    }

    const hashed = await bcrypt.hash(password, config.bcrypt.saltRounds);
    const result = await db.query(
      `INSERT INTO \`user\` (student_id, name, gender, major, password, role)
       VALUES (?, ?, ?, ?, ?, 'student')`,
      [studentId, name, gender, major, hashed]
    );

    const rows = await db.query(
      'SELECT id, student_id, name, gender, major, role, create_time FROM `user` WHERE id = ?',
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      data: toStudentDTO(rows[0])
    });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', authenticateToken, async (req, res, next) => {
  try {
    const id = req.params.id;
    const studentId = req.body.studentId || req.body.student_id || null;
    const name = req.body.name ?? null;
    const gender = req.body.gender ?? null;
    const major = req.body.major ?? null;

    const exists = await db.query('SELECT id FROM `user` WHERE id = ? AND role = "student" LIMIT 1', [id]);
    if (exists.length === 0) {
      return res.status(404).json({ success: false, message: '学生不存在' });
    }

    if (studentId) {
      const duplicate = await db.query(
        'SELECT id FROM `user` WHERE student_id = ? AND id <> ? LIMIT 1',
        [studentId, id]
      );
      if (duplicate.length > 0) {
        return res.status(400).json({ success: false, message: '学号已被占用' });
      }
    }

    await db.query(
      `UPDATE \`user\`
       SET student_id = COALESCE(?, student_id),
           name = COALESCE(?, name),
           gender = COALESCE(?, gender),
           major = COALESCE(?, major)
       WHERE id = ?`,
      [studentId, name, gender, major, id]
    );

    const rows = await db.query(
      'SELECT id, student_id, name, gender, major, role, create_time FROM `user` WHERE id = ?',
      [id]
    );

    res.status(200).json({
      success: true,
      data: toStudentDTO(rows[0])
    });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const id = req.params.id;
    const exists = await db.query('SELECT id FROM `user` WHERE id = ? AND role = "student" LIMIT 1', [id]);
    if (exists.length === 0) {
      return res.status(404).json({ success: false, message: '学生不存在' });
    }

    await db.query('DELETE FROM `user` WHERE id = ?', [id]);
    res.status(200).json({ success: true, message: '学生删除成功' });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', authenticateToken, async (req, res) => {
  res.status(200).json({
    success: true,
    message: '当前数据库文档未定义用户状态字段，已保持角色不变'
  });
});

module.exports = router;
