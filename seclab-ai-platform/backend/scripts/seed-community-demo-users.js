const bcrypt = require('bcrypt');
const db = require('../db');
const config = require('../config');

function makeStudentId(index) {
  return `2026${String(index).padStart(3, '0')}`;
}

function makePassword(index) {
  if (index === 10) return 'ceshi1010';
  return `ceshi${String(index).repeat(3)}`;
}

function formatSqlDate(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

async function loadTopicPool() {
  const [courseRows, experimentRows] = await Promise.all([
    db.query('SELECT title FROM `course` ORDER BY id ASC'),
    db.query('SELECT title FROM `experiment` ORDER BY id ASC')
  ]);

  const courseTitles = courseRows.map((item) => item.title).filter(Boolean);
  const experimentTitles = experimentRows.map((item) => item.title).filter(Boolean);

  return {
    courseTitles: courseTitles.length > 0 ? courseTitles : [
      '网络安全基础',
      'Web 安全实战',
      '密码学导论',
      '渗透测试方法'
    ],
    experimentTitles: experimentTitles.length > 0 ? experimentTitles : [
      'SQL 注入实验',
      'XSS 攻防实验',
      '文件上传漏洞实验',
      '弱口令爆破实验'
    ]
  };
}

async function upsertDemoUsers() {
  const majors = ['软件工程', '计算机科学与技术', '计算机师范', '网络空间安全', '信息安全'];
  const genders = ['男', '女'];

  const users = [];
  for (let i = 1; i <= 10; i += 1) {
    const studentId = makeStudentId(i);
    const passwordPlain = makePassword(i);
    const hashedPassword = await bcrypt.hash(passwordPlain, config.bcrypt.saltRounds);
    const user = {
      studentId,
      name: `测试${i}`,
      gender: genders[i % genders.length],
      major: majors[i % majors.length],
      passwordPlain,
      hashedPassword
    };

    await db.query(
      `INSERT INTO \`user\` (student_id, name, gender, major, password, role)
       VALUES (?, ?, ?, ?, ?, 'student')
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         gender = VALUES(gender),
         major = VALUES(major),
         password = VALUES(password),
         role = 'student'`,
      [user.studentId, user.name, user.gender, user.major, user.hashedPassword]
    );

    users.push(user);
  }

  const ids = await db.query(
    `SELECT id, student_id
     FROM \`user\`
     WHERE student_id >= '2026001' AND student_id <= '2026010'
     ORDER BY student_id ASC`
  );

  const idMap = new Map(ids.map((row) => [row.student_id, row.id]));
  users.forEach((user) => {
    user.id = idMap.get(user.studentId);
  });

  return users;
}

async function recreateDemoPosts(users, topics) {
  const userIds = users.map((item) => item.id).filter(Boolean);
  if (userIds.length === 0) return;

  const placeholders = userIds.map(() => '?').join(', ');
  await db.query(`DELETE FROM \`post\` WHERE user_id IN (${placeholders})`, userIds);

  const now = Date.now();
  for (let i = 0; i < users.length; i += 1) {
    const user = users[i];
    const courseTitle = topics.courseTitles[i % topics.courseTitles.length];
    const experimentTitle = topics.experimentTitles[(i * 2) % topics.experimentTitles.length];
    const createTimeA = formatSqlDate(new Date(now - (i + 1) * 60 * 60 * 1000));
    const createTimeB = formatSqlDate(new Date(now - (i + 1) * 2 * 60 * 60 * 1000));

    const postTitleA = `${courseTitle} 学习心得（${user.name}）`;
    const postContentA = [
      `今天复习了课程《${courseTitle}》。`,
      '把重点整理成了自己的知识卡片，尤其是攻击面分析和防护思路。',
      `下一步准备把这个课程内容和实验《${experimentTitle}》串起来练习。`
    ].join('\n');

    const postTitleB = `实验复盘：${experimentTitle}（${user.name}）`;
    const postContentB = [
      `这次实验是《${experimentTitle}》，我记录了完整操作流程。`,
      '主要踩坑在环境配置和参数校验，最后通过逐步排查解决。',
      `欢迎一起交流《${courseTitle}》对应实验的解题思路。`
    ].join('\n');

    await db.query(
      'INSERT INTO `post` (user_id, title, content, create_time) VALUES (?, ?, ?, ?)',
      [user.id, postTitleA, postContentA, createTimeA]
    );
    await db.query(
      'INSERT INTO `post` (user_id, title, content, create_time) VALUES (?, ?, ?, ?)',
      [user.id, postTitleB, postContentB, createTimeB]
    );
  }
}

async function main() {
  try {
    await db.testConnection();
    await db.initializeSchema();

    const topics = await loadTopicPool();
    const users = await upsertDemoUsers();
    await recreateDemoPosts(users, topics);

    console.log('测试用户与社区帖子已写入。');
    console.table(
      users.map((item) => ({
        studentId: item.studentId,
        name: item.name,
        password: item.passwordPlain
      }))
    );
  } catch (error) {
    console.error('写入失败:', error);
    process.exitCode = 1;
  } finally {
    await db.closePool();
  }
}

main();
