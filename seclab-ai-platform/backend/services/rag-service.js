const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const db = require('../db');
const config = require('../config');
const logger = require('../logger');

const INDEX_VERSION = 1;

let indexCache = null;
let indexCacheMtimeMs = 0;
let rebuildingPromise = null;

function getIndexPath() {
  return path.resolve(__dirname, '..', config.ai.indexPath);
}

function ensureIndexDir() {
  const indexPath = getIndexPath();
  const dir = path.dirname(indexPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function createEmptyIndex() {
  return {
    version: INDEX_VERSION,
    builtAt: null,
    builtBy: null,
    settings: {
      chunkSize: config.ai.chunkSize,
      chunkOverlap: config.ai.chunkOverlap,
      topK: config.ai.topK,
      embeddingModel: config.ai.embeddingModel,
      useEmbeddings: config.ai.useEmbeddings
    },
    stats: {
      documentCount: 0,
      chunkCount: 0,
      hasEmbeddings: false,
      termsCount: 0
    },
    idf: {},
    documents: [],
    chunks: []
  };
}

function normalizeText(text) {
  return String(text || '')
    .replace(/\r/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ ]{2,}/g, ' ')
    .trim();
}

function splitIntoChunks(text, chunkSize, overlap) {
  const cleaned = normalizeText(text);
  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const chunks = [];
  let start = 0;

  while (start < cleaned.length) {
    const hardEnd = Math.min(cleaned.length, start + chunkSize);
    let slice = cleaned.slice(start, hardEnd);

    if (hardEnd < cleaned.length) {
      const breakCandidates = [slice.lastIndexOf('\n'), slice.lastIndexOf('。'), slice.lastIndexOf('；'), slice.lastIndexOf('. ')];
      const softBreak = Math.max(...breakCandidates);
      if (softBreak > Math.floor(chunkSize * 0.6)) {
        slice = slice.slice(0, softBreak + 1);
      }
    }

    const normalizedSlice = normalizeText(slice);
    if (normalizedSlice) {
      chunks.push(normalizedSlice);
    }

    if (hardEnd >= cleaned.length) {
      break;
    }

    const step = Math.max(1, normalizedSlice.length - overlap);
    start += step;
  }

  return chunks;
}

function tokenize(text) {
  const normalized = normalizeText(text).toLowerCase();
  const englishTerms = normalized.match(/[a-z0-9_./:-]{2,}/g) || [];

  const chineseChars = normalized.match(/[\u4e00-\u9fff]/g) || [];
  const chineseBigrams = [];
  if (chineseChars.length === 1) {
    chineseBigrams.push(chineseChars[0]);
  }
  for (let i = 0; i < chineseChars.length - 1; i += 1) {
    chineseBigrams.push(`${chineseChars[i]}${chineseChars[i + 1]}`);
  }

  return [...englishTerms, ...chineseBigrams];
}

function buildTermFrequency(terms) {
  const freq = {};
  for (const term of terms) {
    if (!term) continue;
    freq[term] = (freq[term] || 0) + 1;
  }
  return freq;
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return null;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    const av = Number(a[i]);
    const bv = Number(b[i]);
    if (!Number.isFinite(av) || !Number.isFinite(bv)) {
      return null;
    }
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }

  if (normA <= 0 || normB <= 0) {
    return null;
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function toSafeSnippet(text, maxLength = 280) {
  const value = normalizeText(text);
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength)}...`;
}

function postJson(urlString, payload, headers = {}, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const client = url.protocol === 'https:' ? https : http;
    const body = JSON.stringify(payload);

    const request = client.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          ...headers
        }
      },
      (response) => {
        const chunks = [];

        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed = null;

          try {
            parsed = raw ? JSON.parse(raw) : {};
          } catch (error) {
            reject(new Error(`AI 服务返回了无法解析的响应: ${raw.slice(0, 200)}`));
            return;
          }

          if (response.statusCode >= 200 && response.statusCode < 300) {
            resolve(parsed);
            return;
          }

          const message = parsed?.error?.message || parsed?.message || raw || `HTTP ${response.statusCode}`;
          reject(new Error(`AI 服务请求失败: ${message}`));
        });
      }
    );

    request.setTimeout(timeoutMs, () => {
      request.destroy(new Error(`AI 服务请求超时 (${timeoutMs}ms)`));
    });

    request.on('error', reject);
    request.write(body);
    request.end();
  });
}

async function createEmbeddings(texts) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  if (!config.ai.apiKey || !config.ai.useEmbeddings || !config.ai.enabled) {
    return [];
  }

  const endpoint = `${config.ai.baseUrl}/embeddings`;
  const result = await postJson(
    endpoint,
    {
      model: config.ai.embeddingModel,
      input: texts
    },
    {
      Authorization: `Bearer ${config.ai.apiKey}`
    },
    config.ai.requestTimeoutMs
  );

  const data = result?.data;
  if (!Array.isArray(data)) {
    throw new Error('Embeddings 响应格式不正确');
  }

  return data.map((item) => item?.embedding || []);
}

async function createChatCompletion(messages) {
  if (!config.ai.apiKey || !config.ai.enabled) {
    throw new Error('AI 服务未配置 OPENAI_API_KEY');
  }

  const endpoint = `${config.ai.baseUrl}/chat/completions`;
  const result = await postJson(
    endpoint,
    {
      model: config.ai.chatModel,
      temperature: 0.2,
      max_tokens: config.ai.maxAnswerTokens,
      messages
    },
    {
      Authorization: `Bearer ${config.ai.apiKey}`
    },
    config.ai.requestTimeoutMs
  );

  const answer = result?.choices?.[0]?.message?.content;
  if (!answer) {
    throw new Error('聊天模型未返回可用内容');
  }

  return {
    answer: String(answer).trim(),
    usage: result?.usage || null,
    raw: result
  };
}

function computeLexicalScores(chunks, idf, queryTerms) {
  const queryFreq = buildTermFrequency(queryTerms);
  const scores = new Map();
  let maxScore = 0;

  for (const chunk of chunks) {
    let score = 0;
    const chunkTf = chunk.termFreq || {};

    for (const [term, qCount] of Object.entries(queryFreq)) {
      const tf = chunkTf[term] || 0;
      if (!tf) continue;

      const tfWeight = 1 + Math.log(tf);
      const qWeight = 1 + Math.log(qCount);
      const idfWeight = idf[term] || 1;
      score += tfWeight * qWeight * idfWeight;
    }

    if (score > 0) {
      scores.set(chunk.id, score);
      if (score > maxScore) {
        maxScore = score;
      }
    }
  }

  return { scores, maxScore };
}

function readIndexFromDisk() {
  const indexPath = getIndexPath();
  if (!fs.existsSync(indexPath)) {
    return createEmptyIndex();
  }

  try {
    const raw = fs.readFileSync(indexPath, 'utf8');
    const parsed = raw ? JSON.parse(raw) : createEmptyIndex();

    if (!parsed || typeof parsed !== 'object') {
      return createEmptyIndex();
    }

    return {
      ...createEmptyIndex(),
      ...parsed,
      stats: {
        ...createEmptyIndex().stats,
        ...(parsed.stats || {})
      }
    };
  } catch (error) {
    logger.warn(`读取 RAG 索引失败，将使用空索引: ${error.message}`);
    return createEmptyIndex();
  }
}

function saveIndexToDisk(index) {
  ensureIndexDir();
  const indexPath = getIndexPath();
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), 'utf8');

  const stat = fs.statSync(indexPath);
  indexCache = index;
  indexCacheMtimeMs = stat.mtimeMs;
}

function loadIndex() {
  const indexPath = getIndexPath();

  if (!fs.existsSync(indexPath)) {
    indexCache = createEmptyIndex();
    indexCacheMtimeMs = 0;
    return indexCache;
  }

  const stat = fs.statSync(indexPath);
  if (indexCache && indexCacheMtimeMs === stat.mtimeMs) {
    return indexCache;
  }

  indexCache = readIndexFromDisk();
  indexCacheMtimeMs = stat.mtimeMs;
  return indexCache;
}

async function fetchKnowledgeDocuments() {
  const rows = await db.query(
    'SELECT id, title, content, source, create_time FROM `knowledge_document` ORDER BY id ASC'
  );

  if (rows.length > 0) {
    return rows;
  }

  const [experiments, stepRows, questionRows] = await Promise.all([
    db.query('SELECT id, title, description, create_time FROM `experiment` ORDER BY id ASC'),
    db.query(
      'SELECT experiment_id, title, content FROM `experiment_step` ORDER BY experiment_id ASC, sort_order ASC, id ASC'
    ),
    db.query('SELECT experiment_id, question_text, answer FROM `question` ORDER BY experiment_id ASC, id ASC')
  ]);

  const stepMap = new Map();
  for (const item of stepRows) {
    if (!stepMap.has(item.experiment_id)) {
      stepMap.set(item.experiment_id, []);
    }
    stepMap.get(item.experiment_id).push(item);
  }

  const questionMap = new Map();
  for (const item of questionRows) {
    if (!questionMap.has(item.experiment_id)) {
      questionMap.set(item.experiment_id, []);
    }
    questionMap.get(item.experiment_id).push(item);
  }

  const fallbackDocs = [];
  for (const exp of experiments) {
    const steps = stepMap.get(exp.id) || [];
    const questions = questionMap.get(exp.id) || [];
    const lines = [];

    if (exp.description) {
      lines.push(`实验说明: ${exp.description}`);
    }

    if (steps.length > 0) {
      lines.push('实验步骤:');
      steps.forEach((step, index) => {
        lines.push(`${index + 1}. ${step.title || `步骤${index + 1}`}: ${step.content || ''}`);
      });
    }

    if (questions.length > 0) {
      lines.push('实验题目:');
      questions.forEach((question, index) => {
        lines.push(`Q${index + 1}: ${question.question_text || ''}`);
        if (question.answer) {
          lines.push(`参考答案: ${question.answer}`);
        }
      });
    }

    const content = normalizeText(lines.join('\n'));
    if (!content) {
      continue;
    }

    fallbackDocs.push({
      id: `exp_${exp.id}`,
      title: exp.title || `实验 ${exp.id}`,
      content,
      source: 'experiment_fallback',
      create_time: exp.create_time || null
    });
  }

  return fallbackDocs;
}

async function rebuildIndex(options = {}) {
  if (rebuildingPromise) {
    return rebuildingPromise;
  }

  rebuildingPromise = (async () => {
    const documents = await fetchKnowledgeDocuments();
    const chunks = [];

    const chunkSize = Math.max(120, config.ai.chunkSize);
    const chunkOverlap = Math.max(0, Math.min(config.ai.chunkOverlap, Math.floor(chunkSize / 2)));

    for (const doc of documents) {
      const title = normalizeText(doc.title || '');
      const source = normalizeText(doc.source || '');
      const content = normalizeText(doc.content || '');

      const fullText = normalizeText([title, content].filter(Boolean).join('\n\n'));
      if (!fullText) {
        continue;
      }

      const textChunks = splitIntoChunks(fullText, chunkSize, chunkOverlap);
      for (let i = 0; i < textChunks.length; i += 1) {
        const text = textChunks[i];
        const terms = tokenize(text);
        chunks.push({
          id: `${doc.id}_${i + 1}`,
          docId: doc.id,
          title: title || `文档 ${doc.id}`,
          source,
          text,
          terms,
          termFreq: buildTermFrequency(terms),
          vector: null
        });
      }
    }

    const df = {};
    for (const chunk of chunks) {
      const uniqueTerms = new Set(chunk.terms);
      for (const term of uniqueTerms) {
        df[term] = (df[term] || 0) + 1;
      }
    }

    const idf = {};
    const chunkCount = Math.max(chunks.length, 1);
    for (const [term, freq] of Object.entries(df)) {
      idf[term] = Math.log((chunkCount + 1) / (freq + 1)) + 1;
    }

    let hasEmbeddings = false;
    if (chunks.length > 0 && config.ai.enabled && config.ai.apiKey && config.ai.useEmbeddings) {
      try {
        const batchSize = 32;
        for (let i = 0; i < chunks.length; i += batchSize) {
          const batch = chunks.slice(i, i + batchSize);
          const vectors = await createEmbeddings(batch.map((item) => item.text));
          for (let j = 0; j < batch.length; j += 1) {
            if (Array.isArray(vectors[j]) && vectors[j].length > 0) {
              batch[j].vector = vectors[j];
              hasEmbeddings = true;
            }
          }
        }
      } catch (error) {
        logger.warn(`构建向量索引失败，将仅使用关键词检索: ${error.message}`);
      }
    }

    const index = {
      version: INDEX_VERSION,
      builtAt: new Date().toISOString(),
      builtBy: options?.requestedBy || null,
      settings: {
        chunkSize,
        chunkOverlap,
        topK: config.ai.topK,
        embeddingModel: config.ai.embeddingModel,
        useEmbeddings: config.ai.useEmbeddings
      },
      stats: {
        documentCount: documents.length,
        chunkCount: chunks.length,
        hasEmbeddings,
        termsCount: Object.keys(idf).length
      },
      idf,
      documents: documents.map((item) => ({
        id: item.id,
        title: item.title || `文档 ${item.id}`,
        source: item.source || '',
        create_time: item.create_time
      })),
      chunks
    };

    saveIndexToDisk(index);
    return {
      builtAt: index.builtAt,
      documentCount: index.stats.documentCount,
      chunkCount: index.stats.chunkCount,
      hasEmbeddings: index.stats.hasEmbeddings,
      termsCount: index.stats.termsCount
    };
  })();

  try {
    return await rebuildingPromise;
  } finally {
    rebuildingPromise = null;
  }
}

async function ensureUsableIndex() {
  let index = loadIndex();
  if (Array.isArray(index.chunks) && index.chunks.length > 0) {
    return index;
  }

  await rebuildIndex({ requestedBy: 'auto' });
  index = loadIndex();
  return index;
}

function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];

  const normalized = [];
  for (const item of history.slice(-6)) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'assistant' ? 'assistant' : item.role === 'user' ? 'user' : null;
    const content = normalizeText(item.content || '');
    if (!role || !content) continue;
    normalized.push({ role, content });
  }
  return normalized;
}

async function retrieveRelevantChunks(question, options = {}) {
  const index = await ensureUsableIndex();
  const chunks = index.chunks || [];
  if (chunks.length === 0) {
    return [];
  }

  const topK = Number.isFinite(Number(options.topK))
    ? Math.max(1, Math.min(10, Number(options.topK)))
    : Math.max(1, Math.min(10, config.ai.topK));

  const queryTerms = tokenize(question);
  const { scores: lexicalScores, maxScore: maxLexicalScore } = computeLexicalScores(chunks, index.idf || {}, queryTerms);

  let queryVector = null;
  if (index.stats?.hasEmbeddings && config.ai.enabled && config.ai.apiKey && config.ai.useEmbeddings) {
    try {
      const vectors = await createEmbeddings([question]);
      if (Array.isArray(vectors[0]) && vectors[0].length > 0) {
        queryVector = vectors[0];
      }
    } catch (error) {
      logger.warn(`问题向量化失败，将仅使用关键词检索: ${error.message}`);
    }
  }

  const ranked = [];

  for (const chunk of chunks) {
    const rawLexical = lexicalScores.get(chunk.id) || 0;
    const lexical = maxLexicalScore > 0 ? rawLexical / maxLexicalScore : 0;

    let vector = null;
    if (queryVector && Array.isArray(chunk.vector) && chunk.vector.length > 0) {
      const similarity = cosineSimilarity(queryVector, chunk.vector);
      if (similarity !== null) {
        vector = (similarity + 1) / 2;
      }
    }

    const finalScore = vector === null ? lexical : vector * 0.75 + lexical * 0.25;
    if (finalScore <= 0) {
      continue;
    }

    ranked.push({
      chunk,
      score: finalScore,
      vectorScore: vector,
      lexicalScore: lexical
    });
  }

  ranked.sort((a, b) => b.score - a.score);

  return ranked.slice(0, topK).map((item) => ({
    id: item.chunk.id,
    docId: item.chunk.docId,
    title: item.chunk.title,
    source: item.chunk.source,
    text: item.chunk.text,
    snippet: toSafeSnippet(item.chunk.text),
    score: Number(item.score.toFixed(4)),
    vectorScore: item.vectorScore === null ? null : Number(item.vectorScore.toFixed(4)),
    lexicalScore: Number(item.lexicalScore.toFixed(4))
  }));
}

function buildPrompt({ question, sources, experimentContext, history }) {
  const contextText = sources.length
    ? sources
        .map((item, index) => {
          const sourceLine = item.source ? `来源: ${item.source}` : '来源: 平台知识库';
          return `[知识片段 ${index + 1}]\n标题: ${item.title}\n${sourceLine}\n内容:\n${item.text}`;
        })
        .join('\n\n')
    : '暂无检索到可用知识片段。';

  const experimentText = experimentContext
    ? `实验上下文:\n- 实验ID: ${experimentContext.id}\n- 实验标题: ${experimentContext.title || '未命名实验'}\n- 实验描述: ${experimentContext.description || '无'}\n- 实验步骤摘要: ${experimentContext.stepsSummary || '无'}\n- 实验题目摘要: ${experimentContext.questionsSummary || '无'}`
    : '实验上下文: 无';

  const messages = [
    {
      role: 'system',
      content:
        '你是 SecLab 平台的网络安全实验助教。你必须优先依据检索上下文回答。请遵循: 1) 先给思路再给步骤; 2) 不直接给完整 flag 或一键利用脚本; 3) 如果上下文不足要明确说明并给出下一步建议; 4) 回答保持结构清晰，适合教学场景。'
    }
  ];

  for (const item of history) {
    messages.push(item);
  }

  messages.push({
    role: 'user',
    content: `${experimentText}\n\n检索到的知识:\n${contextText}\n\n用户问题: ${question}`
  });

  return messages;
}

function buildFallbackAnswer(question, sources, experimentContext, reason = '') {
  const lines = [];
  lines.push('我已根据当前知识库检索到相关内容，先给你一个可执行的实验思路：');

  if (experimentContext?.title) {
    lines.push(`1. 先确认实验目标与边界: ${experimentContext.title}`);
  } else {
    lines.push('1. 先明确实验目标、输入点和预期验证结果。');
  }

  if (sources.length > 0) {
    lines.push('2. 参考下列知识片段逐步验证，不要跳步骤。');
    lines.push('3. 每做完一步都记录现象（返回值、报错、日志、截图）。');
  } else {
    lines.push('2. 当前未检索到匹配片段，建议先补充更具体的问题（漏洞类型、报错信息、当前步骤）。');
  }

  lines.push('4. 如果某一步卡住，把“你已经做过的操作 + 结果”发给我，我会继续给下一步提示。');

  if (reason) {
    lines.push(`\n说明: 当前已降级为检索增强回复模式（${reason}）。`);
  }

  lines.push(`\n你的问题: ${question}`);
  return lines.join('\n');
}

async function answerQuestion(payload) {
  const question = normalizeText(payload?.question || '');
  if (!question) {
    throw new Error('问题不能为空');
  }

  const history = normalizeHistory(payload?.history);
  const sources = await retrieveRelevantChunks(question, { topK: payload?.topK });

  if (!config.ai.enabled || !config.ai.apiKey) {
    return {
      answer: buildFallbackAnswer(question, sources, payload?.experimentContext, '未配置 OPENAI_API_KEY'),
      mode: 'retrieval_fallback',
      model: null,
      usage: null,
      sources
    };
  }

  try {
    const messages = buildPrompt({
      question,
      sources,
      experimentContext: payload?.experimentContext || null,
      history
    });

    const completion = await createChatCompletion(messages);
    return {
      answer: completion.answer,
      mode: 'llm_rag',
      model: config.ai.chatModel,
      usage: completion.usage,
      sources
    };
  } catch (error) {
    logger.warn(`LLM 回答失败，已降级为检索回复: ${error.message}`);
    return {
      answer: buildFallbackAnswer(question, sources, payload?.experimentContext, error.message),
      mode: 'retrieval_fallback',
      model: null,
      usage: null,
      sources
    };
  }
}

async function getStatus() {
  const indexPath = getIndexPath();
  const index = loadIndex();

  const rows = await db.query(
    'SELECT COUNT(*) AS count, MAX(create_time) AS latest_create_time FROM `knowledge_document`'
  );

  const knowledgeCount = Number(rows?.[0]?.count || 0);
  const latestCreateTime = rows?.[0]?.latest_create_time || null;

  const latestTs = latestCreateTime ? new Date(latestCreateTime).getTime() : null;
  const builtTs = index?.builtAt ? new Date(index.builtAt).getTime() : null;
  const stale = latestTs !== null && (builtTs === null || latestTs > builtTs);

  return {
    aiEnabled: config.ai.enabled,
    llmConfigured: Boolean(config.ai.apiKey),
    chatModel: config.ai.chatModel,
    embeddingModel: config.ai.embeddingModel,
    useEmbeddings: config.ai.useEmbeddings,
    rebuilding: Boolean(rebuildingPromise),
    index: {
      exists: fs.existsSync(indexPath),
      path: path.relative(path.resolve(__dirname, '..'), indexPath).replace(/\\/g, '/'),
      builtAt: index?.builtAt || null,
      stale,
      documentCount: Number(index?.stats?.documentCount || 0),
      chunkCount: Number(index?.stats?.chunkCount || 0),
      hasEmbeddings: Boolean(index?.stats?.hasEmbeddings)
    },
    knowledgeDocuments: {
      total: knowledgeCount,
      latestCreateTime
    }
  };
}

module.exports = {
  rebuildIndex,
  getStatus,
  answerQuestion,
  retrieveRelevantChunks
};
