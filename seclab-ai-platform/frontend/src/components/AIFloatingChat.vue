<template>
  <div class="ai-float-root" :class="{ 'panel-open': panelOpen }">
    <transition name="float-chat">
      <section v-if="panelOpen" class="float-panel">
        <header class="panel-header">
          <div class="title-group">
            <div class="logo-badge">
              <el-icon><Service /></el-icon>
            </div>
            <div>
              <div class="panel-title">SecLab AI 助手</div>
              <div class="panel-subtitle">
                <span class="status-dot" :class="connectivityState" />
                {{ connectivityText }}
              </div>
            </div>
          </div>
          <div class="panel-actions">
            <el-button circle text class="icon-btn" @click="openFullPage">
              <el-icon><FullScreen /></el-icon>
            </el-button>
            <el-button circle text class="icon-btn" @click="panelOpen = false">
              <el-icon><Minus /></el-icon>
            </el-button>
          </div>
        </header>

        <div ref="chatListEl" class="message-list">
          <div
            v-for="(item, index) in messages"
            :key="item.localId || index"
            class="message-item"
            :class="item.role === 'user' ? 'user-message' : 'assistant-message'"
          >
            <div class="message-bubble">
              <p>{{ item.text }}</p>
              <div v-if="item.sources?.length" class="source-preview">
                <span>参考：{{ item.sources[0]?.title || '知识库片段' }}</span>
              </div>
              <div class="message-meta">
                <span>{{ item.timeText }}</span>
                <span v-if="item.mode">· {{ item.mode }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="quick-row">
          <el-button
            v-for="(question, index) in quickQuestions"
            :key="index"
            class="quick-btn"
            size="small"
            @click="sendMessage(question)"
          >
            {{ question }}
          </el-button>
        </div>

        <div class="input-row">
          <el-input
            v-model="inputMessage"
            type="textarea"
            resize="none"
            :rows="2"
            placeholder="输入问题，按 Enter 发送"
            @keydown.enter.exact.prevent="sendMessage()"
          />
          <el-button type="primary" class="send-btn" :loading="sending" @click="sendMessage()">
            <el-icon><Position /></el-icon>
          </el-button>
        </div>
      </section>
    </transition>

    <button class="float-trigger" type="button" @click="togglePanel">
      <span class="trigger-status" :class="connectivityState" />
      <img class="trigger-logo" src="/images/logo3.svg" alt="SecLab AI" />
    </button>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { FullScreen, Minus, Position, Service } from '@element-plus/icons-vue'
import { aiApi } from '../api/ai'

const route = useRoute()
const router = useRouter()

const STORAGE_KEY = 'seclab_ai_float_chat_v1'

const panelOpen = ref(false)
const sending = ref(false)
const inputMessage = ref('')
const chatListEl = ref(null)
const messages = ref([])
const connectivityState = ref('checking')

const quickQuestions = [
  '给我下一步排查思路',
  '这个报错一般怎么定位',
  '请提示但不要直接给答案'
]

const connectivityText = computed(() => {
  if (connectivityState.value === 'online') return '已连接，可直接提问'
  if (connectivityState.value === 'offline') return '连接异常，请稍后重试'
  return '正在检测连接状态'
})

const currentExperimentId = computed(() => {
  const routeId = Number.parseInt(route.params.id, 10)
  if (route.path.startsWith('/student/experiment') && Number.isFinite(routeId) && routeId > 0) {
    return routeId
  }

  const queryId = Number.parseInt(route.query.experiment_id || route.query.experimentId, 10)
  return Number.isFinite(queryId) && queryId > 0 ? queryId : null
})

function formatTime(value = null) {
  const date = value ? new Date(value) : new Date()
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function parseErrorMessage(error, fallback) {
  if (error?.code === 'ECONNABORTED') return 'AI 响应较慢，请稍后重试'
  if (error?.response?.data?.message) return error.response.data.message
  if (error?.request) return '无法连接后端服务，请确认服务已启动'
  return fallback
}

function pushMessage(payload) {
  messages.value.push({
    localId: `${Date.now()}_${Math.random().toString(16).slice(2)}`,
    role: payload.role,
    text: payload.text,
    mode: payload.mode || '',
    sources: Array.isArray(payload.sources) ? payload.sources : [],
    timeText: payload.timeText || formatTime()
  })
}

function scrollToBottom() {
  nextTick(() => {
    if (chatListEl.value) {
      chatListEl.value.scrollTop = chatListEl.value.scrollHeight
    }
  })
}

function loadCachedMessages() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed) && parsed.length > 0) {
      messages.value = parsed.slice(-40)
      return
    }
  } catch {
    // ignore cache parse errors
  }

  pushMessage({
    role: 'assistant',
    text: '你好，我是你的实验 AI 助手。你可以直接问我下一步排查思路。'
  })
}

async function checkConnectivity() {
  connectivityState.value = 'checking'
  try {
    await aiApi.getStatus()
    connectivityState.value = 'online'
  } catch {
    connectivityState.value = 'offline'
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
      experiment_id: currentExperimentId.value || undefined
    })
    const data = payload?.data || {}
    pushMessage({
      role: 'assistant',
      text: data.answer || '未获取到有效回复。',
      mode: data.mode || '',
      sources: data.sources || []
    })
    connectivityState.value = 'online'
  } catch (error) {
    connectivityState.value = 'offline'
    ElMessage.error(parseErrorMessage(error, 'AI 对话失败'))
    pushMessage({
      role: 'assistant',
      text: '当前连接异常，未能完成回答。请稍后重试。'
    })
  } finally {
    sending.value = false
    scrollToBottom()
  }
}

