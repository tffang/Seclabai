<template>
  <Layout>
    <div class="ai-helper-page">
      <section class="hero-panel">
        <div class="hero-copy">
          <span class="hero-pill">RAG 智能助教</span>
          <h1>SecLab AI 问答中心</h1>
          <p>基于知识库检索增强与大模型推理，实时辅助你的实验排查、思路验证和步骤推进。</p>
          <div class="connect-row">
            <span class="status-dot" :class="connectionState" />
            <span>{{ connectionText }}</span>
          </div>
        </div>
        <div class="hero-actions">
          <el-button :loading="statusLoading" class="action-btn ghost-btn" @click="loadStatus">刷新状态</el-button>
          <el-button
            v-if="canReindex"
            type="primary"
            :loading="reindexing"
            class="action-btn solid-btn"
            @click="handleReindex"
          >
            重建知识索引
          </el-button>
        </div>
      </section>

      <section class="status-grid">
        <article class="status-card">
          <div class="card-label">AI 服务</div>
          <div class="card-value">{{ status?.llmConfigured ? '已接入' : '未接入' }}</div>
          <div class="card-desc">{{ status?.chatModel || '未配置模型' }}</div>
        </article>
        <article class="status-card">
          <div class="card-label">知识文档</div>
          <div class="card-value">{{ status?.knowledgeDocuments?.total || 0 }}</div>
          <div class="card-desc">已导入资料总数</div>
        </article>
        <article class="status-card">
          <div class="card-label">索引分片</div>
          <div class="card-value">{{ status?.index?.chunkCount || 0 }}</div>
          <div class="card-desc">
            {{ status?.index?.stale ? '索引待更新' : '索引状态正常' }}
          </div>
        </article>
      </section>

      <section v-if="experimentId" class="context-panel">
        <el-alert title="已绑定实验上下文" type="info" :closable="false" show-icon>
          <template #default>
            本次提问将自动携带实验 ID：{{ experimentId }}，回答会更贴近当前实验流程。
          </template>
        </el-alert>
      </section>

      <section class="workspace-grid">
        <aside class="guide-panel">
          <h3>快捷提问</h3>
          <div class="quick-list">
            <button
              v-for="(question, index) in quickQuestions"
              :key="index"
              type="button"
              class="quick-item"
              @click="sendMessage(question)"
            >
              {{ question }}
            </button>
          </div>

          <h3>使用建议</h3>
          <ul class="tips-list">
            <li>先描述你做到了哪一步，再贴错误信息。</li>
            <li>一次只问一个问题，答案会更稳定。</li>
            <li>卡住时附上输入参数和返回现象。</li>
          </ul>
        </aside>

        <div class="chat-panel">
          <div ref="chatContainer" class="chat-list" v-loading="historyLoading">
            <template v-if="messages.length > 0">
              <div
                v-for="(message, index) in messages"
                :key="message.localId || index"
                class="chat-item"
                :class="message.role === 'user' ? 'from-user' : 'from-ai'"
              >
                <div class="avatar">{{ message.role === 'user' ? '我' : 'AI' }}</div>
                <div class="bubble">
                  <div class="content">{{ message.text }}</div>
                  <div v-if="message.sources?.length" class="sources">
                    <div class="sources-title">参考来源</div>
                    <div v-for="source in message.sources" :key="source.id || source.title" class="source-item">
                      <strong>{{ source.title || '未命名片段' }}</strong>
                      <span v-if="source.source">（{{ source.source }}）</span>
                      <p>{{ source.snippet }}</p>
                    </div>
                  </div>
                  <div class="meta">
                    <span>{{ message.timeText }}</span>
                    <span v-if="message.mode">· {{ message.mode }}</span>
                    <span v-if="message.model">· {{ message.model }}</span>
                  </div>
                </div>
              </div>
              <div v-if="sending" class="typing-row">
                <span />
                <span />
                <span />
              </div>
            </template>
            <div v-else class="empty-hint">还没有历史对话，先从左侧快捷提问开始吧。</div>
          </div>

          <div class="input-row">
            <el-input
              v-model="inputMessage"
              type="textarea"
              :rows="3"
              resize="none"
              placeholder="输入你的问题，例如：下一步应该如何定位漏洞点？"
              @keydown.enter.exact.prevent="sendMessage()"
            />
            <el-button type="primary" class="send-btn" :loading="sending" @click="sendMessage()">发送</el-button>
          </div>
        </div>
      </section>
    </div>
  </Layout>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import Layout from './Layout.vue'
