const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const logger = require('../logger');

const projectRoot = path.resolve(__dirname, '..', '..');
const labTargetHost = process.env.LAB_TARGET_HOST || 'localhost';
const defaultStartTimeoutMs = toPositiveInt(process.env.LAB_START_TIMEOUT_MS) || 180000;
const defaultStopTimeoutMs = toPositiveInt(process.env.LAB_STOP_TIMEOUT_MS) || 120000;

function toPositiveInt(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

function normalizeEntryPath(entryPath) {
  const raw = String(entryPath || '/').trim();
  if (!raw) {
    return '/';
  }
  return raw.startsWith('/') ? raw : `/${raw}`;
}

function normalizeRuntimeType(type, hasComposePath) {
  const raw = String(type || '').trim().toLowerCase();
  if (raw) {
    return raw;
  }
  return hasComposePath ? 'docker-compose' : 'manual';
}

function isPathInside(parentPath, childPath) {
  const parent = path.resolve(parentPath).toLowerCase();
  const child = path.resolve(childPath).toLowerCase();
  return child === parent || child.startsWith(`${parent}${path.sep.toLowerCase()}`);
}

function resolveProjectRelativePath(relativePath) {
  if (!relativePath) {
    return null;
  }
  const absPath = path.resolve(projectRoot, relativePath);
  if (!isPathInside(projectRoot, absPath)) {
    throw new Error(`非法路径: ${relativePath}`);
  }
  return absPath;
}

function readManifest(experiment) {
  if (!experiment?.manifest_path) {
    return null;
  }

  const manifestPath = resolveProjectRelativePath(experiment.manifest_path);
  if (!manifestPath || !fs.existsSync(manifestPath)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(manifestPath, 'utf8');
    return {
      path: manifestPath,
      content: JSON.parse(raw)
    };
  } catch (error) {
    logger.warn(`Failed to read manifest for experiment ${experiment.id}: ${error.message}`);
    return null;
  }
}

function resolveComposePath(experiment, manifestInfo) {
  if (experiment?.compose_path) {
    const composePath = resolveProjectRelativePath(experiment.compose_path);
    if (composePath && fs.existsSync(composePath)) {
      return composePath;
    }
  }

  const composeFile = manifestInfo?.content?.runtime?.composeFile;
  if (!composeFile || !manifestInfo?.path) {
    return null;
  }

  const composePath = path.resolve(path.dirname(manifestInfo.path), composeFile);
  if (!isPathInside(projectRoot, composePath)) {
    return null;
  }
  return fs.existsSync(composePath) ? composePath : null;
}

function loadRuntimeMeta(experiment) {
  const manifestInfo = readManifest(experiment);
  const runtime = manifestInfo?.content?.runtime || {};
  const entry = manifestInfo?.content?.entry || {};
  const composePath = resolveComposePath(experiment, manifestInfo);
  const hasComposePath = Boolean(composePath);

  const runtimeType = normalizeRuntimeType(runtime.type, hasComposePath);
  const hostPort = toPositiveInt(experiment?.host_port) || toPositiveInt(entry.hostPort) || null;
  const entryPath = normalizeEntryPath(experiment?.entry_path || entry.urlPath || '/');
  const maxConcurrentPerUser = toPositiveInt(runtime.maxConcurrentPerUser) || 1;
  const cooldownSeconds = toPositiveInt(runtime.cooldownSeconds) || 0;
  const autoStopMinutes = toPositiveInt(runtime.autoStopMinutes) || 0;

  return {
    runtimeType,
    composePath,
    composeWorkdir: composePath ? path.dirname(composePath) : null,
    hostPort,
    entryPath,
    maxConcurrentPerUser,
    cooldownSeconds,
    autoStopMinutes
  };
}

function buildTargetUrl(hostPort, entryPath) {
  if (!hostPort) {
    return '';
  }
  return `http://${labTargetHost}:${hostPort}${normalizeEntryPath(entryPath)}`;
}

function buildComposeProjectName(userId, experimentId) {
  return `seclab_u${Number(userId)}_e${Number(experimentId)}`;
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd || process.cwd(),
      env: options.env || process.env,
      windowsHide: true
    });

    const stdoutChunks = [];
    const stderrChunks = [];
    const timeoutMs = options.timeoutMs || 120000;

    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`${command} 执行超时 (${timeoutMs}ms)`));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => stdoutChunks.push(String(chunk)));
    child.stderr.on('data', (chunk) => stderrChunks.push(String(chunk)));

    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      const stdout = stdoutChunks.join('').trim();
      const stderr = stderrChunks.join('').trim();
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      const error = new Error(stderr || stdout || `${command} 执行失败 (exit=${code})`);
      error.code = code;
      error.stdout = stdout;
      error.stderr = stderr;
      reject(error);
    });
  });
}

