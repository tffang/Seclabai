const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const dbConfig = require('./db-config');
const appConfig = require('./config');
const logger = require('./logger');
const { buildCourseQuizContext, resolveCourseQuizQuestions } = require('./services/doc-course-quiz');

const pool = mysql.createPool({
  ...dbConfig,
  multipleStatements: false
});

const LEGACY_TABLES_TO_DROP = [
  'chat_history',
  'lab_environment',
  'submission',
  'user_experiment'
];

const LEGACY_COLUMNS_TO_DROP = {
  user: ['username', 'studentId', 'created_at', 'avatar'],
  course: ['name', 'created_at', 'video_cover', 'video_duration', 'progress', 'students_count', 'rating', 'category', 'duration'],
  experiment: ['created_at'],
  experiment_step: ['step_order']
};

function ensureSafeIdentifier(identifier) {
  if (!/^[A-Za-z0-9_]+$/.test(identifier)) {
    throw new Error(`Unsafe SQL identifier: ${identifier}`);
  }
}

function quoteIdentifier(identifier) {
  ensureSafeIdentifier(identifier);
  return `\`${identifier}\``;
}

function buildLegacyClassName(classCode) {
  const normalizedCode = String(classCode || '').trim();
  if (!normalizedCode) {
    return '未命名班级';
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

function getLegacyClassYear(classCode) {
  const normalizedCode = String(classCode || '').trim();
  if (/^\d{4,}$/.test(normalizedCode)) {
    const year = Number.parseInt(normalizedCode.slice(0, 4), 10);
    if (Number.isFinite(year) && year >= 2000 && year <= 2100) {
      return year;
    }
  }

  return new Date().getFullYear();
}

async function testConnection() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
    logger.info('Database connection successful');
  } finally {
    connection.release();
  }
}

async function query(sql, params = []) {
  // 确保参数是数组类型，并且不包含undefined值
  const safeParams = Array.isArray(params) ? params.filter(param => param !== undefined) : [];
  const [results] = await pool.execute(sql, safeParams);
  return results;
}

async function closePool() {
  await pool.end();
}

async function tableExists(tableName) {
  const rows = await query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
     LIMIT 1`,
    [tableName]
  );
  return rows.length > 0;
}

async function columnExists(tableName, columnName) {
  const rows = await query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
     LIMIT 1`,
    [tableName, columnName]
  );
  return rows.length > 0;
}

async function indexExists(tableName, indexName) {
  const rows = await query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND INDEX_NAME = ?
     LIMIT 1`,
    [tableName, indexName]
  );
  return rows.length > 0;
}

async function foreignKeyExists(tableName, constraintName) {
  const rows = await query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND CONSTRAINT_NAME = ?
     LIMIT 1`,
    [tableName, constraintName]
  );
  return rows.length > 0;
}

async function foreignKeyExistsByColumn(tableName, columnName, referencedTableName) {
  const rows = await query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
       AND REFERENCED_TABLE_NAME = ?
     LIMIT 1`,
    [tableName, columnName, referencedTableName]
  );
  return rows.length > 0;
}

async function dropIndexesByColumn(tableName, columnName) {
  const indexes = await query(
    `SELECT DISTINCT INDEX_NAME
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );

  for (const row of indexes) {
    const indexName = row.INDEX_NAME;
    if (!indexName || indexName === 'PRIMARY') {
      continue;
    }

    await query(`ALTER TABLE ${quoteIdentifier(tableName)} DROP INDEX ${quoteIdentifier(indexName)}`);
  }
}

async function dropForeignKeysByColumn(tableName, columnName) {
  const foreignKeys = await query(
    `SELECT DISTINCT CONSTRAINT_NAME
     FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
       AND REFERENCED_TABLE_NAME IS NOT NULL`,
    [tableName, columnName]
  );

  for (const row of foreignKeys) {
    const constraintName = row.CONSTRAINT_NAME;
    if (!constraintName) {
      continue;
    }

    await query(`ALTER TABLE ${quoteIdentifier(tableName)} DROP FOREIGN KEY ${quoteIdentifier(constraintName)}`);
  }
}

async function dropColumnIfExists(tableName, columnName) {
  if (!(await tableExists(tableName)) || !(await columnExists(tableName, columnName))) {
    return;
  }

  await dropForeignKeysByColumn(tableName, columnName);
  await dropIndexesByColumn(tableName, columnName);
  await query(`ALTER TABLE ${quoteIdentifier(tableName)} DROP COLUMN ${quoteIdentifier(columnName)}`);
}

