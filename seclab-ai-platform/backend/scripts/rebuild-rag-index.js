const db = require('../db');
const ragService = require('../services/rag-service');

async function main() {
  try {
    await db.testConnection();
    await db.initializeSchema();

    const summary = await ragService.rebuildIndex({ requestedBy: 'cli' });
    console.log('RAG index rebuild completed:');
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await db.closePool();
  }
}

main().catch((error) => {
  console.error('Failed to rebuild RAG index:', error.message);
  process.exit(1);
});