async function runCompose(composePath, projectName, composeArgs, options = {}) {
  const args = ['compose', '-f', composePath, '-p', projectName, ...composeArgs];
  return runCommand('docker', args, options);
}

function checkPortAvailable(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, '127.0.0.1');
  });
}

function getRandomFreePort() {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once('error', reject);
    tester.once('listening', () => {
      const address = tester.address();
      tester.close(() => {
        if (typeof address === 'object' && address && address.port) {
          resolve(address.port);
          return;
        }
        reject(new Error('无法获取可用端口'));
      });
    });
    tester.listen(0, '127.0.0.1');
  });
}

async function pickHostPort(preferredPort) {
  if (preferredPort && (await checkPortAvailable(preferredPort))) {
    return preferredPort;
  }

  if (preferredPort) {
    for (let offset = 1; offset <= 30; offset += 1) {
      const candidate = preferredPort + offset;
      if (candidate > 65535) {
        break;
      }
      if (await checkPortAvailable(candidate)) {
        return candidate;
      }
    }
  }

  return getRandomFreePort();
}

function shouldAutoStop(startTime, autoStopMinutes) {
  if (!autoStopMinutes) {
    return false;
  }
  const startedAt = new Date(startTime);
  if (Number.isNaN(startedAt.getTime())) {
    return false;
  }
  const expireAt = startedAt.getTime() + autoStopMinutes * 60 * 1000;
  return Date.now() >= expireAt;
}

function computeCooldownRemainingSeconds(stopTime, cooldownSeconds) {
  if (!stopTime || !cooldownSeconds) {
    return 0;
  }
  const stoppedAt = new Date(stopTime);
  if (Number.isNaN(stoppedAt.getTime())) {
    return 0;
  }
  const elapsed = (Date.now() - stoppedAt.getTime()) / 1000;
  const remain = Math.ceil(cooldownSeconds - elapsed);
  return remain > 0 ? remain : 0;
}

async function startLabRuntime(experiment, userId) {
  const runtime = loadRuntimeMeta(experiment);
  const projectName = buildComposeProjectName(userId, experiment.id);

  if (runtime.runtimeType !== 'docker-compose' || !runtime.composePath) {
    return {
      runtime,
      projectName: null,
      hostPort: runtime.hostPort,
      targetUrl: buildTargetUrl(runtime.hostPort, runtime.entryPath),
      containerLabel: null
    };
  }

  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidatePort = await pickHostPort(runtime.hostPort ? runtime.hostPort + attempt : null);
    const env = {
      ...process.env,
      LAB_HOST_PORT: String(candidatePort)
    };

    try {
      await runCompose(runtime.composePath, projectName, ['up', '-d', '--build', '--remove-orphans'], {
        cwd: runtime.composeWorkdir,
        env,
        timeoutMs: defaultStartTimeoutMs
      });

      return {
        runtime: { ...runtime, hostPort: candidatePort },
        projectName,
        hostPort: candidatePort,
        targetUrl: buildTargetUrl(candidatePort, runtime.entryPath),
        containerLabel: projectName
      };
    } catch (error) {
      lastError = error;
      const errorText = `${error.stderr || ''}\n${error.stdout || ''}`.toLowerCase();
      const isPortConflict = errorText.includes('port is already allocated') || errorText.includes('address already in use');
      if (!isPortConflict) {
        break;
      }
    }
  }

  throw lastError || new Error('启动靶机失败');
}

async function stopLabRuntime(instance, experiment, options = {}) {
  const runtime = loadRuntimeMeta(experiment);
  const projectName = instance?.container_id || buildComposeProjectName(instance?.user_id, experiment.id);

  if (runtime.runtimeType !== 'docker-compose' || !runtime.composePath || !projectName) {
    return { runtime, warning: null };
  }

  try {
    await runCompose(runtime.composePath, projectName, ['down', '-v', '--remove-orphans'], {
      cwd: runtime.composeWorkdir,
      env: process.env,
      timeoutMs: defaultStopTimeoutMs
    });
    return { runtime, warning: null };
  } catch (error) {
    const output = `${error.stderr || ''}\n${error.stdout || ''}`.toLowerCase();
    const noResource =
      output.includes('no such service') ||
      output.includes('network') && output.includes('not found') ||
      output.includes('no containers to stop') ||
      output.includes('not running');

    if (noResource || options.force) {
      logger.warn(`Stop compose warning (instance=${instance?.id || 'unknown'}): ${error.message}`);
      return { runtime, warning: error.message };
    }
    throw error;
  }
}

module.exports = {
  loadRuntimeMeta,
  startLabRuntime,
  stopLabRuntime,
  shouldAutoStop,
  computeCooldownRemainingSeconds,
  buildTargetUrl
};
