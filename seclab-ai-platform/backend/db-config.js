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

module.exports = {
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '1128',
  database: process.env.DB_NAME || 'seclab_ai',
  port: toInt(process.env.DB_PORT, 3306),
  charset: process.env.DB_CHARSET || 'utf8mb4',
  connectionLimit: toInt(process.env.DB_CONNECTION_LIMIT, 10),
  queueLimit: toInt(process.env.DB_QUEUE_LIMIT, 0)
};