async function createBaseTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS \`class\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`name\` VARCHAR(100) NOT NULL,
      \`class_code\` VARCHAR(30) NOT NULL,
      \`head_teacher\` VARCHAR(50) NULL,
      \`created_year\` INT NOT NULL,
      \`status\` VARCHAR(20) NOT NULL DEFAULT 'normal',
      \`description\` TEXT NULL,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uk_class_code\` (\`class_code\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`user\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`student_id\` VARCHAR(20) NOT NULL UNIQUE,
      \`name\` VARCHAR(50) NOT NULL,
      \`gender\` VARCHAR(10) NULL,
      \`major\` VARCHAR(50) NULL,
      \`class_id\` BIGINT NULL,
      \`password\` VARCHAR(255) NOT NULL,
      \`role\` VARCHAR(20) NOT NULL DEFAULT 'student',
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_user_class_id\` (\`class_id\`),
      CONSTRAINT \`fk_user_class\`
        FOREIGN KEY (\`class_id\`) REFERENCES \`class\`(\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`course\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`title\` VARCHAR(100) NOT NULL,
      \`description\` TEXT NULL,
      \`status\` VARCHAR(20) NOT NULL DEFAULT 'draft',
      \`video_url\` VARCHAR(255) NULL,
      \`ppt_url\` VARCHAR(255) NULL,
      \`manual_url\` VARCHAR(255) NULL,
      \`teacher_id\` BIGINT NULL,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_course_teacher_id\` (\`teacher_id\`),
      CONSTRAINT \`fk_course_teacher\`
        FOREIGN KEY (\`teacher_id\`) REFERENCES \`user\`(\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`experiment\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`lab_key\` VARCHAR(64) NULL,
      \`lab_status\` VARCHAR(20) NOT NULL DEFAULT 'manual',
      \`title\` VARCHAR(100) NOT NULL,
      \`description\` TEXT NULL,
      \`difficulty\` VARCHAR(20) NULL,
      \`flag\` VARCHAR(100) NULL,
      \`score\` INT NULL DEFAULT 0,
      \`course_id\` BIGINT NULL,
      \`docker_image\` VARCHAR(255) NULL,
      \`manifest_path\` VARCHAR(255) NULL,
      \`compose_path\` VARCHAR(255) NULL,
      \`entry_path\` VARCHAR(255) NULL,
      \`host_port\` INT NULL,
      UNIQUE KEY \`uk_experiment_lab_key\` (\`lab_key\`),
      INDEX \`idx_experiment_course_id\` (\`course_id\`),
      CONSTRAINT \`fk_experiment_course\`
        FOREIGN KEY (\`course_id\`) REFERENCES \`course\`(\`id\`) ON DELETE SET NULL,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`experiment_step\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`experiment_id\` BIGINT NOT NULL,
      \`title\` VARCHAR(100) NOT NULL,
      \`content\` TEXT NULL,
      \`sort_order\` INT NULL DEFAULT 0,
      INDEX \`idx_experiment_step_experiment_id\` (\`experiment_id\`),
      CONSTRAINT \`fk_experiment_step_experiment\`
        FOREIGN KEY (\`experiment_id\`) REFERENCES \`experiment\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`lab_instance\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`user_id\` BIGINT NOT NULL,
      \`experiment_id\` BIGINT NOT NULL,
      \`container_id\` VARCHAR(255) NULL,
      \`container_ip\` VARCHAR(255) NULL,
      \`status\` VARCHAR(20) NULL,
      \`start_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`stop_time\` DATETIME NULL,
      \`update_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_lab_instance_user_id\` (\`user_id\`),
      INDEX \`idx_lab_instance_experiment_id\` (\`experiment_id\`),
      CONSTRAINT \`fk_lab_instance_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_lab_instance_experiment\`
        FOREIGN KEY (\`experiment_id\`) REFERENCES \`experiment\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`flag_submission\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`user_id\` BIGINT NOT NULL,
      \`experiment_id\` BIGINT NOT NULL,
      \`submitted_flag\` VARCHAR(255) NULL,
      \`is_correct\` TINYINT(1) NULL,
      \`submit_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_flag_submission_user_id\` (\`user_id\`),
      INDEX \`idx_flag_submission_experiment_id\` (\`experiment_id\`),
      CONSTRAINT \`fk_flag_submission_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_flag_submission_experiment\`
        FOREIGN KEY (\`experiment_id\`) REFERENCES \`experiment\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`question\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`experiment_id\` BIGINT NOT NULL,
      \`question_text\` TEXT NULL,
      \`answer\` VARCHAR(255) NULL,
      \`score\` INT NULL DEFAULT 0,
      INDEX \`idx_question_experiment_id\` (\`experiment_id\`),
      CONSTRAINT \`fk_question_experiment\`
        FOREIGN KEY (\`experiment_id\`) REFERENCES \`experiment\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`user_course_record\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`user_id\` BIGINT NOT NULL,
      \`course_id\` BIGINT NOT NULL,
      \`progress\` INT NULL DEFAULT 0,
      \`last_video_time\` INT NULL DEFAULT 0,
      \`finish_status\` TINYINT(1) NULL DEFAULT 0,
      \`update_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY \`uk_user_course\` (\`user_id\`, \`course_id\`),
      INDEX \`idx_user_course_record_course_id\` (\`course_id\`),
      CONSTRAINT \`fk_user_course_record_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_user_course_record_course\`
        FOREIGN KEY (\`course_id\`) REFERENCES \`course\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`course_quiz_question\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`course_id\` BIGINT NOT NULL,
      \`title\` VARCHAR(200) NOT NULL,
      \`question_text\` TEXT NOT NULL,
      \`option_a\` VARCHAR(255) NOT NULL,
      \`option_b\` VARCHAR(255) NOT NULL,
      \`option_c\` VARCHAR(255) NOT NULL,
      \`option_d\` VARCHAR(255) NOT NULL,
      \`correct_option\` CHAR(1) NOT NULL,
      \`analysis\` TEXT NULL,
      \`sort_order\` INT NOT NULL DEFAULT 0,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_course_quiz_question_course_id\` (\`course_id\`),
      CONSTRAINT \`fk_course_quiz_question_course\`
        FOREIGN KEY (\`course_id\`) REFERENCES \`course\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`user_course_quiz_answer\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`user_id\` BIGINT NOT NULL,
      \`course_id\` BIGINT NOT NULL,
      \`question_id\` BIGINT NOT NULL,
      \`selected_option\` CHAR(1) NOT NULL,
      \`is_correct\` TINYINT(1) NOT NULL DEFAULT 0,
      \`submit_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`update_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY \`uk_user_course_quiz_question\` (\`user_id\`, \`course_id\`, \`question_id\`),
      INDEX \`idx_user_course_quiz_answer_course_id\` (\`course_id\`),
      INDEX \`idx_user_course_quiz_answer_question_id\` (\`question_id\`),
      CONSTRAINT \`fk_user_course_quiz_answer_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_user_course_quiz_answer_course\`
        FOREIGN KEY (\`course_id\`) REFERENCES \`course\`(\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_user_course_quiz_answer_question\`
        FOREIGN KEY (\`question_id\`) REFERENCES \`course_quiz_question\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`post\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`user_id\` BIGINT NOT NULL,
      \`title\` VARCHAR(200) NOT NULL,
      \`content\` TEXT NULL,
      \`like_count\` INT NULL DEFAULT 0,
      \`comment_count\` INT NULL DEFAULT 0,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_post_user_id\` (\`user_id\`),
      CONSTRAINT \`fk_post_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`comment\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`post_id\` BIGINT NOT NULL,
      \`user_id\` BIGINT NOT NULL,
      \`content\` TEXT NULL,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_comment_post_id\` (\`post_id\`),
      INDEX \`idx_comment_user_id\` (\`user_id\`),
      CONSTRAINT \`fk_comment_post\`
        FOREIGN KEY (\`post_id\`) REFERENCES \`post\`(\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_comment_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`post_like\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`post_id\` BIGINT NOT NULL,
      \`user_id\` BIGINT NOT NULL,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uk_post_like\` (\`post_id\`, \`user_id\`),
      INDEX \`idx_post_like_user_id\` (\`user_id\`),
      CONSTRAINT \`fk_post_like_post\`
        FOREIGN KEY (\`post_id\`) REFERENCES \`post\`(\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_post_like_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`ai_chat_record\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`user_id\` BIGINT NOT NULL,
      \`question\` TEXT NULL,
      \`answer\` TEXT NULL,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_ai_chat_record_user_id\` (\`user_id\`),
      CONSTRAINT \`fk_ai_chat_record_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`knowledge_document\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`title\` VARCHAR(200) NOT NULL,
      \`content\` TEXT NULL,
      \`source\` VARCHAR(100) NULL,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`achievement\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`name\` VARCHAR(100) NOT NULL,
      \`description\` TEXT NULL,
      \`icon\` VARCHAR(255) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`user_achievement\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`user_id\` BIGINT NOT NULL,
      \`achievement_id\` BIGINT NOT NULL,
      \`unlock_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uk_user_achievement\` (\`user_id\`, \`achievement_id\`),
      INDEX \`idx_user_achievement_achievement_id\` (\`achievement_id\`),
      CONSTRAINT \`fk_user_achievement_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_user_achievement_achievement\`
        FOREIGN KEY (\`achievement_id\`) REFERENCES \`achievement\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`feedback\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`user_id\` BIGINT NOT NULL,
      \`content\` TEXT NULL,
      \`status\` VARCHAR(20) NULL,
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_feedback_user_id\` (\`user_id\`),
      CONSTRAINT \`fk_feedback_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
}

async function migrateClassTable() {
  if (!(await tableExists('class'))) {
    return;
  }

  if (!(await columnExists('class', 'name'))) {
    await query('ALTER TABLE `class` ADD COLUMN `name` VARCHAR(100) NULL');
  }
  if (!(await columnExists('class', 'class_code'))) {
    await query('ALTER TABLE `class` ADD COLUMN `class_code` VARCHAR(30) NULL');
  }
  if (!(await columnExists('class', 'head_teacher'))) {
    await query('ALTER TABLE `class` ADD COLUMN `head_teacher` VARCHAR(50) NULL');
  }
  if (!(await columnExists('class', 'created_year'))) {
    await query('ALTER TABLE `class` ADD COLUMN `created_year` INT NULL');
  }
  if (!(await columnExists('class', 'status'))) {
    await query('ALTER TABLE `class` ADD COLUMN `status` VARCHAR(20) NULL');
  }
  if (!(await columnExists('class', 'description'))) {
    await query('ALTER TABLE `class` ADD COLUMN `description` TEXT NULL');
  }
  if (!(await columnExists('class', 'create_time'))) {
    await query('ALTER TABLE `class` ADD COLUMN `create_time` DATETIME NULL');
  }

  const rows = await query('SELECT id, class_code FROM `class` ORDER BY id ASC');
  for (const row of rows) {
    const classCode = String(row.class_code || '').trim() || `CLS${String(row.id).padStart(4, '0')}`;
    await query(
      `UPDATE \`class\`
       SET class_code = COALESCE(NULLIF(class_code, ''), ?),
           name = COALESCE(NULLIF(name, ''), ?),
           created_year = COALESCE(created_year, ?),
           status = COALESCE(NULLIF(status, ''), 'normal'),
           create_time = COALESCE(create_time, CURRENT_TIMESTAMP)
       WHERE id = ?`,
      [classCode, buildLegacyClassName(classCode), getLegacyClassYear(classCode), row.id]
    );
  }

  await query('ALTER TABLE `class` MODIFY COLUMN `name` VARCHAR(100) NOT NULL');
  await query('ALTER TABLE `class` MODIFY COLUMN `class_code` VARCHAR(30) NOT NULL');
  await query('ALTER TABLE `class` MODIFY COLUMN `created_year` INT NOT NULL');
  await query('ALTER TABLE `class` MODIFY COLUMN `status` VARCHAR(20) NOT NULL DEFAULT "normal"');
  await query('ALTER TABLE `class` MODIFY COLUMN `create_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');

  if (!(await indexExists('class', 'uk_class_code'))) {
    await query('CREATE UNIQUE INDEX `uk_class_code` ON `class` (`class_code`)');
  }
}

