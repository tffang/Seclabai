const fs = require('fs');
const path = require('path');
const db = require('../db');

function parseArgs(argv) {
  const options = {
    apply: false,
    jsonPath: path.resolve(__dirname, '..', 'data', 'teaching_doc_import.json'),
    teacherId: null
  };

  for (const arg of argv) {
    if (arg === '--apply') {
      options.apply = true;
      continue;
    }
    if (arg.startsWith('--json=')) {
      options.jsonPath = path.resolve(arg.slice('--json='.length));
      continue;
    }
    if (arg.startsWith('--teacher-id=')) {
      const id = Number(arg.slice('--teacher-id='.length));
      options.teacherId = Number.isFinite(id) ? id : null;
    }
  }

  return options;
}

function safeText(value, fallback = null) {
  if (value === undefined || value === null) {
    return fallback;
  }
  const text = String(value).trim();
  return text === '' ? fallback : text;
}

function safeScore(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeTitleKey(value) {
  const text = safeText(value, '');
  return text.toLowerCase();
}

function normalizeCourseStatus(value) {
  const status = safeText(value, 'published');
  if (!status) {
    return 'published';
  }
  if (status === 'unpublished') {
    return 'unpublished';
  }
  // 教学文档导入默认给学生可见，避免课程页“消失”
  return 'published';
}

function normalizeLabStatus(value) {
  const status = safeText(value, 'published');
  if (!status) {
    return 'published';
  }
  if (status === 'active') {
    return 'active';
  }
  if (status === 'manual') {
    return 'manual';
  }
  // 教学文档导入默认给学生可见，避免课程页“有课无实验”
  return 'published';
}

async function upsertCourse(course, teacherId) {
  const title = safeText(course.title);
  const description = safeText(course.description, null);
  const status = normalizeCourseStatus(course.status);

  if (!title) {
    return { action: 'skipped', id: null, title: '(empty)' };
  }

  const rows = await db.query('SELECT id FROM `course` WHERE title = ? LIMIT 1', [title]);
  if (rows.length > 0) {
    const id = rows[0].id;
    await db.query(
      `UPDATE \`course\`
       SET description = COALESCE(?, description),
           status = COALESCE(?, status),
           teacher_id = COALESCE(?, teacher_id)
       WHERE id = ?`,
      [description, status, teacherId, id]
    );
    return { action: 'updated', id, title };
  }

  const result = await db.query(
    `INSERT INTO \`course\` (title, description, status, teacher_id)
     VALUES (?, ?, ?, ?)`,
    [title, description, status, teacherId]
  );
  return { action: 'created', id: result.insertId, title };
}

async function upsertExperiment(experiment, courseId = null) {
  const labKey = safeText(experiment.lab_key);
  const title = safeText(experiment.title);
  const description = safeText(experiment.description, null);
  const labStatus = normalizeLabStatus(experiment.lab_status);
  const difficulty = safeText(experiment.difficulty, '中等');
  const score = safeScore(experiment.score);

  if (!labKey || !title) {
    return { action: 'skipped', id: null, title: title || '(empty)' };
  }

  const rows = await db.query('SELECT id FROM `experiment` WHERE lab_key = ? LIMIT 1', [labKey]);
  if (rows.length > 0) {
    const id = rows[0].id;
    await db.query(
      `UPDATE \`experiment\`
       SET lab_status = ?,
           title = ?,
           description = ?,
           difficulty = ?,
           score = ?,
           course_id = COALESCE(?, course_id),
           entry_path = COALESCE(entry_path, '/')
       WHERE id = ?`,
      [labStatus, title, description, difficulty, score, courseId, id]
    );
    return { action: 'updated', id, title };
  }

  const result = await db.query(
    `INSERT INTO \`experiment\`
      (lab_key, lab_status, title, description, difficulty, score, course_id, entry_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, '/')`,
    [labKey, labStatus, title, description, difficulty, score, courseId]
  );
  return { action: 'created', id: result.insertId, title };
}

async function replaceExperimentSteps(experimentId, steps) {
  await db.query('DELETE FROM `experiment_step` WHERE experiment_id = ?', [experimentId]);
  const list = ensureArray(steps);
  for (let i = 0; i < list.length; i += 1) {
    const step = list[i];
    const title = safeText(step.title, `步骤 ${i + 1}`);
    const content = safeText(step.content, null);
    const sortOrder = Number.isFinite(Number(step.sort_order)) ? Number(step.sort_order) : i + 1;
    await db.query(
      `INSERT INTO \`experiment_step\` (experiment_id, title, content, sort_order)
       VALUES (?, ?, ?, ?)`,
      [experimentId, title, content, sortOrder]
    );
  }
}

async function replaceExperimentQuestions(experimentId, questions) {
  await db.query('DELETE FROM `question` WHERE experiment_id = ?', [experimentId]);
  const list = ensureArray(questions);
  for (const item of list) {
    const questionText = safeText(item.question_text);
    if (!questionText) {
      continue;
    }
    const answer = safeText(item.answer, '');
    const score = safeScore(item.score);
    await db.query(
      `INSERT INTO \`question\` (experiment_id, question_text, answer, score)
       VALUES (?, ?, ?, ?)`,
      [experimentId, questionText, answer, score]
    );
  }
}

async function run() {
  const options = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(options.jsonPath)) {
    throw new Error(`JSON不存在: ${options.jsonPath}`);
  }

  const payload = JSON.parse(fs.readFileSync(options.jsonPath, 'utf8'));
  const courses = ensureArray(payload.courses);
  const experiments = ensureArray(payload.experiments);

  if (!options.apply) {
    console.log('Dry Run (未写入数据库):');
    console.log(`- source: ${payload.source_file || 'unknown'}`);
    console.log(`- courses: ${courses.length}`);
    console.log(`- experiments: ${experiments.length}`);
    console.log(`- json: ${options.jsonPath}`);
    if (courses[0]) {
      console.log(`- sample course: ${courses[0].title}`);
    }
    if (experiments[0]) {
      console.log(`- sample experiment: ${experiments[0].title}`);
    }
    return;
  }

  await db.initializeSchema();

  let createdCourses = 0;
  let updatedCourses = 0;
  let createdExperiments = 0;
  let updatedExperiments = 0;
  const courseTitleMap = new Map();

  for (const course of courses) {
    const result = await upsertCourse(course, options.teacherId);
    if (result.action === 'created') {
      createdCourses += 1;
    } else if (result.action === 'updated') {
      updatedCourses += 1;
    }
    if (result.id) {
      courseTitleMap.set(normalizeTitleKey(result.title), result.id);
      console.log(`[course:${result.action}] ${result.title} -> ${result.id}`);
    }
  }

  for (const experiment of experiments) {
    const mappedCourseId = courseTitleMap.get(normalizeTitleKey(experiment.course_title)) || null;
    const result = await upsertExperiment(experiment, mappedCourseId);
    if (!result.id) {
      continue;
    }
    await replaceExperimentSteps(result.id, experiment.steps);
    await replaceExperimentQuestions(result.id, experiment.questions);

    if (result.action === 'created') {
      createdExperiments += 1;
    } else if (result.action === 'updated') {
      updatedExperiments += 1;
    }

    console.log(
      `[experiment:${result.action}] ${result.title} -> ${result.id} course=${mappedCourseId || 'null'} (steps=${ensureArray(experiment.steps).length}, questions=${ensureArray(experiment.questions).length})`
    );
  }

  console.log('导入完成:');
  console.log(`- 课程 created=${createdCourses}, updated=${updatedCourses}`);
  console.log(`- 实验 created=${createdExperiments}, updated=${updatedExperiments}`);
}

run()
  .catch((error) => {
    console.error('[import-teaching-doc] failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await db.closePool();
    } catch (error) {
      // ignore close error
    }
  });
