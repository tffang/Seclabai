const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const config = require('./config');
const db = require('./db');
const logger = require('./logger');
const { showCoolStartup } = require('./startup');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const courseRoutes = require('./routes/courses');
const studentRoutes = require('./routes/students');
const classRoutes = require('./routes/classes');
const experimentRoutes = require('./routes/experiments');
const labRoutes = require('./routes/labs');
const communityRoutes = require('./routes/community');
const learningRecordRoutes = require('./routes/learning-records');
const aiRoutes = require('./routes/ai');
const knowledgeDocumentRoutes = require('./routes/knowledge-documents');
const achievementRoutes = require('./routes/achievements');
const feedbackRoutes = require('./routes/feedback');

const app = express();
const port = config.server.port;
app.set('etag', false);

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  const startAt = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - startAt;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });
  next();
});

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'ok',
    time: new Date().toISOString()
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/experiments', experimentRoutes);
app.use('/api/labs', labRoutes);
app.use('/api/community', communityRoutes);
app.use('/api/learning-records', learningRecordRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/knowledge-documents', knowledgeDocumentRoutes);
app.use('/api/achievements', achievementRoutes);
app.use('/api/feedback', feedbackRoutes);

function errorHandler(err, req, res, next) {
  logger.error(`API error: ${req.method} ${req.originalUrl} - ${err.message}`);
  logger.error(err.stack || err);

  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || '服务器内部错误'
  });
}

app.use(errorHandler);

async function initDatabase() {
  logger.info('Initializing database...');
  await db.testConnection();
  await db.initializeSchema();
  await db.seedDefaultData();
  logger.info('Database initialized');
}

async function startServer() {
  try {
    await showCoolStartup();
    await initDatabase();

    const uploadAbsolutePath = path.join(__dirname, config.upload.directory);
    if (!fs.existsSync(uploadAbsolutePath)) {
      fs.mkdirSync(uploadAbsolutePath, { recursive: true });
    }
    app.use(`/${config.upload.directory}`, express.static(uploadAbsolutePath));

    const server = app.listen(port, () => {
      logger.info(`Server started at http://localhost:${port}`);
      console.log(`Server started at http://localhost:${port}`);
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}, shutting down...`);
      server.close(async () => {
        try {
          await db.closePool();
        } catch (error) {
          logger.error(`Failed to close DB pool: ${error.message}`);
        }
        process.exit(0);
      });

      setTimeout(() => {
        process.exit(1);
      }, 5000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    logger.error(`Server startup failed: ${error.message}`);
    logger.error(error.stack || error);
    process.exit(1);
  }
}

startServer();
