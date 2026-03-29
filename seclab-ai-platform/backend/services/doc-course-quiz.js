const fs = require('fs');

const OPTION_LINE_RE = /^([A-D])[.、)\s]+(.+)$/i;
const QUESTION_PREFIX_RE = /^问题\s*[\d一二三四五六七八九十]+\s*[：:]\s*/;
const OPEN_QUESTION_PREFIXES = ['本题为开放题', '基本概念', '问题'];
const CHINESE_KEYWORDS = [
  'sql',
  '注入',
  'xss',
  'csrf',
  '文件上传',
  '中间件',
  '组件',
  '框架',
  '业务逻辑',
  '内网',
  '渗透',
  '代码审计',
  'ctf',
  '红队',
  '漏洞挖掘',
  '方法论'
];

const LEGACY_COURSE_ALIAS = {
  'xss与csrf': 'XSS漏洞深度解析',
  xsscsrf: 'XSS漏洞深度解析',
  'ids和ips': '文件上传漏洞突破',
  idsips: '文件上传漏洞突破',
  apt攻击: '中间件漏洞利用',
  防火墙: '组件漏洞挖掘',
  古典密码: '框架漏洞利用',
  公钥密码简介: '业务逻辑漏洞实战',
  rsa公钥加密方案: '内网渗透技术',
  数字签名: '代码审计进阶',
  操作系统安全概述: 'CTF综合实战',
  可信计算: '红队武器库',
  网络安全概述: '漏洞挖掘方法论'
};

function safeText(value, fallback = '') {
  if (value === undefined || value === null) {
    return fallback;
  }
  const text = String(value).trim();
  return text === '' ? fallback : text;
}

