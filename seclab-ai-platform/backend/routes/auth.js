const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');

const router = express.Router();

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
    create_time: user.create_time
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const studentId = req.body.studentId || req.body.student_id;
    const { name, password } = req.body;
    const gender = req.body.gender || null;
    const major = req.body.major || null;

    if (!studentId || !name || !password) {
      return res.status(400).json({
        success: false,
        message: '缺少必填字段: studentId/name/password'
      });
    }

    const exists = await db.query('SELECT id FROM `user` WHERE student_id = ? LIMIT 1', [studentId]);
    if (exists.length > 0) {
      return res.status(400).json({
        success: false,
        message: '学号已存在'
      });
    }

    const hashed = await bcrypt.hash(password, config.bcrypt.saltRounds);
    await db.query(
      `INSERT INTO \`user\` (student_id, name, gender, major, password, role)
       VALUES (?, ?, ?, ?, ?, 'student')`,
      [studentId, name, gender, major, hashed]
    );

    res.status(200).json({
      success: true,
      message: '注册成功'
    });
  } catch (error) {
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const account = req.body.account || req.body.username || req.body.studentId || req.body.student_id || '';
    const { password } = req.body;

    if (!account || !password) {
      return res.status(400).json({
        success: false,
        message: '请输入账号和密码'
      });
    }

    const rows = await db.query(
      `SELECT *
       FROM \`user\`
       WHERE student_id = ? OR name = ?
       LIMIT 5`,
      [account, account]
    );

    let user = rows.find((row) => row.student_id === account) || null;
    if (!user && rows.length === 1) {
      [user] = rows;
    }

    if (!user && rows.length > 1) {
      return res.status(400).json({
        success: false,
        message: '该用户名存在多个账号，请使用学号登录'
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: '账号或密码错误'
      });
    }

    let ok = false;
    if (isBcryptHash(user.password)) {
      ok = await bcrypt.compare(password, user.password);
    } else {
      ok = password === user.password;
      if (ok) {
        const upgraded = await bcrypt.hash(password, config.bcrypt.saltRounds);
        await db.query('UPDATE `user` SET password = ? WHERE id = ?', [upgraded, user.id]);
      }
    }

    if (!ok) {
      return res.status(401).json({
        success: false,
        message: '账号或密码错误'
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        student_id: user.student_id,
        name: user.name,
        role: user.role
      },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    res.status(200).json({
      success: true,
      data: {
        user: normalizeUser(user),
        token,
        expiresIn: config.jwt.expiresIn
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