async function syncLegacyStudentClasses() {
  if (!(await tableExists('class')) || !(await tableExists('user'))) {
    return;
  }

  const legacyClassRows = await query(
    `SELECT DISTINCT LEFT(student_id, 6) AS class_code
     FROM \`user\`
     WHERE role = 'student'
       AND student_id REGEXP '^[0-9]{6,}'
       AND LEFT(student_id, 6) <> ''`
  );

  for (const row of legacyClassRows) {
    const classCode = String(row.class_code || '').trim();
    if (!classCode) {
      continue;
    }

    const exists = await query('SELECT id FROM `class` WHERE class_code = ? LIMIT 1', [classCode]);
    if (exists.length > 0) {
      continue;
    }

    await query(
      `INSERT INTO \`class\` (name, class_code, created_year, status, description)
       VALUES (?, ?, ?, 'normal', ?)`,
      [
        buildLegacyClassName(classCode),
        classCode,
        getLegacyClassYear(classCode),
        '由旧版学生学号规则自动迁移生成'
      ]
    );
  }

  if (!(await columnExists('user', 'class_id'))) {
    return;
  }

  await query(
    `UPDATE \`user\` u
     JOIN \`class\` c ON BINARY c.class_code = BINARY LEFT(u.student_id, 6)
     SET u.class_id = c.id
     WHERE u.role = 'student'
       AND (u.class_id IS NULL OR u.class_id = 0)
       AND u.student_id REGEXP '^[0-9]{6,}'`
  );
}