import { aiApi } from '../../api/ai'

const route = useRoute()

const inputMessage = ref('')
const sending = ref(false)
const historyLoading = ref(false)
const statusLoading = ref(false)
const reindexing = ref(false)
const messages = ref([])
const status = ref(null)
const chatContainer = ref(null)
const connectionState = ref('checking')

const quickQuestions = [
  '这个实验最可能的入口点在哪里？',
  '我卡在参数构造阶段，下一步怎么排查？',
  '请给我一个不直接泄露答案的解题思路。',
  '如何验证漏洞利用是否成功？',
  '这个报错通常意味着什么问题？'
]

const connectionText = computed(() => {
  if (connectionState.value === 'online') return '连接正常，可以直接提问'
  if (connectionState.value === 'offline') return '连接异常，请检查后端和模型配置'
  return '正在检测连接状态'
})

const experimentId = computed(() => {
  const fromQuery = Number.parseInt(route.query.experiment_id || route.query.experimentId, 10)
  return Number.isFinite(fromQuery) && fromQuery > 0 ? fromQuery : null
})

const currentRole = computed(() => {
  try {
    const userInfo = JSON.parse(sessionStorage.getItem('userInfo') || '{}')
    return userInfo?.role || ''
  } catch {
    return ''
  }
})

const canReindex = computed(() => {
  if (status.value?.canReindex) return true
  return currentRole.value === 'teacher' || currentRole.value === 'admin'
})

function formatTime(value = null) {
  const date = value ? new Date(value) : new Date()
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function parseErrorMessage(error, fallback) {
  if (error?.code === 'ECONNABORTED') return 'AI 响应超时，请稍后重试'
  if (error?.response?.data?.message) return error.response.data.message
  if (error?.request) return '无法连接后端服务，请确认后端服务已启动'
  return fallback
}

function pushMessage(payload) {
  messages.value.push({
    localId: `${Date.now()}_${Math.random().toString(16).slice(2)}`,
    role: payload.role,
    text: payload.text,
    timeText: payload.timeText || formatTime(),
    mode: payload.mode || '',
    model: payload.model || '',
    sources: Array.isArray(payload.sources) ? payload.sources : []
  })
}

function scrollToBottom() {
  nextTick(() => {
    if (chatContainer.value) {
      chatContainer.value.scrollTop = chatContainer.value.scrollHeight
    }
  })
}

function hydrateHistory(rows) {
  const ordered = [...rows].reverse()
  const hydrated = []
  for (const row of ordered) {
    const timeText = formatTime(row.create_time)
    if (row.question) {
      hydrated.push({
        localId: `q_${row.id}`,
        role: 'user',
        text: row.question,
        timeText
      })
    }
    if (row.answer) {
      hydrated.push({
        localId: `a_${row.id}`,
        role: 'assistant',
        text: row.answer,
        timeText
      })
    }
  }
  messages.value = hydrated
}

async function loadStatus() {
  statusLoading.value = true
  connectionState.value = 'checking'
  try {
    const payload = await aiApi.getStatus()
    status.value = payload?.data || null
    connectionState.value = 'online'
  } catch (error) {
    connectionState.value = 'offline'
    status.value = null
    ElMessage.error(parseErrorMessage(error, '获取 AI 状态失败'))
  } finally {
    statusLoading.value = false
  }
}

async function loadHistory() {
  historyLoading.value = true
  try {
    const payload = await aiApi.getHistory(40)
    hydrateHistory(payload?.data || [])
    scrollToBottom()
  } catch {
    messages.value = []
  } finally {
    historyLoading.value = false
  }
}

async function handleReindex() {
  reindexing.value = true
  try {
    const payload = await aiApi.rebuildIndex()
    ElMessage.success(payload?.message || '索引重建完成')
    await loadStatus()
  } catch (error) {
    ElMessage.error(parseErrorMessage(error, '索引重建失败'))
  } finally {
    reindexing.value = false
  }
}

async function sendMessage(questionOverride = '') {
  const question = String(questionOverride || inputMessage.value).trim()
  if (!question || sending.value) return

  pushMessage({ role: 'user', text: question })
  inputMessage.value = ''
  scrollToBottom()

  sending.value = true
  try {
    const payload = await aiApi.chat({
      question,
      experiment_id: experimentId.value || undefined
    })
    const data = payload?.data || {}
    pushMessage({
      role: 'assistant',
      text: data.answer || '未获得有效回复。',
      mode: data.mode || '',
      model: data.model || '',
      sources: data.sources || []
    })
    connectionState.value = 'online'
    scrollToBottom()
  } catch (error) {
    connectionState.value = 'offline'
    ElMessage.error(parseErrorMessage(error, 'AI 对话失败'))
    pushMessage({
      role: 'assistant',
      text: '本次对话失败，请稍后重试。若持续失败，请先检查后端服务与模型配置。'
    })
    scrollToBottom()
  } finally {
    sending.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadStatus(), loadHistory()])
})
</script>

