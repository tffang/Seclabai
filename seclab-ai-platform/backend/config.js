const fs = require('fs');
const path = require('path');

if (typeof process.loadEnvFile === 'function') {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

function toInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function toBool(value, fallback = false) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

module.exports = {
  server: {
    port: toInt(process.env.PORT, 8080)
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'dev-jwt-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '1h'
  },

  bcrypt: {
    saltRounds: toInt(process.env.BCRYPT_SALT_ROUNDS, 10)
  },

  upload: {
    directory: process.env.UPLOAD_DIR || 'uploads'
  },

  default: {
    userId: toInt(process.env.DEFAULT_USER_ID, 2)
  },

  ai: {
    enabled: toBool(process.env.AI_ENABLED, true),
    apiKey: process.env.OPENAI_API_KEY || '',
    baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    chatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
    requestTimeoutMs: toInt(process.env.AI_REQUEST_TIMEOUT_MS, 60000),
    topK: toInt(process.env.AI_TOP_K, 4),
    chunkSize: toInt(process.env.AI_CHUNK_SIZE, 700),
    chunkOverlap: toInt(process.env.AI_CHUNK_OVERLAP, 120),
    indexPath: process.env.AI_INDEX_PATH || 'data/rag-index.json',
    useEmbeddings: toBool(process.env.AI_USE_EMBEDDINGS, true),
    maxAnswerTokens: toInt(process.env.AI_MAX_ANSWER_TOKENS, 700)
  }
};
