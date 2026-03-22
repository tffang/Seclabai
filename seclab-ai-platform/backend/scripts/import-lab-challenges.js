const fs = require('fs');
const path = require('path');
const db = require('../db');

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');
const includeDraft = args.has('--include-draft');

const projectRoot = path.resolve(__dirname, '..', '..');
const challengesRoot = path.join(projectRoot, 'labs', 'challenges');

function toPosixPath(value) {
  return value.replace(/\\/g, '/');
}

function safeString(value) {
  if (value === undefined || value === null) {
    return null;
  }
  const text = String(value).trim();
  return text === '' ? null : text;
}

function toNumberOrNull(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function readChallengeManifest(manifestPath) {
  const raw = fs.readFileSync(manifestPath, 'utf8');
  return JSON.parse(raw);
}

function discoverChallenges(rootDir) {
  const dirs = fs.readdirSync(rootDir, { withFileTypes: true });
  const found = [];

  for (const entry of dirs) {
    if (!entry.isDirectory()) {
      continue;
    }
    const dirPath = path.join(rootDir, entry.name);
    const manifestPath = path.join(dirPath, 'challenge.json');
    if (!fs.existsSync(manifestPath)) {
      continue;
    }
    const manifest = readChallengeManifest(manifestPath);
    found.push({
      name: entry.name,
      dirPath,
      manifestPath,
      manifest
    });
  }

  return found;
}

function validateChallenge(challenge) {
  const errors = [];
  const { manifest, dirPath, name } = challenge;

  if (!safeString(manifest.labKey)) {
    errors.push('缺少 labKey');
  }
  if (!safeString(manifest.title)) {
    errors.push('缺少 title');
  }
  if (!safeString(manifest.status)) {
    errors.push('缺少 status');
  }

  const composeFile = manifest?.runtime?.composeFile;
  if (manifest.status === 'active' && safeString(composeFile)) {
    const composePath = path.join(dirPath, composeFile);
    if (!fs.existsSync(composePath)) {
      errors.push(`active 题目缺少 compose 文件: ${composeFile}`);
    }
  }

  if (manifest.status === 'active' && !safeString(composeFile)) {
    errors.push('active 题目缺少 runtime.composeFile');
  }

  if (errors.length > 0) {
    return `[${name}] ${errors.join('；')}`;
  }
  return null;
}

function buildExperimentRecord(challenge) {
  const { manifest, manifestPath, dirPath } = challenge;
  const firstFlag = Array.isArray(manifest.flags) ? safeString(manifest.flags[0]?.value) : null;
  const score = toNumberOrNull(manifest.score) ?? 0;
  const hostPort = toNumberOrNull(manifest?.entry?.hostPort);
  const composeFile = safeString(manifest?.runtime?.composeFile);

  const manifestRelativePath = toPosixPath(path.relative(projectRoot, manifestPath));
  const composeRelativePath = composeFile
    ? toPosixPath(path.relative(projectRoot, path.join(dirPath, composeFile)))
    : null;
  const dockerImage = composeRelativePath ? `compose:${composeRelativePath}` : null;

  return {
    lab_key: safeString(manifest.labKey),
    lab_status: safeString(manifest.status) || 'draft',
    title: safeString(manifest.title),
    description: safeString(manifest.description),
    difficulty: safeString(manifest.difficulty),
    flag: firstFlag,
    score,
    docker_image: dockerImage,
    manifest_path: manifestRelativePath,
    compose_path: composeRelativePath,
    entry_path: safeString(manifest?.entry?.urlPath) || '/',
    host_port: hostPort
  };
}

function extractHints(challenge) {
  const hints = Array.isArray(challenge.manifest.hints) ? challenge.manifest.hints : [];
  return hints
    .map((item) => safeString(item))
    .filter((item) => item);
}

async function upsertExperiment(record) {
  const rows = await db.query(
    'SELECT id FROM `experiment` WHERE `lab_key` = ? LIMIT 1',
    [record.lab_key]
  );

  if (rows.length > 0) {
    const id = rows[0].id;
    await db.query(
      `UPDATE \`experiment\`
       SET \`lab_status\` = ?,
           \`title\` = ?,
           \`description\` = ?,
           \`difficulty\` = ?,
           \`flag\` = ?,
           \`score\` = ?,
           \`docker_image\` = ?,
           \`manifest_path\` = ?,
           \`compose_path\` = ?,
           \`entry_path\` = ?,
           \`host_port\` = ?
       WHERE \`id\` = ?`,
      [
        record.lab_status,
        record.title,
        record.description,
        record.difficulty,
        record.flag,
        record.score,
        record.docker_image,
        record.manifest_path,
        record.compose_path,
        record.entry_path,
        record.host_port,
        id
      ]
    );
    return { id, action: 'updated' };
  }

  const result = await db.query(
    `INSERT INTO \`experiment\`
      (\`lab_key\`, \`lab_status\`, \`title\`, \`description\`, \`difficulty\`, \`flag\`, \`score\`,
       \`docker_image\`, \`manifest_path\`, \`compose_path\`, \`entry_path\`, \`host_port\`)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.lab_key,
      record.lab_status,
      record.title,
      record.description,
      record.difficulty,
      record.flag,
      record.score,
      record.docker_image,
      record.manifest_path,
      record.compose_path,
      record.entry_path,
      record.host_port
    ]
  );

  return { id: result.insertId, action: 'created' };
}

async function replaceExperimentSteps(experimentId, hints) {
  await db.query('DELETE FROM `experiment_step` WHERE `experiment_id` = ?', [experimentId]);

  for (let i = 0; i < hints.length; i += 1) {
    await db.query(
      `INSERT INTO \`experiment_step\` (\`experiment_id\`, \`title\`, \`content\`, \`sort_order\`)
       VALUES (?, ?, ?, ?)`,
      [experimentId, `提示 ${i + 1}`, hints[i], i + 1]
    );
  }
}

