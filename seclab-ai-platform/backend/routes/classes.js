const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');

const router = express.Router();

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT DISTINCT
          LEFT(student_id, 6) AS classId,
          CONCAT(LEFT(student_id, 4), '级') AS className
       FROM \`user\`
       WHERE role = 'student'
         AND student_id IS NOT NULL
         AND student_id <> ''
       ORDER BY classId`
    );

    res.status(200).json({
      success: true,
      data: rows
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
