const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const config = require('../config');
const authenticateToken = require('../middlewares/authenticateToken');

const router = express.Router();

function buildLegacyClassName(classCode) {
  const normalizedCode = String(classCode || '').trim();
  if (!normalizedCode) {
    return '';
  }

  if (/^\d{6}$/.test(normalizedCode)) {
    const year = normalizedCode.slice(0, 4);
    const classNumber = Number.parseInt(normalizedCode.slice(4), 10);
    if (Number.isFinite(classNumber) && classNumber > 0) {
      return `${year}级${classNumber}班`;
    }
    return `${year}级班级`;
  }

  if (/^\d{4}$/.test(normalizedCode)) {
    return `${normalizedCode}级班级`;
  }

  return normalizedCode;
}

function toStudentDTO(row) {
  const fallbackClassCode = String(row.student_id || '').slice(0, 6);
  const classCode = row.class_code || fallbackClassCode || '';
  const className = row.class_name || buildLegacyClassName(classCode);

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
    classId: classCode,
    classCode: classCode,
    classDbId: row.class_id ?? null,
    className,
    status: 'active'
  };
}

async function resolveClassId(rawClassValue) {
  if (rawClassValue === undefined || rawClassValue === null || rawClassValue === '') {
    return null;
  }

  const classValue = String(rawClassValue).trim();
  if (!classValue) {
    return null;
  }

  if (/^\d+$/.test(classValue)) {
    const byId = await db.query('SELECT id FROM `class` WHERE id = ? LIMIT 1', [Number(classValue)]);
    if (byId.length > 0) {
      return byId[0].id;
    }
  }

  const byCode = await db.query('SELECT id FROM `class` WHERE class_code = ? LIMIT 1', [classValue]);
  if (byCode.length > 0) {
    return byCode[0].id;
  }

  return null;
}

async function getStudentById(id) {
  const rows = await db.query(
    `SELECT
        u.id,
        u.student_id,
        u.name,
        u.gender,
        u.major,
        u.role,
        u.class_id,
        u.create_time,
        c.name AS class_name,
        c.class_code
     FROM \`user\` u
     LEFT JOIN \`class\` c ON c.id = u.class_id
     WHERE u.id = ? AND u.role = 'student'
     LIMIT 1`,
    [id]
  );

  return rows[0] || null;
}

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const pageRaw = Number.parseInt(req.query.page, 10);
    const pageSizeRaw = Number.parseInt(req.query.pageSize, 10);
    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
    const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? pageSizeRaw : 10;
    const keyword = String(req.query.keyword || '').trim();
    const major = String(req.query.major || '').trim();
    const classId = String(req.query.classId || '').trim();

    let where = 'WHERE u.role = "student"';
    const params = [];

    if (keyword) {
      where += ' AND (u.name LIKE ? OR u.student_id LIKE ?)';
      const like = `%${keyword}%`;
      params.push(like, like);
    }
    if (major) {
      where += ' AND u.major = ?';
      params.push(major);
    }
    if (classId) {
      where += ' AND (CAST(u.class_id AS CHAR) = ? OR c.class_code = ? OR LEFT(u.student_id, 6) = ?)';
      params.push(classId, classId, classId);
    }

    const totalRows = await db.query(
      `SELECT COUNT(*) AS count
       FROM \`user\` u
       LEFT JOIN \`class\` c ON c.id = u.class_id
       ${where}`,
      params
    );
    const total = Number(totalRows[0]?.count || 0);

    const list = await db.query(
      `SELECT
          u.id,
          u.student_id,
          u.name,
          u.gender,
          u.major,
          u.role,
          u.class_id,
          u.create_time,
          c.name AS class_name,
          c.class_code
       FROM \`user\` u
       LEFT JOIN \`class\` c ON c.id = u.class_id
       ${where}
       ORDER BY u.id DESC
       LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
      params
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
    const classIdInput = req.body.classDbId ?? req.body.classId ?? req.body.class_id ?? req.body.classCode;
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

    let classId = null;
    if (classIdInput) {
      classId = await resolveClassId(classIdInput);
      if (!classId) {
        return res.status(400).json({ success: false, message: '所选班级不存在' });
      }
    }

    const hashed = await bcrypt.hash(password, config.bcrypt.saltRounds);
    const result = await db.query(
      `INSERT INTO \`user\` (student_id, name, gender, major, class_id, password, role)
       VALUES (?, ?, ?, ?, ?, ?, 'student')`,
      [studentId, name, gender, major, classId, hashed]
    );

    const row = await getStudentById(result.insertId);
    res.status(201).json({
      success: true,
      data: toStudentDTO(row)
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
    const classIdInput = req.body.classDbId ?? req.body.classId ?? req.body.class_id ?? req.body.classCode;

    const existing = await getStudentById(id);
    if (!existing) {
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

    let classId = existing.class_id ?? null;
    if (classIdInput !== undefined) {
      if (classIdInput === null || classIdInput === '') {
        classId = null;
      } else {
        classId = await resolveClassId(classIdInput);
        if (!classId) {
          return res.status(400).json({ success: false, message: '所选班级不存在' });
        }
      }
    }

    await db.query(
      `UPDATE \`user\`
       SET student_id = COALESCE(?, student_id),
           name = COALESCE(?, name),
           gender = COALESCE(?, gender),
           major = COALESCE(?, major),
           class_id = ?
       WHERE id = ?`,
      [studentId, name, gender, major, classId, id]
    );

    const row = await getStudentById(id);
    res.status(200).json({
      success: true,
      data: toStudentDTO(row)
    });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const id = req.params.id;
    const existing = await getStudentById(id);
    if (!existing) {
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
    message: '当前数据库未定义用户状态字段，已保持现有数据结构不变'
  });
});

module.exports = router;