function normalizeTitleKey(value) {
  return safeText(value, '')
    .toLowerCase()
    .replace(/^\d+\s*[.、\-:：]?\s*/, '')
    .replace(/[（(].*?[)）]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function normalizeCompareText(value) {
  return safeText(value, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function containsOpenQuestionPrefix(text) {
  return OPEN_QUESTION_PREFIXES.some((prefix) => text.startsWith(prefix));
}

function extractQuestionText(lines) {
  for (const line of lines) {
    if (!line || OPTION_LINE_RE.test(line) || containsOpenQuestionPrefix(line)) {
      continue;
    }
    return line.replace(QUESTION_PREFIX_RE, '').trim() || line.trim();
  }
  if (lines.length === 0) {
    return '';
  }
  return lines[0].replace(QUESTION_PREFIX_RE, '').trim();
}

function detectCorrectOption(answerText, options) {
  const answer = safeText(answerText, '');
  if (!answer) {
    return null;
  }

  const direct = answer.toUpperCase();
  if (['A', 'B', 'C', 'D'].includes(direct)) {
    return direct;
  }

  const letterMatches = new Set();
  const letterRegex = /(^|[^A-Z])([A-D])(?=[.、)）,\s，]|$)/gi;
  let letterMatch = letterRegex.exec(direct);
  while (letterMatch) {
    letterMatches.add(letterMatch[2]);
    letterMatch = letterRegex.exec(direct);
  }

  if (letterMatches.size === 1) {
    return [...letterMatches][0];
  }
  if (letterMatches.size > 1) {
    return null;
  }

  const normalizedAnswer = normalizeCompareText(answer);
  const textMatches = [];
  for (const key of ['A', 'B', 'C', 'D']) {
    const optionText = safeText(options[key], '');
    const normalizedOption = normalizeCompareText(optionText);
    if (!normalizedOption) {
      continue;
    }
    if (normalizedAnswer.includes(normalizedOption)) {
      textMatches.push(key);
    }
  }

  if (textMatches.length === 1) {
    return textMatches[0];
  }

  return null;
}

function parseChoiceQuestion(rawQuestionText, rawAnswer, fallbackTitle) {
  const lines = String(rawQuestionText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const options = {};
  for (const line of lines) {
    const match = line.match(OPTION_LINE_RE);
    if (!match) {
      continue;
    }
    options[match[1].toUpperCase()] = match[2].trim();
  }

  if (Object.keys(options).length !== 4) {
    return null;
  }

  const correctOption = detectCorrectOption(rawAnswer, options);
  if (!correctOption) {
    return null;
  }

  const questionText = extractQuestionText(lines);
  if (!questionText) {
    return null;
  }

  const titleSource = safeText(fallbackTitle, questionText);
  const title = titleSource.length > 200 ? titleSource.slice(0, 200) : titleSource;

  return {
    title,
    questionText,
    optionA: safeText(options.A, ''),
    optionB: safeText(options.B, ''),
    optionC: safeText(options.C, ''),
    optionD: safeText(options.D, ''),
    correctOption,
    analysis: safeText(rawAnswer, '')
  };
}

function tokenizeTitle(title) {
  const raw = safeText(title, '').toLowerCase();
  const tokens = new Set();
  const englishTokens = raw.match(/[a-z0-9]+/g) || [];
  for (const token of englishTokens) {
    tokens.add(token);
  }
  for (const keyword of CHINESE_KEYWORDS) {
    if (raw.includes(keyword)) {
      tokens.add(keyword);
    }
  }
  return [...tokens];
}

function scoreTitleSimilarity(courseTitle, docTitle, courseKey, docKey) {
  if (!courseKey || !docKey) {
    return 0;
  }
  if (courseKey === docKey) {
    return 1000;
  }
  if (docKey.includes(courseKey) || courseKey.includes(docKey)) {
    return 800 - Math.abs(docKey.length - courseKey.length);
  }

  const courseTokens = tokenizeTitle(courseTitle);
  const docTokens = tokenizeTitle(docTitle);
  if (courseTokens.length === 0 || docTokens.length === 0) {
    return 0;
  }

  let overlap = 0;
  for (const token of courseTokens) {
    if (docTokens.includes(token)) {
      overlap += token.length >= 3 ? 3 : 1;
    }
  }

  if (overlap === 0) {
    return 0;
  }

  return overlap * 20;
}

function dedupeQuestions(questions) {
  const seen = new Set();
  const result = [];
  for (const item of questions) {
    const signature = [
      normalizeCompareText(item.questionText),
      normalizeCompareText(item.optionA),
      normalizeCompareText(item.optionB),
      normalizeCompareText(item.optionC),
      normalizeCompareText(item.optionD),
      item.correctOption
    ].join('|');
    if (!signature || seen.has(signature)) {
      continue;
    }
    seen.add(signature);
    result.push(item);
  }
  return result;
}

function buildCourseQuizContext(jsonPath) {
  if (!jsonPath || !fs.existsSync(jsonPath)) {
    return {
      byCourseTitle: new Map(),
      keys: []
    };
  }

  let payload = {};
  try {
    payload = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  } catch (error) {
    return {
      byCourseTitle: new Map(),
      keys: []
    };
  }
  const experiments = Array.isArray(payload.experiments) ? payload.experiments : [];
  const byCourseTitle = new Map();

  for (const experiment of experiments) {
    const courseTitle = safeText(experiment.course_title, '');
    if (!courseTitle) {
      continue;
    }
    if (!byCourseTitle.has(courseTitle)) {
      byCourseTitle.set(courseTitle, []);
    }

    const questions = Array.isArray(experiment.questions) ? experiment.questions : [];
    for (const question of questions) {
      const parsed = parseChoiceQuestion(
        question.question_text,
        question.answer,
        experiment.title ? `${experiment.title} 练习题` : `${courseTitle} 练习题`
      );
      if (parsed) {
        byCourseTitle.get(courseTitle).push(parsed);
      }
    }
  }

  for (const [courseTitle, questions] of byCourseTitle.entries()) {
    byCourseTitle.set(courseTitle, dedupeQuestions(questions));
  }

  const keys = [...byCourseTitle.keys()];
  return { byCourseTitle, keys };
}

function resolveCourseQuizQuestions(courseTitle, context, maxQuestions = 15) {
  const byCourseTitle = context?.byCourseTitle;
  const keys = context?.keys || [];
  if (!(byCourseTitle instanceof Map) || keys.length === 0) {
    return [];
  }

  const courseKey = normalizeTitleKey(courseTitle);
  if (!courseKey) {
    return [];
  }

  const aliasTarget = LEGACY_COURSE_ALIAS[courseKey];
  if (aliasTarget && byCourseTitle.has(aliasTarget)) {
    const questions = byCourseTitle.get(aliasTarget) || [];
    if (maxQuestions > 0) {
      return questions.slice(0, maxQuestions);
    }
    return questions;
  }

  let bestTitle = null;
  let bestScore = 0;

  for (const docTitle of keys) {
    const docKey = normalizeTitleKey(docTitle);
    const score = scoreTitleSimilarity(courseTitle, docTitle, courseKey, docKey);
    if (score > bestScore) {
      bestScore = score;
      bestTitle = docTitle;
    }
  }

  if (!bestTitle || bestScore <= 0) {
    return [];
  }

  const questions = byCourseTitle.get(bestTitle) || [];
  if (maxQuestions > 0) {
    return questions.slice(0, maxQuestions);
  }
  return questions;
}

module.exports = {
  buildCourseQuizContext,
  resolveCourseQuizQuestions
};
