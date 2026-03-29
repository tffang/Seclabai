const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const db = require('../db');
const config = require('../config');
const authenticateToken = require('../middlewares/authenticateToken');
const requireRoles = require('../middlewares/requireRoles');

const router = express.Router();

const COURSE_STATUS = new Set(['draft', 'published', 'unpublished']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.upload.directory),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});
const upload = multer({ storage });

const UPLOAD_ROOT = path.resolve(__dirname, '..', config.upload.directory);

function sanitizeDownloadName(name, fallback = 'resource') {
  const text = String(name || '').trim();
  const safeName = text.replace(/[\\/:*?"<>|]+/g, '_');
  return safeName || fallback;
}

function resolveUploadFile(resourceUrl) {
  if (!resourceUrl) {
    return null;
  }

  const uploadPrefix = `/${config.upload.directory}/`;
  let pathname = '';

  try {
    pathname = decodeURIComponent(new URL(resourceUrl).pathname || '');
  } catch (error) {
    const text = String(resourceUrl);
    const markerIndex = text.indexOf(uploadPrefix);
    if (markerIndex >= 0) {
      pathname = decodeURIComponent(text.slice(markerIndex));
    } else {
      pathname = decodeURIComponent(text);
    }
  }

  if (!pathname.startsWith(uploadPrefix)) {
    return null;
  }

  const relativePath = pathname.replace(/^\//, '');
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const safeRoot = `${UPLOAD_ROOT}${path.sep}`;
  if (absolutePath !== UPLOAD_ROOT && !absolutePath.startsWith(safeRoot)) {
    return null;
  }

  return {
    absolutePath,
    fileName: path.basename(absolutePath)
  };
}

function normalizeCourse(row) {
  return {
    id: row.id,
    title: row.title,
    name: row.title,
    description: row.description,
    status: row.status || 'published',
    video_url: row.video_url,
    ppt_url: row.ppt_url,
    manual_url: row.manual_url,
    teacher_id: row.teacher_id,
    teacher_name: row.teacher_name || null,
    create_time: row.create_time
  };
}

function normalizeStatus(rawStatus, defaultStatus = 'draft') {
  if (!rawStatus) {
    return defaultStatus;
  }
  const nextStatus = String(rawStatus).trim().toLowerCase();
  return COURSE_STATUS.has(nextStatus) ? nextStatus : null;
}

function buildCourseWhere(req) {
  const where = [];
  const params = [];

  const keyword = String(req.query.keyword || '').trim();
  const status = normalizeStatus(req.query.status, null);

  if (req.user?.role !== 'admin' && req.user?.role !== 'teacher') {
    where.push('c.status = ?');
    params.push('published');
  }

  if (status) {
    where.push('c.status = ?');
    params.push(status);
  }

  if (keyword) {
    where.push('(c.title LIKE ? OR c.description LIKE ? OR u.name LIKE ?)');
    const like = `%${keyword}%`;
    params.push(like, like, like);
  }

  return {
    sql: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params
  };
}

async function ensureCourseAccessible(courseId, user) {
  const rows = await db.query('SELECT id, status FROM `course` WHERE id = ? LIMIT 1', [courseId]);
  if (rows.length === 0) {
    return { ok: false, status: 404, message: '课程不存在' };
  }

  if (user?.role === 'student' && rows[0].status !== 'published') {
    return { ok: false, status: 404, message: '课程不存在' };
  }

  return { ok: true, course: rows[0] };
}

async function getCourseQuizStats(courseId, userId) {
  const totalRows = await db.query(
    'SELECT COUNT(*) AS total FROM `course_quiz_question` WHERE course_id = ?',
    [courseId]
  );
  const answeredRows = await db.query(
    `SELECT
        COUNT(*) AS answered,
        SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct
     FROM \`user_course_quiz_answer\`
     WHERE user_id = ? AND course_id = ?`,
    [userId, courseId]
  );

  const total = Number(totalRows[0]?.total || 0);
  const answered = Number(answeredRows[0]?.answered || 0);
  const correct = Number(answeredRows[0]?.correct || 0);
  const progress = total > 0 ? Math.round((answered / total) * 100) : 0;

  return { total, answered, correct, progress };
}

async function syncCourseProgressByQuiz(courseId, userId, stats) {
  await db.query(
    `INSERT INTO \`user_course_record\` (user_id, course_id, progress, last_video_time, finish_status)
     VALUES (?, ?, ?, 0, ?)
     ON DUPLICATE KEY UPDATE
       progress = VALUES(progress),
       finish_status = VALUES(finish_status),
       update_time = CURRENT_TIMESTAMP`,
    [userId, courseId, stats.progress, stats.total > 0 && stats.answered === stats.total ? 1 : 0]
  );
}

router.post('/', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const title = req.body.title || req.body.name;
    const description = req.body.description || null;
    const status = normalizeStatus(req.body.status, 'draft');
    const videoUrl = req.body.video_url || null;
    const pptUrl = req.body.ppt_url || null;
    const manualUrl = req.body.manual_url || null;
    const teacherId = req.body.teacher_id ?? req.user.id;

    if (!title) {
      return res.status(400).json({ success: false, message: '课程标题不能为空' });
    }
    if (!status) {
      return res.status(400).json({ success: false, message: '课程状态不合法' });
    }

    const result = await db.query(
      `INSERT INTO \`course\` (title, description, status, video_url, ppt_url, manual_url, teacher_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [title, description, status, videoUrl, pptUrl, manualUrl, teacherId]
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
    const page = Number.parseInt(req.query.page, 10);
    const pageSize = Number.parseInt(req.query.pageSize, 10);
    const usePagination = Number.isFinite(page) || Number.isFinite(pageSize);
    const currentPage = Number.isFinite(page) && page > 0 ? page : 1;
    const currentPageSize = Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20;

    const where = buildCourseWhere(req);

    const countRows = await db.query(
      `SELECT COUNT(*) AS total
       FROM \`course\` c
       LEFT JOIN \`user\` u ON u.id = c.teacher_id
       ${where.sql}`,
      where.params
    );

    const pageSql = usePagination
      ? ` LIMIT ${currentPageSize} OFFSET ${(currentPage - 1) * currentPageSize}`
      : '';

    const sql =
      `SELECT c.*, u.name AS teacher_name
       FROM \`course\` c
       LEFT JOIN \`user\` u ON u.id = c.teacher_id
       ${where.sql}
       ORDER BY c.id DESC${pageSql}`;

    const listParams = where.params;

    const rows = await db.query(sql, listParams);

    res.status(200).json({
      success: true,
      data: rows.map(normalizeCourse),
      total: countRows[0]?.total || rows.length,
      page: currentPage,
      pageSize: currentPageSize
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/experiments', authenticateToken, async (req, res, next) => {
  try {
    const courseId = Number(req.params.id);
    if (!Number.isFinite(courseId) || courseId <= 0) {
      return res.status(400).json({ success: false, message: '课程ID不合法' });
    }

    const courseRows = await db.query('SELECT id, status FROM `course` WHERE id = ? LIMIT 1', [courseId]);
    if (courseRows.length === 0) {
      return res.status(404).json({ success: false, message: '课程不存在' });
    }

    if (req.user?.role === 'student' && courseRows[0].status !== 'published') {
      return res.status(404).json({ success: false, message: '课程不存在' });
    }

    const where = ['e.course_id = ?'];
    const params = [courseId];
    if (req.user?.role !== 'admin' && req.user?.role !== 'teacher') {
      where.push('(e.lab_status IS NULL OR e.lab_status <> "draft")');
    }

    const experiments = await db.query(
      `SELECT e.id, e.course_id, e.lab_key, e.lab_status, e.title, e.description, e.difficulty, e.score, e.create_time
       FROM \`experiment\` e
       WHERE ${where.join(' AND ')}
       ORDER BY e.id DESC`,
      params
    );

    res.status(200).json({ success: true, data: experiments });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/quiz/questions', authenticateToken, async (req, res, next) => {
  try {
    const courseId = Number(req.params.id);
    if (!Number.isFinite(courseId) || courseId <= 0) {
      return res.status(400).json({ success: false, message: '课程ID不合法' });
    }

    const access = await ensureCourseAccessible(courseId, req.user);
    if (!access.ok) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const questions = await db.query(
      `SELECT id, course_id, title, question_text, option_a, option_b, option_c, option_d, sort_order
       FROM \`course_quiz_question\`
       WHERE course_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [courseId]
    );

    const answerRows = await db.query(
      `SELECT question_id, selected_option, is_correct, update_time
       FROM \`user_course_quiz_answer\`
       WHERE user_id = ? AND course_id = ?`,
      [req.user.id, courseId]
    );

    const answers = {};
    for (const row of answerRows) {
      answers[row.question_id] = {
        selected_option: row.selected_option,
        is_correct: Number(row.is_correct || 0) === 1,
        update_time: row.update_time
      };
    }

    const stats = await getCourseQuizStats(courseId, req.user.id);
    await syncCourseProgressByQuiz(courseId, req.user.id, stats);

    res.status(200).json({
      success: true,
      data: {
        questions: questions.map((item) => ({
          id: item.id,
          course_id: item.course_id,
          title: item.title,
          question_text: item.question_text,
          options: [
            { key: 'A', text: item.option_a },
            { key: 'B', text: item.option_b },
            { key: 'C', text: item.option_c },
            { key: 'D', text: item.option_d }
          ]
        })),
        answers,
        stats
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/quiz/answer', authenticateToken, async (req, res, next) => {
  try {
    const courseId = Number(req.params.id);
    const questionId = Number(req.body.question_id);
    const selectedOption = String(req.body.selected_option || '').trim().toUpperCase();

    if (!Number.isFinite(courseId) || courseId <= 0) {
      return res.status(400).json({ success: false, message: '课程ID不合法' });
    }
    if (!Number.isFinite(questionId) || questionId <= 0) {
      return res.status(400).json({ success: false, message: '题目ID不合法' });
    }
    if (!['A', 'B', 'C', 'D'].includes(selectedOption)) {
      return res.status(400).json({ success: false, message: '请选择有效选项' });
    }

    const access = await ensureCourseAccessible(courseId, req.user);
    if (!access.ok) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const questionRows = await db.query(
      `SELECT id, course_id, correct_option, analysis
       FROM \`course_quiz_question\`
       WHERE id = ? AND course_id = ?
       LIMIT 1`,
      [questionId, courseId]
    );
    if (questionRows.length === 0) {
      return res.status(404).json({ success: false, message: '题目不存在' });
    }

    const question = questionRows[0];
    const isCorrect = question.correct_option === selectedOption ? 1 : 0;

    await db.query(
      `INSERT INTO \`user_course_quiz_answer\` (user_id, course_id, question_id, selected_option, is_correct)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         selected_option = VALUES(selected_option),
         is_correct = VALUES(is_correct),
         update_time = CURRENT_TIMESTAMP`,
      [req.user.id, courseId, questionId, selectedOption, isCorrect]
    );

    const stats = await getCourseQuizStats(courseId, req.user.id);
    await syncCourseProgressByQuiz(courseId, req.user.id, stats);

    res.status(200).json({
      success: true,
      data: {
        question_id: questionId,
        selected_option: selectedOption,
        is_correct: isCorrect === 1,
        correct_option: question.correct_option,
        analysis: question.analysis || '',
        stats
      }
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

    const course = normalizeCourse(rows[0]);
    if (req.user?.role === 'student' && course.status !== 'published') {
      return res.status(404).json({ success: false, message: '课程不存在' });
    }

    res.status(200).json({ success: true, data: course });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/resources/:type/download', authenticateToken, async (req, res, next) => {
  try {
    const courseId = Number(req.params.id);
    const resourceType = String(req.params.type || '').trim().toLowerCase();
    if (!Number.isFinite(courseId) || courseId <= 0) {
      return res.status(400).json({ success: false, message: '课程ID不合法' });
    }
    if (!['ppt', 'manual'].includes(resourceType)) {
      return res.status(400).json({ success: false, message: '资源类型不合法' });
    }

    const access = await ensureCourseAccessible(courseId, req.user);
    if (!access.ok) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const courseRows = await db.query(
      'SELECT title, ppt_url, manual_url FROM `course` WHERE id = ? LIMIT 1',
      [courseId]
    );
    if (courseRows.length === 0) {
      return res.status(404).json({ success: false, message: '课程不存在' });
    }

    const course = courseRows[0];
    const resourceUrl = resourceType === 'ppt' ? course.ppt_url : course.manual_url;
    if (!resourceUrl) {
      return res.status(404).json({ success: false, message: '该资源暂未上传' });
    }

    const resolved = resolveUploadFile(resourceUrl);
    if (!resolved || !fs.existsSync(resolved.absolutePath)) {
      return res.status(404).json({ success: false, message: '资源文件不存在' });
    }

    const ext = path.extname(resolved.fileName) || (resourceType === 'ppt' ? '.pptx' : '.pdf');
    const label = resourceType === 'ppt' ? '课程PPT' : '实验手册';
    const downloadName = `${sanitizeDownloadName(course.title, 'course')}-${label}${ext}`;
    res.download(resolved.absolutePath, downloadName);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const id = req.params.id;
    const title = req.body.title || req.body.name || null;
    const description = req.body.description ?? null;
    const status = req.body.status === undefined ? null : normalizeStatus(req.body.status, null);
    const videoUrl = req.body.video_url ?? null;
    const pptUrl = req.body.ppt_url ?? null;
    const manualUrl = req.body.manual_url ?? null;
    const teacherId = req.body.teacher_id ?? null;

    if (req.body.status !== undefined && !status) {
      return res.status(400).json({ success: false, message: '课程状态不合法' });
    }

    const exists = await db.query('SELECT id FROM \`course\` WHERE id = ? LIMIT 1', [id]);
    if (exists.length === 0) {
      return res.status(404).json({ success: false, message: '课程不存在' });
    }

    await db.query(
      `UPDATE \`course\`
       SET title = COALESCE(?, title),
           description = COALESCE(?, description),
           status = COALESCE(?, status),
           video_url = COALESCE(?, video_url),
           ppt_url = COALESCE(?, ppt_url),
           manual_url = COALESCE(?, manual_url),
           teacher_id = COALESCE(?, teacher_id)
       WHERE id = ?`,
      [title, description, status, videoUrl, pptUrl, manualUrl, teacherId, id]
    );

    const rows = await db.query(
      `SELECT c.*, u.name AS teacher_name
       FROM \`course\` c
       LEFT JOIN \`user\` u ON u.id = c.teacher_id
       WHERE c.id = ?`,
      [id]
    );

    res.status(200).json({ success: true, data: normalizeCourse(rows[0]) });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', authenticateToken, requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const exists = await db.query('SELECT id FROM \`course\` WHERE id = ? LIMIT 1', [req.params.id]);
    if (exists.length === 0) {
      return res.status(404).json({ success: false, message: '课程不存在' });
    }

    await db.query('DELETE FROM \`course\` WHERE id = ?', [req.params.id]);
    res.status(200).json({ success: true, message: '课程删除成功' });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/upload-video', authenticateToken, requireRoles('teacher', 'admin'), upload.single('video'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '缺少视频文件' });
    }
    const id = req.params.id;
    const url = `http://localhost:${config.server.port}/${config.upload.directory}/${req.file.filename}`;
    await db.query('UPDATE \`course\` SET video_url = ? WHERE id = ?', [url, id]);
    res.status(200).json({ success: true, data: { video_url: url, videoUrl: url } });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/upload-ppt', authenticateToken, requireRoles('teacher', 'admin'), upload.single('ppt'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '缺少PPT文件' });
    }
    const id = req.params.id;
    const url = `http://localhost:${config.server.port}/${config.upload.directory}/${req.file.filename}`;
    await db.query('UPDATE \`course\` SET ppt_url = ? WHERE id = ?', [url, id]);
    res.status(200).json({ success: true, data: { ppt_url: url, pptUrl: url } });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/upload-manual', authenticateToken, requireRoles('teacher', 'admin'), upload.single('manual'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '缺少手册文件' });
    }
    const id = req.params.id;
    const url = `http://localhost:${config.server.port}/${config.upload.directory}/${req.file.filename}`;
    await db.query('UPDATE \`course\` SET manual_url = ? WHERE id = ?', [url, id]);
    res.status(200).json({ success: true, data: { manual_url: url, manualUrl: url } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