async function run() {
  if (!fs.existsSync(challengesRoot)) {
    throw new Error(`目录不存在: ${challengesRoot}`);
  }

  const challenges = discoverChallenges(challengesRoot);
  if (challenges.length === 0) {
    console.log('未找到 challenge.json，未执行导入。');
    return;
  }

  const validationErrors = challenges.map(validateChallenge).filter(Boolean);
  if (validationErrors.length > 0) {
    throw new Error(`发现元数据错误:\n- ${validationErrors.join('\n- ')}`);
  }

  const selected = challenges.filter((challenge) => {
    if (includeDraft) {
      return true;
    }
    return challenge.manifest.status === 'active';
  });

  if (selected.length === 0) {
    console.log('没有可导入的题目（当前仅 draft，且未开启 --include-draft）。');
    return;
  }

  if (isDryRun) {
    console.log(`Dry Run: 共发现 ${selected.length} 个可导入题目`);
    for (const challenge of selected) {
      const record = buildExperimentRecord(challenge);
      const hintCount = extractHints(challenge).length;
      console.log(`- ${record.lab_key} | ${record.title} | status=${record.lab_status} | hints=${hintCount}`);
    }
    return;
  }

  await db.initializeSchema();

  let created = 0;
  let updated = 0;

  for (const challenge of selected) {
    const record = buildExperimentRecord(challenge);
    const hints = extractHints(challenge);
    const result = await upsertExperiment(record);
    await replaceExperimentSteps(result.id, hints);

    if (result.action === 'created') {
      created += 1;
    } else {
      updated += 1;
    }

    console.log(`[${result.action}] ${record.lab_key} -> experiment_id=${result.id}`);
  }

  console.log(`导入完成：created=${created}, updated=${updated}, total=${selected.length}`);
}

run()
  .catch((error) => {
    console.error(`导入失败: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.closePool();
  });

