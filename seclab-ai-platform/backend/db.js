const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const dbConfig = require('./db-config');
const appConfig = require('./config');
const logger = require('./logger');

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
  experiment: ['course_id', 'created_at'],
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
  const [results] = await pool.execute(sql, params);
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
    CREATE TABLE IF NOT EXISTS \`user\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`student_id\` VARCHAR(20) NOT NULL UNIQUE,
      \`name\` VARCHAR(50) NOT NULL,
      \`gender\` VARCHAR(10) NULL,
      \`major\` VARCHAR(50) NULL,
      \`password\` VARCHAR(255) NOT NULL,
      \`role\` VARCHAR(20) NOT NULL DEFAULT 'student',
      \`create_time\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS \`course\` (
      \`id\` BIGINT PRIMARY KEY AUTO_INCREMENT,
      \`title\` VARCHAR(100) NOT NULL,
      \`description\` TEXT NULL,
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
      \`docker_image\` VARCHAR(255) NULL,
      \`manifest_path\` VARCHAR(255) NULL,
      \`compose_path\` VARCHAR(255) NULL,
      \`entry_path\` VARCHAR(255) NULL,
      \`host_port\` INT NULL,
      UNIQUE KEY \`uk_experiment_lab_key\` (\`lab_key\`),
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
  await query('UPDATE `user` SET `role` = "student" WHERE `role` IS NULL OR `role` = ""');
  await query('UPDATE `user` SET `create_time` = CURRENT_TIMESTAMP WHERE `create_time` IS NULL');

  await dropIndexesByColumn('user', 'student_id');
  await query('ALTER TABLE `user` MODIFY COLUMN `student_id` VARCHAR(20) NOT NULL');
  await query('ALTER TABLE `user` MODIFY COLUMN `name` VARCHAR(50) NOT NULL');
  await query('ALTER TABLE `user` MODIFY COLUMN `password` VARCHAR(255) NOT NULL');
  await query('ALTER TABLE `user` MODIFY COLUMN `role` VARCHAR(20) NOT NULL DEFAULT "student"');
  await query('ALTER TABLE `user` MODIFY COLUMN `create_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
  await query('CREATE UNIQUE INDEX `uk_user_student_id` ON `user` (`student_id`)');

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
  await query('UPDATE `course` SET `create_time` = CURRENT_TIMESTAMP WHERE `create_time` IS NULL');

  await query('ALTER TABLE `course` MODIFY COLUMN `title` VARCHAR(100) NOT NULL');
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

async function initializeSchema() {
  await createBaseTables();
  await migrateUserTable();
  await migrateCourseTable();
  await migrateExperimentTable();
  await migrateExperimentStepTable();
  await migrateLabInstanceTable();
  await cleanupLegacyTables();
}

async function seedDefaultData() {
  const countRows = await query('SELECT COUNT(*) AS count FROM `user`');
  if ((countRows[0]?.count || 0) > 0) {
    return;
  }

  const defaults = [
    {
      student_id: 'admin001',
      name: '系统管理员',
      gender: '男',
      major: null,
      password: 'admin123',
      role: 'admin'
    },
    {
      student_id: 'teacher001',
      name: '教师用户',
      gender: '男',
      major: null,
      password: 'teacher123',
      role: 'teacher'
    },
    {
      student_id: '2023001',
      name: '学生用户',
      gender: '男',
      major: '软件工程',
      password: 'student123',
      role: 'student'
    }
  ];

  for (const user of defaults) {
    const hashedPassword = await bcrypt.hash(user.password, appConfig.bcrypt.saltRounds);
    await query(
      `INSERT INTO \`user\` (student_id, name, gender, major, password, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [user.student_id, user.name, user.gender, user.major, hashedPassword, user.role]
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