<style scoped>
.ai-helper-page {
  display: grid;
  gap: 14px;
}

.hero-panel {
  border-radius: 20px;
  padding: 22px;
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  background:
    radial-gradient(circle at 16% -20%, rgba(96, 165, 250, 0.38), rgba(30, 64, 175, 0.02) 50%),
    linear-gradient(180deg, rgba(6, 18, 48, 0.96), rgba(10, 25, 59, 0.95));
  border: 1px solid rgba(96, 165, 250, 0.36);
  box-shadow: 0 20px 46px rgba(7, 16, 36, 0.45);
}

.hero-copy h1 {
  margin: 8px 0 10px;
  font-size: clamp(24px, 2.8vw, 32px);
  color: #eff6ff;
}

.hero-copy p {
  margin: 0;
  color: #bfdbfe;
  max-width: 680px;
}

.hero-pill {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 4px 12px;
  font-size: 12px;
  color: #dbeafe;
  border: 1px solid rgba(125, 211, 252, 0.45);
  background: rgba(30, 64, 175, 0.32);
}

.connect-row {
  margin-top: 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  color: #dbeafe;
  font-size: 14px;
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.status-dot.online {
  background: #22c55e;
}

.status-dot.offline {
  background: #ef4444;
}

.status-dot.checking {
  background: #f59e0b;
}

.hero-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.action-btn {
  border-radius: 12px;
  min-width: 110px;
}

.ghost-btn {
  background: rgba(17, 35, 74, 0.75);
  border: 1px solid rgba(96, 165, 250, 0.42);
  color: #dbeafe;
}

.ghost-btn:hover {
  border-color: rgba(125, 211, 252, 0.6);
  color: #e0f2fe;
}

.solid-btn {
  border: none;
  background: linear-gradient(145deg, #2563eb, #1d4ed8);
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.status-card {
  border-radius: 16px;
  padding: 14px;
  border: 1px solid rgba(96, 165, 250, 0.28);
  background: linear-gradient(180deg, rgba(7, 21, 55, 0.95), rgba(8, 24, 61, 0.92));
}

.card-label {
  font-size: 12px;
  color: #93c5fd;
}

.card-value {
  margin-top: 8px;
  font-size: 28px;
  line-height: 1;
  font-weight: 700;
  color: #eff6ff;
}

.card-desc {
  margin-top: 8px;
  font-size: 12px;
  color: #cbd5e1;
}

.context-panel :deep(.el-alert) {
  border-radius: 14px;
  border: 1px solid rgba(125, 211, 252, 0.32);
  background: rgba(10, 28, 67, 0.9);
  color: #dbeafe;
}

.workspace-grid {
  display: grid;
  grid-template-columns: minmax(220px, 300px) minmax(0, 1fr);
  gap: 12px;
}

.guide-panel {
  border-radius: 16px;
  padding: 16px;
  border: 1px solid rgba(96, 165, 250, 0.26);
  background: linear-gradient(180deg, rgba(8, 23, 57, 0.95), rgba(8, 24, 61, 0.9));
}

.guide-panel h3 {
  margin: 0 0 10px;
  font-size: 15px;
  color: #e0f2fe;
}

.quick-list {
  display: grid;
  gap: 8px;
  margin-bottom: 18px;
}

.quick-item {
  border: 1px solid rgba(125, 211, 252, 0.3);
  background: rgba(18, 45, 98, 0.58);
  color: #dbeafe;
  border-radius: 10px;
  text-align: left;
  padding: 10px 12px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.quick-item:hover {
  transform: translateY(-1px);
  border-color: rgba(125, 211, 252, 0.62);
  color: #e0f2fe;
}

.tips-list {
  margin: 0;
  padding-left: 18px;
  color: #cbd5e1;
  display: grid;
  gap: 8px;
  font-size: 13px;
}

.chat-panel {
  border-radius: 16px;
  border: 1px solid rgba(96, 165, 250, 0.3);
  background: linear-gradient(180deg, rgba(6, 20, 50, 0.96), rgba(8, 23, 56, 0.94));
  box-shadow: 0 14px 32px rgba(5, 13, 30, 0.35);
  padding: 14px;
  display: grid;
  grid-template-rows: 1fr auto;
  gap: 12px;
}

.chat-list {
  min-height: 340px;
  max-height: 58vh;
  overflow: auto;
  display: grid;
  gap: 10px;
  padding-right: 2px;
}

.chat-item {
  display: grid;
  grid-template-columns: 36px 1fr;
  gap: 10px;
  align-items: start;
}

.avatar {
  width: 36px;
  height: 36px;
  border-radius: 12px;
  border: 1px solid rgba(125, 211, 252, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: #dbeafe;
  background: rgba(8, 24, 58, 0.9);
}

.bubble {
  border-radius: 14px;
  border: 1px solid rgba(96, 165, 250, 0.22);
  background: rgba(9, 24, 56, 0.84);
  padding: 10px 12px;
}

.from-user .bubble {
  border-color: rgba(125, 211, 252, 0.56);
  background: linear-gradient(145deg, rgba(15, 47, 108, 0.84), rgba(30, 64, 175, 0.45));
}

.content {
  white-space: pre-wrap;
  line-height: 1.65;
  color: #e2e8f0;
}

.meta {
  margin-top: 8px;
  color: #93c5fd;
  font-size: 12px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.sources {
  margin-top: 10px;
  border-top: 1px dashed rgba(148, 163, 184, 0.36);
  padding-top: 8px;
}

.sources-title {
  font-size: 12px;
  color: #bae6fd;
  margin-bottom: 4px;
}

.source-item {
  font-size: 12px;
  color: #cbd5e1;
  margin-bottom: 6px;
}

.source-item p {
  margin: 4px 0 0;
  color: #93c5fd;
}

.typing-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 0 46px;
}

.typing-row span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #60a5fa;
  animation: pulse 1.1s infinite ease-in-out;
}

.typing-row span:nth-child(2) {
  animation-delay: 0.15s;
}

.typing-row span:nth-child(3) {
  animation-delay: 0.3s;
}

.input-row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 10px;
}

.send-btn {
  border-radius: 12px;
  min-width: 88px;
  background: linear-gradient(145deg, #2563eb, #1d4ed8);
  border: none;
}

.empty-hint {
  color: #9fb4d6;
  text-align: center;
  padding: 20px 12px;
}

.chat-panel :deep(.el-input__wrapper),
.chat-panel :deep(.el-textarea__inner) {
  background: rgba(7, 20, 49, 0.88);
  box-shadow: 0 0 0 1px rgba(96, 165, 250, 0.28) inset;
  color: #dbeafe;
  border-radius: 12px;
}

@keyframes pulse {
  0%,
  80%,
  100% {
    transform: scale(0.8);
    opacity: 0.45;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
}

@media (max-width: 1100px) {
  .status-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .workspace-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .hero-panel {
    flex-direction: column;
  }

  .status-grid {
    grid-template-columns: 1fr;
  }

  .input-row {
    grid-template-columns: 1fr;
  }
}
</style>
