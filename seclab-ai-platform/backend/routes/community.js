const express = require('express');
const db = require('../db');
const authenticateToken = require('../middlewares/authenticateToken');

const router = express.Router();

function normalizePost(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    content: row.content,
    create_time: row.create_time,
    comment_count: Number(row.comment_count || 0),
    like_count: Number(row.like_count || 0),
    liked_by_me: Number(row.liked_by_me || 0) === 1,
    author: {
      id: row.user_id,
      name: row.user_name,
      student_id: row.student_id
    }
  };
}

function normalizeComment(row) {
  return {
    id: row.id,
    post_id: row.post_id,
    user_id: row.user_id,
    content: row.content,
    create_time: row.create_time,
    author: {
      id: row.user_id,
      name: row.user_name,
      student_id: row.student_id
    }
  };
}

function buildPostWhereClause(query, currentUserId) {
  const keyword = (query.keyword || '').trim();
  const mine = String(query.mine || '').toLowerCase();
  const requestedUserId = Number.parseInt(query.userId, 10);

  const whereParts = [];
  const whereParams = [];

  if (keyword) {
    const like = `%${keyword}%`;
    whereParts.push('(p.title LIKE ? OR p.content LIKE ? OR u.name LIKE ?)');
    whereParams.push(like, like, like);
  }

  if (mine === '1' || mine === 'true') {
    whereParts.push('p.user_id = ?');
    whereParams.push(currentUserId);
  } else if (Number.isFinite(requestedUserId) && requestedUserId > 0) {
    whereParts.push('p.user_id = ?');
    whereParams.push(requestedUserId);
  }

  return {
    whereSql: whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '',
    whereParams
  };
}

async function ensurePostExists(postId) {
  const rows = await db.query('SELECT id FROM `post` WHERE id = ? LIMIT 1', [postId]);
  return rows.length > 0;
}