async function togglePanel() {
  panelOpen.value = !panelOpen.value
  if (panelOpen.value) {
    await checkConnectivity()
    scrollToBottom()
  }
}

function openFullPage() {
  const query = {}
  if (currentExperimentId.value) {
    query.experiment_id = String(currentExperimentId.value)
  }
  panelOpen.value = false
  router.push({ path: '/student/ai-helper', query })
}

watch(
  messages,
  (value) => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value.slice(-40)))
  },
  { deep: true }
)

onMounted(async () => {
  loadCachedMessages()
  await checkConnectivity()
})
</script>

<style scoped>
.ai-float-root {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 1200;
  display: grid;
  gap: 12px;
  justify-items: end;
}

.float-trigger {
  border: none;
  width: 72px;
  height: 72px;
  border-radius: 999px;
  background: linear-gradient(155deg, #071731, #0d2f69 70%, #15408b);
  border: 1px solid rgba(125, 211, 252, 0.42);
  color: #ffffff;
  display: grid;
  place-items: center;
  box-shadow: 0 16px 36px rgba(6, 18, 46, 0.5);
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  position: relative;
}

.trigger-logo {
  width: 38px;
  height: 38px;
  object-fit: contain;
  filter: drop-shadow(0 4px 12px rgba(14, 165, 233, 0.35));
}

.float-trigger:hover {
  transform: translateY(-3px);
  box-shadow: 0 20px 46px rgba(7, 19, 50, 0.56);
}

.trigger-status {
  position: absolute;
  right: 6px;
  top: 6px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid #fff;
}

.trigger-status.online,
.status-dot.online {
  background: #22c55e;
}

.trigger-status.offline,
.status-dot.offline {
  background: #ef4444;
}

.trigger-status.checking,
.status-dot.checking {
  background: #f59e0b;
}

.float-panel {
  width: min(380px, calc(100vw - 24px));
  max-height: min(78vh, 620px);
  border-radius: 18px;
  border: 1px solid rgba(94, 153, 255, 0.4);
  background: linear-gradient(180deg, rgba(6, 20, 51, 0.96), rgba(8, 24, 59, 0.94));
  box-shadow: 0 24px 60px rgba(7, 18, 44, 0.58);
  backdrop-filter: blur(12px);
  display: grid;
  grid-template-rows: auto 1fr auto auto;
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 12px 10px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.24);
}

.title-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.logo-badge {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  color: #dbeafe;
  background: linear-gradient(145deg, rgba(76, 169, 255, 0.4), rgba(40, 100, 223, 0.2));
  border: 1px solid rgba(125, 211, 252, 0.48);
}

.panel-title {
  color: #eff6ff;
  font-weight: 700;
  font-size: 14px;
}

.panel-subtitle {
  margin-top: 2px;
  color: #bfdbfe;
  font-size: 11px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.panel-actions {
  display: flex;
  gap: 4px;
}

.icon-btn {
  color: #dbeafe;
}

.message-list {
  padding: 10px 12px 4px;
  overflow-y: auto;
  display: grid;
  gap: 8px;
}

.message-item {
  display: flex;
}

.user-message {
  justify-content: flex-end;
}

.assistant-message {
  justify-content: flex-start;
}

.message-bubble {
  max-width: 84%;
  border-radius: 12px;
  padding: 9px 11px;
  line-height: 1.55;
}

.assistant-message .message-bubble {
  background: rgba(15, 36, 79, 0.92);
  border: 1px solid rgba(96, 165, 250, 0.26);
  color: #e2e8f0;
}

.user-message .message-bubble {
  background: linear-gradient(145deg, rgba(47, 143, 255, 0.26), rgba(51, 65, 155, 0.35));
  border: 1px solid rgba(125, 211, 252, 0.38);
  color: #f8fafc;
}

.message-bubble p {
  margin: 0;
  white-space: pre-wrap;
  font-size: 13px;
}

.message-meta {
  margin-top: 6px;
  font-size: 11px;
  color: #93c5fd;
}

.source-preview {
  margin-top: 6px;
  font-size: 11px;
  color: #bae6fd;
}

.quick-row {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 8px 12px 2px;
}

.quick-btn {
  flex: 0 0 auto;
  border-radius: 999px;
  background: rgba(14, 45, 102, 0.72);
  color: #dbeafe;
  border: 1px solid rgba(125, 211, 252, 0.3);
}

.quick-btn:hover {
  color: #e0f2fe;
  border-color: rgba(125, 211, 252, 0.56);
}

.input-row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
  padding: 10px 12px 12px;
}

.send-btn {
  width: 42px;
  border-radius: 12px;
  background: linear-gradient(145deg, #2563eb, #1d4ed8);
  border: none;
  padding: 0;
}

.send-btn :deep(.el-icon) {
  font-size: 16px;
}

.float-panel :deep(.el-textarea__inner) {
  min-height: 48px !important;
  border-radius: 12px;
  background: rgba(4, 17, 45, 0.85);
  box-shadow: inset 0 0 0 1px rgba(96, 165, 250, 0.26);
  color: #e2e8f0;
}

.float-chat-enter-active,
.float-chat-leave-active {
  transition: all 0.2s ease;
}

.float-chat-enter-from,
.float-chat-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.98);
}

@media (max-width: 768px) {
  .ai-float-root {
    right: 12px;
    bottom: 12px;
  }

  .float-panel {
    width: calc(100vw - 24px);
    max-height: 72vh;
  }

  .float-trigger {
    width: 60px;
    height: 60px;
  }

  .trigger-logo {
    width: 32px;
    height: 32px;
  }
}
</style>
