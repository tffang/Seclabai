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
  // 服务器配置
  server: {
    port: toInt(process.env.PORT, 8080)
  },

  // JWT配置
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-jwt-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '1h'
  },

  // 密码加密配置
  bcrypt: {
    saltRounds: toInt(process.env.BCRYPT_SALT_ROUNDS, 10)
  },

  // 文件上传配置
  upload: {
    directory: process.env.UPLOAD_DIR || 'uploads'
  },

  // 默认用户ID（临时使用，后续应该从JWT中获取）
  default: {
    userId: toInt(process.env.DEFAULT_USER_ID, 2)
  }
};