router.get('/posts', authenticateToken, async (req, res, next) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(Number.parseInt(req.query.pageSize, 10) || 10, 1), 50);
    const { whereSql, whereParams } = buildPostWhereClause(req.query, req.user.id);

    const totalRows = await db.query(
      `SELECT COUNT(*) AS count
       FROM \`post\` p
       JOIN \`user\` u ON u.id = p.user_id
       ${whereSql}`,
      whereParams
    );
    const total = Number(totalRows[0]?.count || 0);

    const offset = (page - 1) * pageSize;
    const listParams = [req.user.id, ...whereParams];
    const rows = await db.query(
      `SELECT p.id,
              p.user_id,
              p.title,
              p.content,
              p.create_time,
              u.name AS user_name,
              u.student_id,
              (SELECT COUNT(*) FROM \`comment\` c WHERE c.post_id = p.id) AS comment_count,
              (SELECT COUNT(*) FROM \`post_like\` pl2 WHERE pl2.post_id = p.id) AS like_count,
              CASE
                WHEN EXISTS (
                  SELECT 1
                  FROM \`post_like\` pl3
                  WHERE pl3.post_id = p.id AND pl3.user_id = ?
                ) THEN 1 ELSE 0
              END AS liked_by_me
       FROM \`post\` p
       JOIN \`user\` u ON u.id = p.user_id
       ${whereSql}
       ORDER BY p.id DESC
       LIMIT ${pageSize} OFFSET ${offset}`,
      listParams
    );

    res.status(200).json({
      success: true,
      data: rows.map(normalizePost),
      pagination: {
        page,
        pageSize,
        total,
        hasMore: page * pageSize < total
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/me/stats', authenticateToken, async (req, res, next) => {
  try {
    const [postsRows, commentsRows, likesReceivedRows, likesGivenRows] = await Promise.all([
      db.query('SELECT COUNT(*) AS count FROM `post` WHERE user_id = ?', [req.user.id]),
      db.query('SELECT COUNT(*) AS count FROM `comment` WHERE user_id = ?', [req.user.id]),
      db.query('SELECT COALESCE(SUM(like_count), 0) AS count FROM `post` WHERE user_id = ?', [req.user.id]),
      db.query('SELECT COUNT(*) AS count FROM `post_like` WHERE user_id = ?', [req.user.id])
    ]);

    const posts = Number(postsRows[0]?.count || 0);
    const myComments = Number(commentsRows[0]?.count || 0);
    const likes = Number(likesReceivedRows[0]?.count || 0);
    const givenLikes = Number(likesGivenRows[0]?.count || 0);
    const exposure = posts + myComments + likes;

    res.status(200).json({
      success: true,
      data: {
        exposure,
        myComments,
        likes,
        posts,
        givenLikes
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/active-users', authenticateToken, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 8, 1), 20);
    const rows = await db.query(
      `SELECT u.id,
              u.name,
              u.student_id,
              COALESCE(p.post_count, 0) AS post_count,
              COALESCE(c.comment_count, 0) AS comment_count,
              COALESCE(p.likes_received, 0) AS likes_received,
              (COALESCE(p.post_count, 0) * 2 + COALESCE(c.comment_count, 0) + COALESCE(p.likes_received, 0)) AS activity
       FROM \`user\` u
       LEFT JOIN (
         SELECT user_id,
                COUNT(*) AS post_count,
                COALESCE(SUM(like_count), 0) AS likes_received
         FROM \`post\`
         GROUP BY user_id
       ) p ON p.user_id = u.id
       LEFT JOIN (
         SELECT user_id, COUNT(*) AS comment_count
         FROM \`comment\`
         GROUP BY user_id
       ) c ON c.user_id = u.id
       WHERE COALESCE(p.post_count, 0) > 0 OR COALESCE(c.comment_count, 0) > 0
       ORDER BY activity DESC, u.id DESC
       LIMIT ${limit}`
    );

    res.status(200).json({
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        name: row.name,
        student_id: row.student_id,
        post_count: Number(row.post_count || 0),
        comment_count: Number(row.comment_count || 0),
        likes_received: Number(row.likes_received || 0),
        activity: Number(row.activity || 0)
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.get('/posts/:id', authenticateToken, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT p.id,
              p.user_id,
              p.title,
              p.content,
              p.create_time,
              u.name AS user_name,
              u.student_id,
              (SELECT COUNT(*) FROM \`comment\` c WHERE c.post_id = p.id) AS comment_count,
              (SELECT COUNT(*) FROM \`post_like\` pl2 WHERE pl2.post_id = p.id) AS like_count,
              CASE
                WHEN EXISTS (
                  SELECT 1
                  FROM \`post_like\` pl3
                  WHERE pl3.post_id = p.id AND pl3.user_id = ?
                ) THEN 1 ELSE 0
              END AS liked_by_me
       FROM \`post\` p
       JOIN \`user\` u ON u.id = p.user_id
       WHERE p.id = ?
       LIMIT 1`,
      [req.user.id, req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: '帖子不存在' });
    }

    res.status(200).json({ success: true, data: normalizePost(rows[0]) });
  } catch (error) {
    next(error);
  }
});

router.post('/posts', authenticateToken, async (req, res, next) => {
  try {
    const title = (req.body.title || '').trim();
    const content = (req.body.content || '').trim();

    if (!title) {
      return res.status(400).json({ success: false, message: '帖子标题不能为空' });
    }

    const result = await db.query(
      'INSERT INTO `post` (user_id, title, content) VALUES (?, ?, ?)',
      [req.user.id, title, content || null]
    );

    const rows = await db.query(
      `SELECT p.id,
              p.user_id,
              p.title,
              p.content,
              p.create_time,
              u.name AS user_name,
              u.student_id,
              0 AS comment_count,
              0 AS like_count,
              0 AS liked_by_me
       FROM \`post\` p
       JOIN \`user\` u ON u.id = p.user_id
       WHERE p.id = ?
       LIMIT 1`,
      [result.insertId]
    );

    res.status(201).json({ success: true, data: normalizePost(rows[0]) });
  } catch (error) {
    next(error);
  }
});

router.delete('/posts/:id', authenticateToken, async (req, res, next) => {
  try {
    const postId = req.params.id;
    const rows = await db.query('SELECT id, user_id FROM `post` WHERE id = ? LIMIT 1', [postId]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: '帖子不存在' });
    }

    const post = rows[0];
    const canDelete = post.user_id === req.user.id || req.user.role === 'admin' || req.user.role === 'teacher';

    if (!canDelete) {
      return res.status(403).json({ success: false, message: '无权删除该帖子' });
    }

    await db.query('DELETE FROM `post` WHERE id = ?', [postId]);
    res.status(200).json({ success: true, message: '帖子删除成功' });
  } catch (error) {
    next(error);
  }
});

router.get('/posts/:id/comments', authenticateToken, async (req, res, next) => {
  try {
    const postId = req.params.id;
    const exists = await ensurePostExists(postId);
    if (!exists) {
      return res.status(404).json({ success: false, message: '帖子不存在' });
    }

    const rows = await db.query(
      `SELECT c.id,
              c.post_id,
              c.user_id,
              c.content,
              c.create_time,
              u.name AS user_name,
              u.student_id
       FROM \`comment\` c
       JOIN \`user\` u ON u.id = c.user_id
       WHERE c.post_id = ?
       ORDER BY c.id ASC`,
      [postId]
    );
    res.status(200).json({ success: true, data: rows.map(normalizeComment) });
  } catch (error) {
    next(error);
  }
});

router.post('/posts/:id/comments', authenticateToken, async (req, res, next) => {
  try {
    const postId = req.params.id;
    const content = (req.body.content || '').trim();

    if (!content) {
      return res.status(400).json({ success: false, message: '评论内容不能为空' });
    }

    const exists = await ensurePostExists(postId);
    if (!exists) {
      return res.status(404).json({ success: false, message: '帖子不存在' });
    }

    const result = await db.query(
      'INSERT INTO `comment` (post_id, user_id, content) VALUES (?, ?, ?)',
      [postId, req.user.id, content]
    );

    await db.query(
      'UPDATE `post` SET comment_count = (SELECT COUNT(*) FROM `comment` WHERE post_id = ?) WHERE id = ?',
      [postId, postId]
    );

    const rows = await db.query(
      `SELECT c.id,
              c.post_id,
              c.user_id,
              c.content,
              c.create_time,
              u.name AS user_name,
              u.student_id
       FROM \`comment\` c
       JOIN \`user\` u ON u.id = c.user_id
       WHERE c.id = ?
       LIMIT 1`,
      [result.insertId]
    );

    res.status(201).json({ success: true, data: normalizeComment(rows[0]), message: '评论成功' });
  } catch (error) {
    next(error);
  }
});

router.post('/posts/:id/like', authenticateToken, async (req, res, next) => {
  try {
    const postId = req.params.id;
    const exists = await ensurePostExists(postId);
    if (!exists) {
      return res.status(404).json({ success: false, message: '帖子不存在' });
    }

    const result = await db.query(
      'INSERT IGNORE INTO `post_like` (post_id, user_id) VALUES (?, ?)',
      [postId, req.user.id]
    );

    await db.query(
      'UPDATE `post` SET like_count = (SELECT COUNT(*) FROM `post_like` WHERE post_id = ?) WHERE id = ?',
      [postId, postId]
    );

    const likeRows = await db.query('SELECT COUNT(*) AS count FROM `post_like` WHERE post_id = ?', [postId]);
    res.status(200).json({
      success: true,
      data: { like_count: Number(likeRows[0]?.count || 0), liked_by_me: true },
      message: result.affectedRows > 0 ? '点赞成功' : '已点赞'
    });
  } catch (error) {
    next(error);
  }
});

router.delete('/posts/:id/like', authenticateToken, async (req, res, next) => {
  try {
    const postId = req.params.id;
    const exists = await ensurePostExists(postId);
    if (!exists) {
      return res.status(404).json({ success: false, message: '帖子不存在' });
    }

    await db.query(
      'DELETE FROM `post_like` WHERE post_id = ? AND user_id = ?',
      [postId, req.user.id]
    );

    await db.query(
      'UPDATE `post` SET like_count = (SELECT COUNT(*) FROM `post_like` WHERE post_id = ?) WHERE id = ?',
      [postId, postId]
    );

    const likeRows = await db.query('SELECT COUNT(*) AS count FROM `post_like` WHERE post_id = ?', [postId]);
    res.status(200).json({
      success: true,
      data: { like_count: Number(likeRows[0]?.count || 0), liked_by_me: false },
      message: '取消点赞成功'
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