async function migrateUserTable() {
  if (!(await tableExists('user'))) {
    return;
  }

  if (!(await columnExists('user', 'student_id'))) {
    await query('ALTER TABLE `user` ADD COLUMN `student_id` VARCHAR(20) NULL');
  }
  if (!(await columnExists('user', 'name'))) {
    await query('ALTER TABLE `user` ADD COLUMN `name` VARCHAR(50) NULL');
  }
  if (!(await columnExists('user', 'gender'))) {
    await query('ALTER TABLE `user` ADD COLUMN `gender` VARCHAR(10) NULL');
  }
  if (!(await columnExists('user', 'major'))) {
    await query('ALTER TABLE `user` ADD COLUMN `major` VARCHAR(50) NULL');
  }
  if (!(await columnExists('user', 'class_id'))) {
    await query('ALTER TABLE `user` ADD COLUMN `class_id` BIGINT NULL');
  }
  if (!(await columnExists('user', 'role'))) {
    await query('ALTER TABLE `user` ADD COLUMN `role` VARCHAR(20) NULL');
  }
  if (!(await columnExists('user', 'create_time'))) {
    await query('ALTER TABLE `user` ADD COLUMN `create_time` DATETIME NULL');
  }

  if (await columnExists('user', 'studentId')) {
    await query(
      'UPDATE `user` SET `student_id` = COALESCE(NULLIF(`student_id`, ""), `studentId`) WHERE `studentId` IS NOT NULL'
    );
  }

  if (await columnExists('user', 'username')) {
    await query(
      'UPDATE `user` SET `name` = COALESCE(NULLIF(`name`, ""), `username`) WHERE `username` IS NOT NULL'
    );
  }

  if (await columnExists('user', 'created_at')) {
    await query(
      'UPDATE `user` SET `create_time` = COALESCE(`create_time`, `created_at`) WHERE `created_at` IS NOT NULL'
    );
  }

  await query(
    'UPDATE `user` SET `student_id` = CONCAT("U", LPAD(`id`, 6, "0")) WHERE `student_id` IS NULL OR `student_id` = ""'
  );
  await query(
    'UPDATE `user` SET `name` = CONCAT("user_", `id`) WHERE `name` IS NULL OR `name` = ""'
  );
  await query('UPDATE `user` SET `class_id` = NULL WHERE `class_id` = 0');
  await query('UPDATE `user` SET `role` = "student" WHERE `role` IS NULL OR `role` = ""');
  await query('UPDATE `user` SET `create_time` = CURRENT_TIMESTAMP WHERE `create_time` IS NULL');

  await dropIndexesByColumn('user', 'student_id');
  await query('ALTER TABLE `user` MODIFY COLUMN `student_id` VARCHAR(20) NOT NULL');
  await query('ALTER TABLE `user` MODIFY COLUMN `name` VARCHAR(50) NOT NULL');
  await query('ALTER TABLE `user` MODIFY COLUMN `password` VARCHAR(255) NOT NULL');
  await query('ALTER TABLE `user` MODIFY COLUMN `role` VARCHAR(20) NOT NULL DEFAULT "student"');
  await query('ALTER TABLE `user` MODIFY COLUMN `create_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
  await query('CREATE UNIQUE INDEX `uk_user_student_id` ON `user` (`student_id`)');

  await query(
    `UPDATE \`user\` u
     LEFT JOIN \`class\` c ON c.id = u.class_id
     SET u.class_id = NULL
     WHERE u.class_id IS NOT NULL AND c.id IS NULL`
  );

  if (!(await indexExists('user', 'idx_user_class_id'))) {
    await query('CREATE INDEX `idx_user_class_id` ON `user` (`class_id`)');
  }

  const hasUserClassFk =
    (await foreignKeyExists('user', 'fk_user_class')) ||
    (await foreignKeyExistsByColumn('user', 'class_id', 'class'));
  if (!hasUserClassFk) {
    await query(
      'ALTER TABLE `user` ADD CONSTRAINT `fk_user_class` FOREIGN KEY (`class_id`) REFERENCES `class`(`id`) ON DELETE SET NULL'
    );
  }

  for (const columnName of LEGACY_COLUMNS_TO_DROP.user) {
    await dropColumnIfExists('user', columnName);
  }
}

async function migrateCourseTable() {
  if (!(await tableExists('course'))) {
    return;
  }

  if (!(await columnExists('course', 'title'))) {
    await query('ALTER TABLE `course` ADD COLUMN `title` VARCHAR(100) NULL');
  }
  if (!(await columnExists('course', 'description'))) {
    await query('ALTER TABLE `course` ADD COLUMN `description` TEXT NULL');
  }
  if (!(await columnExists('course', 'status'))) {
    await query('ALTER TABLE `course` ADD COLUMN `status` VARCHAR(20) NULL');
  }
  if (!(await columnExists('course', 'video_url'))) {
    await query('ALTER TABLE `course` ADD COLUMN `video_url` VARCHAR(255) NULL');
  }
  if (!(await columnExists('course', 'ppt_url'))) {
    await query('ALTER TABLE `course` ADD COLUMN `ppt_url` VARCHAR(255) NULL');
  }
  if (!(await columnExists('course', 'manual_url'))) {
    await query('ALTER TABLE `course` ADD COLUMN `manual_url` VARCHAR(255) NULL');
  }
  if (!(await columnExists('course', 'teacher_id'))) {
    await query('ALTER TABLE `course` ADD COLUMN `teacher_id` BIGINT NULL');
  }
  if (!(await columnExists('course', 'create_time'))) {
    await query('ALTER TABLE `course` ADD COLUMN `create_time` DATETIME NULL');
  }

  if (await columnExists('course', 'name')) {
    await query('UPDATE `course` SET `title` = COALESCE(NULLIF(`title`, ""), `name`) WHERE `name` IS NOT NULL');
  }
  if (await columnExists('course', 'created_at')) {
    await query('UPDATE `course` SET `create_time` = COALESCE(`create_time`, `created_at`) WHERE `created_at` IS NOT NULL');
  }

  await query(
    'UPDATE `course` SET `title` = CONCAT("course_", `id`) WHERE `title` IS NULL OR `title` = ""'
  );
  await query('UPDATE `course` SET `status` = "published" WHERE `status` IS NULL OR `status` = ""');
  await query('UPDATE `course` SET `create_time` = CURRENT_TIMESTAMP WHERE `create_time` IS NULL');

  await query('ALTER TABLE `course` MODIFY COLUMN `title` VARCHAR(100) NOT NULL');
  await query('ALTER TABLE `course` MODIFY COLUMN `status` VARCHAR(20) NOT NULL DEFAULT "draft"');
  await query('ALTER TABLE `course` MODIFY COLUMN `create_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');

  for (const columnName of LEGACY_COLUMNS_TO_DROP.course) {
    await dropColumnIfExists('course', columnName);
  }
}

async function migrateExperimentTable() {
  if (!(await tableExists('experiment'))) {
    return;
  }

  if (!(await columnExists('experiment', 'lab_key'))) {
    await query('ALTER TABLE `experiment` ADD COLUMN `lab_key` VARCHAR(64) NULL');
  }
  if (!(await columnExists('experiment', 'lab_status'))) {
    await query('ALTER TABLE `experiment` ADD COLUMN `lab_status` VARCHAR(20) NULL');
  }
  if (!(await columnExists('experiment', 'manifest_path'))) {
    await query('ALTER TABLE `experiment` ADD COLUMN `manifest_path` VARCHAR(255) NULL');
  }
  if (!(await columnExists('experiment', 'compose_path'))) {
    await query('ALTER TABLE `experiment` ADD COLUMN `compose_path` VARCHAR(255) NULL');
  }
  if (!(await columnExists('experiment', 'entry_path'))) {
    await query('ALTER TABLE `experiment` ADD COLUMN `entry_path` VARCHAR(255) NULL');
  }
  if (!(await columnExists('experiment', 'host_port'))) {
    await query('ALTER TABLE `experiment` ADD COLUMN `host_port` INT NULL');
  }
  if (!(await columnExists('experiment', 'course_id'))) {
    await query('ALTER TABLE `experiment` ADD COLUMN `course_id` BIGINT NULL');
  }
  if (!(await columnExists('experiment', 'create_time'))) {
    await query('ALTER TABLE `experiment` ADD COLUMN `create_time` DATETIME NULL');
  }
  if (await columnExists('experiment', 'created_at')) {
    await query('UPDATE `experiment` SET `create_time` = COALESCE(`create_time`, `created_at`) WHERE `created_at` IS NOT NULL');
  }
  await query('UPDATE `experiment` SET `lab_status` = "manual" WHERE `lab_status` IS NULL OR `lab_status` = ""');
  await query('ALTER TABLE `experiment` MODIFY COLUMN `lab_status` VARCHAR(20) NOT NULL DEFAULT "manual"');
  await query('UPDATE `experiment` SET `create_time` = CURRENT_TIMESTAMP WHERE `create_time` IS NULL');
  await query('ALTER TABLE `experiment` MODIFY COLUMN `create_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
  if (!(await indexExists('experiment', 'uk_experiment_lab_key'))) {
    await query('CREATE UNIQUE INDEX `uk_experiment_lab_key` ON `experiment` (`lab_key`)');
  }
  if (!(await indexExists('experiment', 'idx_experiment_course_id'))) {
    await query('CREATE INDEX `idx_experiment_course_id` ON `experiment` (`course_id`)');
  }

  await query(
    `UPDATE \`experiment\` e
     LEFT JOIN \`course\` c ON c.id = e.course_id
     SET e.course_id = NULL
     WHERE e.course_id IS NOT NULL AND c.id IS NULL`
  );

  const hasCourseFk =
    (await foreignKeyExists('experiment', 'fk_experiment_course')) ||
    (await foreignKeyExistsByColumn('experiment', 'course_id', 'course'));
  if (!hasCourseFk) {
    await query(
      'ALTER TABLE `experiment` ADD CONSTRAINT `fk_experiment_course` FOREIGN KEY (`course_id`) REFERENCES `course`(`id`) ON DELETE SET NULL'
    );
  }

  for (const columnName of LEGACY_COLUMNS_TO_DROP.experiment) {
    await dropColumnIfExists('experiment', columnName);
  }
}

async function migrateExperimentStepTable() {
  if (!(await tableExists('experiment_step'))) {
    return;
  }

  if (!(await columnExists('experiment_step', 'title'))) {
    await query('ALTER TABLE `experiment_step` ADD COLUMN `title` VARCHAR(100) NULL');
  }
  if (!(await columnExists('experiment_step', 'sort_order'))) {
    await query('ALTER TABLE `experiment_step` ADD COLUMN `sort_order` INT NULL DEFAULT 0');
  }
  if (await columnExists('experiment_step', 'step_order')) {
    await query(
      'UPDATE `experiment_step` SET `sort_order` = COALESCE(`sort_order`, `step_order`, 0) WHERE `step_order` IS NOT NULL'
    );
  }

  await query(
    'UPDATE `experiment_step` SET `title` = CONCAT("step_", `id`) WHERE `title` IS NULL OR `title` = ""'
  );
  await query('ALTER TABLE `experiment_step` MODIFY COLUMN `title` VARCHAR(100) NOT NULL');

  for (const columnName of LEGACY_COLUMNS_TO_DROP.experiment_step) {
    await dropColumnIfExists('experiment_step', columnName);
  }
}

async function migrateLabInstanceTable() {
  if (!(await tableExists('lab_instance'))) {
    return;
  }

  if (!(await columnExists('lab_instance', 'container_id'))) {
    await query('ALTER TABLE `lab_instance` ADD COLUMN `container_id` VARCHAR(255) NULL');
  }
  if (!(await columnExists('lab_instance', 'container_ip'))) {
    await query('ALTER TABLE `lab_instance` ADD COLUMN `container_ip` VARCHAR(255) NULL');
  }
  if (!(await columnExists('lab_instance', 'status'))) {
    await query('ALTER TABLE `lab_instance` ADD COLUMN `status` VARCHAR(20) NULL');
  }
  if (!(await columnExists('lab_instance', 'start_time'))) {
    await query('ALTER TABLE `lab_instance` ADD COLUMN `start_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
  }
  if (!(await columnExists('lab_instance', 'stop_time'))) {
    await query('ALTER TABLE `lab_instance` ADD COLUMN `stop_time` DATETIME NULL');
  }
  if (!(await columnExists('lab_instance', 'update_time'))) {
    await query(
      'ALTER TABLE `lab_instance` ADD COLUMN `update_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
    );
  }

  await query('ALTER TABLE `lab_instance` MODIFY COLUMN `container_ip` VARCHAR(255) NULL');
  await query('UPDATE `lab_instance` SET `status` = "running" WHERE `status` IS NULL OR `status` = ""');
}

async function cleanupLegacyTables() {
  for (const tableName of LEGACY_TABLES_TO_DROP) {
    if (await tableExists(tableName)) {
      await query(`DROP TABLE ${quoteIdentifier(tableName)}`);
    }
  }
}

function buildSeedCourseQuizQuestions(courseTitle) {
  const title = String(courseTitle || '本课程');
  const keyword = title.toLowerCase();

  if (keyword.includes('sql')) {
    return [
      {
        title: `${title} - 核心原理`,
        questionText: '以下哪项最容易引发 SQL 注入漏洞？',
        optionA: '后端直接拼接用户输入到 SQL 语句',
        optionB: '后端使用参数化查询并限制权限',
        optionC: '后端开启数据库审计日志',
        optionD: '后端对错误进行统一处理',
        correctOption: 'A',
        analysis: 'SQL 注入的根因通常是字符串拼接执行动态 SQL。'
      },
      {
        title: `${title} - 防护策略`,
        questionText: '在修复 SQL 注入时，优先级最高的措施是？',
        optionA: '隐藏数据库版本信息',
        optionB: '使用参数化查询/预编译语句',
        optionC: '仅在前端做输入长度限制',
        optionD: '把报错页面改成 404',
        correctOption: 'B',
        analysis: '预编译/参数化是最核心且直接有效的防护措施。'
      }
    ];
  }

  if (keyword.includes('xss') || keyword.includes('csrf')) {
    return [
      {
        title: `${title} - 漏洞识别`,
        questionText: '针对存储型 XSS，最关键的防护动作是？',
        optionA: '前端只做长度校验',
        optionB: '输出到页面前做上下文编码',
        optionC: '关闭浏览器缓存',
        optionD: '仅替换 script 字符串',
        correctOption: 'B',
        analysis: '上下文编码是防止恶意脚本在页面执行的关键。'
      },
      {
        title: `${title} - CSRF 防护`,
        questionText: '下列哪项是标准的 CSRF 防护方案？',
        optionA: '增加验证码图片尺寸',
        optionB: '所有接口都改 GET 请求',
        optionC: '使用 CSRF Token + SameSite Cookie',
        optionD: '只校验 User-Agent',
        correctOption: 'C',
        analysis: 'Token 校验与 SameSite Cookie 是通用且有效的组合。'
      }
    ];
  }

  if (keyword.includes('密码') || keyword.includes('rsa') || keyword.includes('签名')) {
    return [
      {
        title: `${title} - 理论理解`,
        questionText: '数字签名主要用于保证哪一项安全属性？',
        optionA: '可用性',
        optionB: '完整性与不可否认性',
        optionC: '压缩效率',
        optionD: '网络带宽',
        correctOption: 'B',
        analysis: '签名用于证明内容未被篡改并可追溯签名者。'
      },
      {
        title: `${title} - 实践判断`,
        questionText: '在非对称加密体系中，公钥通常用于？',
        optionA: '解密和签名',
        optionB: '加密和验签',
        optionC: '仅做哈希计算',
        optionD: '替代随机数生成器',
        correctOption: 'B',
        analysis: '公钥用于加密或验签，私钥用于解密或签名。'
      }
    ];
  }

  if (keyword.includes('系统') || keyword.includes('可信计算')) {
    return [
      {
        title: `${title} - 安全基线`,
        questionText: '操作系统加固中最基础且高收益的措施是？',
        optionA: '最小权限 + 补丁更新',
        optionB: '禁用所有日志',
        optionC: '仅修改桌面壁纸',
        optionD: '关闭身份认证',
        correctOption: 'A',
        analysis: '最小权限和及时打补丁是系统安全基线。'
      },
      {
        title: `${title} - 风险控制`,
        questionText: '面对未知可执行文件，最稳妥的处理是？',
        optionA: '直接在生产机运行',
        optionB: '先在隔离环境中验证行为',
        optionC: '共享给所有同学一起执行',
        optionD: '关闭杀软后再运行',
        correctOption: 'B',
        analysis: '隔离验证可显著降低主机被入侵风险。'
      }
    ];
  }

  return [
    {
      title: `${title} - 核心目标`,
      questionText: `学习《${title}》时，最推荐的路径是？`,
      optionA: '先掌握原理，再完成实验并复盘',
      optionB: '只背结论，不做实验',
      optionC: '只运行工具，不看分析过程',
      optionD: '跳过日志与记录',
      correctOption: 'A',
      analysis: '原理 + 实操 + 复盘是最稳健的学习路径。'
    },
    {
      title: `${title} - 学习方法`,
      questionText: '在安全课程中，哪项习惯最能提升实战能力？',
      optionA: '只看结果，不记录过程',
      optionB: '每次实验形成可复用的笔记模板',
      optionC: '只关注漏洞名称',
      optionD: '完全依赖他人脚本',
      correctOption: 'B',
      analysis: '结构化笔记可以沉淀可复用方法并提升迁移能力。'
    }
  ];
}

async function seedCourseQuizQuestions() {
  if (!(await tableExists('course_quiz_question')) || !(await tableExists('course'))) {
    return;
  }

  const docQuizContext = buildCourseQuizContext(path.resolve(__dirname, 'data', 'teaching_doc_import.json'));
  const courses = await query('SELECT id, title FROM `course` ORDER BY id ASC');

  for (const course of courses) {
    const existingRows = await query(
      'SELECT id, title, question_text FROM `course_quiz_question` WHERE course_id = ? ORDER BY sort_order ASC, id ASC',
      [course.id]
    );
    const docQuestions = resolveCourseQuizQuestions(course.title, docQuizContext, 15);

    const shouldUseDocQuestions =
      docQuestions.length > 0 &&
      existingRows.length > 0 &&
      existingRows.every((row) => {
        const text = String(row?.question_text || '');
        return (
          text === '以下哪项最容易引发 SQL 注入漏洞？' ||
          text === '在修复 SQL 注入时，优先级最高的措施是？' ||
          text === '针对存储型 XSS，最关键的防护动作是？' ||
          text === '下列哪项是标准的 CSRF 防护方案？' ||
          text === '数字签名主要用于保证哪一项安全属性？' ||
          text === '在非对称加密体系中，公钥通常用于？' ||
          text === '操作系统加固中最基础且高收益的措施是？' ||
          text === '面对未知可执行文件，最稳妥的处理是？' ||
          text === '在安全课程中，哪项习惯最能提升实战能力？' ||
          text.startsWith('学习《')
        );
      });

    if (existingRows.length > 0 && !shouldUseDocQuestions) {
      continue;
    }

    if (existingRows.length > 0 && shouldUseDocQuestions) {
      await query('DELETE FROM `course_quiz_question` WHERE course_id = ?', [course.id]);
    }

    const seedQuestions = docQuestions.length > 0 ? docQuestions : buildSeedCourseQuizQuestions(course.title);
    const normalizedQuestions = seedQuestions
      .map((question, index) => {
        const questionText = String(question.questionText || question.question_text || '').trim();
        const optionA = String(question.optionA || question.option_a || '').trim();
        const optionB = String(question.optionB || question.option_b || '').trim();
        const optionC = String(question.optionC || question.option_c || '').trim();
        const optionD = String(question.optionD || question.option_d || '').trim();
        const correctOption = String(question.correctOption || question.correct_option || '')
          .trim()
          .toUpperCase();

        if (!questionText || !optionA || !optionB || !optionC || !optionD || !['A', 'B', 'C', 'D'].includes(correctOption)) {
          return null;
        }

        return {
          title: String(question.title || `课程练习 ${index + 1}`).slice(0, 200),
          questionText,
          optionA,
          optionB,
          optionC,
          optionD,
          correctOption,
          analysis: String(question.analysis || ''),
          sortOrder: Number.isFinite(Number(question.sortOrder || question.sort_order))
            ? Number(question.sortOrder || question.sort_order)
            : (index + 1) * 10
        };
      })
      .filter(Boolean);

    if (normalizedQuestions.length === 0) {
      continue;
    }

    for (const question of normalizedQuestions) {
      await query(
        `INSERT INTO \`course_quiz_question\`
          (course_id, title, question_text, option_a, option_b, option_c, option_d, correct_option, analysis, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          course.id,
          question.title,
          question.questionText,
          question.optionA,
          question.optionB,
          question.optionC,
          question.optionD,
          question.correctOption,
          question.analysis,
          question.sortOrder
        ]
      );
    }
  }
}

async function initializeSchema() {
  await createBaseTables();
  await migrateClassTable();
  await migrateUserTable();
  await syncLegacyStudentClasses();
  await migrateCourseTable();
  await migrateExperimentTable();
  await migrateExperimentStepTable();
  await migrateLabInstanceTable();
  await cleanupLegacyTables();
  await seedCourseQuizQuestions();
}

async function seedDefaultData() {
  const countRows = await query('SELECT COUNT(*) AS count FROM `user`');
  if ((countRows[0]?.count || 0) > 0) {
    return;
  }

  let defaultClassId = null;
  const classRows = await query('SELECT id FROM `class` ORDER BY id ASC LIMIT 1');
  if (classRows.length > 0) {
    defaultClassId = classRows[0].id;
  } else {
    const result = await query(
      `INSERT INTO \`class\` (name, class_code, head_teacher, created_year, status, description)
       VALUES (?, ?, ?, ?, 'normal', ?)`,
      ['软件工程2023级1班', 'SE202301', '教师用户', 2023, '系统初始化自动创建的演示班级']
    );
    defaultClassId = result.insertId;
  }

  const defaults = [
    {
      student_id: 'admin001',
      name: '系统管理员',
      gender: '男',
      major: null,
      class_id: null,
      password: 'admin123',
      role: 'admin'
    },
    {
      student_id: 'teacher001',
      name: '教师用户',
      gender: '男',
      major: null,
      class_id: null,
      password: 'teacher123',
      role: 'teacher'
    },
    {
      student_id: '2023001',
      name: '学生用户',
      gender: '男',
      major: '软件工程',
      class_id: defaultClassId,
      password: 'student123',
      role: 'student'
    }
  ];

  for (const user of defaults) {
    const hashedPassword = await bcrypt.hash(user.password, appConfig.bcrypt.saltRounds);
    await query(
      `INSERT INTO \`user\` (student_id, name, gender, major, class_id, password, role)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [user.student_id, user.name, user.gender, user.major, user.class_id, hashedPassword, user.role]
    );
  }
}

async function createUsersTable() {
  await initializeSchema();
}

async function createCourseTable() {
  await initializeSchema();
}

async function insertDefaultData() {
  await seedDefaultData();
}

module.exports = {
  testConnection,
  query,
  closePool,
  initializeSchema,
  seedDefaultData,
  createUsersTable,
  createCourseTable,
  insertDefaultData
};

