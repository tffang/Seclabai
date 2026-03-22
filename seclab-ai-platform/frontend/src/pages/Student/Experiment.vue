<template>
  <Layout>
    <div class="experiment-page" v-loading="loading">
      <section v-if="experiment" class="card hero-card">
        <div class="hero-top">
          <el-button link type="primary" @click="backToList">返回实验列表</el-button>
          <span class="hero-status">{{ statusText }}</span>
        </div>
        <h1>{{ experiment.title }}</h1>
        <p class="hero-desc">{{ experiment.description || '暂无实验简介' }}</p>
        <div class="hero-meta">
          <span>难度 {{ experiment.difficulty || '-' }}</span>
          <span>分值 {{ Number(experiment.score || 0) }}</span>
          <span>提交 {{ Number(progressInfo.submit_count || 0) }} 次</span>
        </div>
      </section>

      <section v-if="experiment" class="content-grid">
        <div class="left-column">
          <div class="card">
            <div class="section-title">实验步骤</div>
            <div v-if="steps.length === 0" class="empty-text">暂无步骤说明</div>
            <div v-for="(step, index) in steps" :key="step.id || index" class="step-item">
              <div class="step-index">{{ index + 1 }}</div>
              <div class="step-body">
                <strong>{{ step.title || `步骤 ${index + 1}` }}</strong>
                <p>{{ step.content || '暂无内容' }}</p>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="section-title">题目列表</div>
            <div v-if="questions.length === 0" class="empty-text">暂无题目</div>
            <div v-for="item in questions" :key="item.id" class="question-item">
              <span>{{ item.question_text || '题目内容缺失' }}</span>
              <strong>{{ Number(item.score || 0) }} 分</strong>
            </div>
          </div>
        </div>

        <div class="right-column">
          <div class="card">
            <div class="section-title">靶机环境</div>
            <div v-if="!launchReady" class="empty-text">该实验暂未配置可访问的靶机地址</div>
            <template v-else>
              <div class="target-url">{{ currentLabUrl }}</div>
              <div class="action-row">
                <el-button type="primary" :loading="launchLoading" @click="handleStartLab">
                  {{ hasRunningInstance ? '打开靶机' : '开始做题' }}
                </el-button>
                <el-button v-if="hasRunningInstance" :loading="stopLoading" @click="handleStopLab">
                  关闭环境
                </el-button>
              </div>
              <p class="tip-text">
                {{ hasRunningInstance ? '当前环境正在运行，可直接进入。' : '点击开始做题后将启动实验环境。' }}
              </p>
            </template>
          </div>

          <div class="card">
            <div class="section-title">提交 Flag</div>
            <el-input
              v-model="submittedFlag"
              placeholder="输入你的 Flag"
              @keyup.enter="handleSubmitFlag"
            />
            <el-button class="submit-btn" type="primary" :loading="submitLoading" @click="handleSubmitFlag">
              提交验证
            </el-button>
            <div v-if="submitResult" class="submit-result" :class="submitResult.is_correct ? 'ok' : 'fail'">
              {{ submitResult.is_correct ? `验证成功，获得 ${submitResult.score} 分` : '验证失败，请继续尝试' }}
            </div>
          </div>

          <div class="card">
            <div class="section-title">我的提交记录</div>
            <div v-if="submissions.length === 0" class="empty-text">暂无提交记录</div>
            <div v-for="row in submissions" :key="row.id" class="submission-row">
              <div>
                <strong :class="Number(row.is_correct) === 1 ? 'text-ok' : 'text-fail'">
                  {{ Number(row.is_correct) === 1 ? '正确' : '错误' }}
                </strong>
                <p>{{ maskFlag(row.submitted_flag) }}</p>
              </div>
              <span>{{ formatDate(row.submit_time) }}</span>
            </div>
          </div>
        </div>
      </section>

      <section v-if="!loading && !experiment" class="card empty-panel">实验不存在或已被删除</section>
    </div>
  </Layout>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import Layout from './Layout.vue'
import { experimentApi } from '../../api/experiment'
import { labApi } from '../../api/lab'

const route = useRoute()
const router = useRouter()
const experimentId = Number.parseInt(route.params.id, 10)

const loading = ref(false)
const submitLoading = ref(false)
const launchLoading = ref(false)
const stopLoading = ref(false)

const experiment = ref(null)
const steps = ref([])
const questions = ref([])
const submissions = ref([])
const progressInfo = ref({})

const submittedFlag = ref('')
const submitResult = ref(null)
const defaultLabUrl = ref('')
const activeInstance = ref(null)

function normalizeEntryPath(entryPath) {
  const text = String(entryPath || '/').trim()
  if (!text) return '/'
  return text.startsWith('/') ? text : `/${text}`
}

function buildLabUrl(detail) {
  const port = Number(detail?.host_port || 0)
  if (!Number.isFinite(port) || port <= 0) return ''
  const protocol = window.location.protocol === 'https:' ? 'https' : 'http'
  const host = window.location.hostname || 'localhost'
  return `${protocol}://${host}:${port}${normalizeEntryPath(detail?.entry_path)}`
}

function formatDate(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d} ${hh}:${mm}`
}

function maskFlag(flag) {
  const text = String(flag || '')
  if (text.length <= 6) return text || '-'
  return `${text.slice(0, 3)}***${text.slice(-3)}`
}

const statusText = computed(() => {
  if (Number(progressInfo.value.solved || 0) === 1) return '已完成'
  if (Number(progressInfo.value.submit_count || 0) > 0) return '进行中'
  return '未开始'
})

const currentLabUrl = computed(() => {
  return activeInstance.value?.target_url || activeInstance.value?.container_ip || defaultLabUrl.value
})

const hasRunningInstance = computed(() => {
  return activeInstance.value?.status === 'running'
})

const launchReady = computed(() => {
  return Boolean(currentLabUrl.value || experiment.value?.compose_path || experiment.value?.host_port)
})

function backToList() {
  router.push('/student/experiments')
}

function openLabInNewTab() {
  if (!currentLabUrl.value) {
    ElMessage.warning('当前实验还没有可用的靶机地址')
    return
  }
  window.open(currentLabUrl.value, '_blank', 'noopener,noreferrer')
}

async function loadMyLabInstance() {
  const payload = await labApi.getMyInstances()
  const rows = payload?.data || []
  activeInstance.value = rows.find((item) => Number(item.experiment_id) === experimentId && item.status === 'running') || null
}

async function refreshProgressAndSubmissions() {
  const [submissionsPayload, progressPayload] = await Promise.all([
    experimentApi.getMySubmissions(experimentId),
    experimentApi.getMyProgress()
  ])
  submissions.value = submissionsPayload?.data || []
  const allProgress = progressPayload?.data || []
  progressInfo.value = allProgress.find((item) => Number(item.experiment_id) === experimentId) || {}
}

async function loadData() {
  if (!Number.isFinite(experimentId) || experimentId <= 0) {
    ElMessage.error('实验ID无效')
    return
  }

  loading.value = true
  try {
    const [detailPayload, stepsPayload, questionsPayload] = await Promise.all([
      experimentApi.getExperimentById(experimentId),
      experimentApi.getExperimentSteps(experimentId),
      experimentApi.getExperimentQuestions(experimentId)
    ])

    experiment.value = detailPayload?.data || null
    defaultLabUrl.value = buildLabUrl(experiment.value)
    steps.value = stepsPayload?.data || []
    questions.value = questionsPayload?.data || []

    await Promise.all([refreshProgressAndSubmissions(), loadMyLabInstance()])
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '加载实验详情失败')
  } finally {
    loading.value = false
  }
}

async function handleStartLab() {
  if (hasRunningInstance.value) {
    openLabInNewTab()
    return
  }

  launchLoading.value = true
  try {
    const payload = await labApi.createInstance({
      experiment_id: experimentId,
      status: 'running'
    })
    activeInstance.value = {
      id: payload?.data?.id,
      experiment_id: experimentId,
      status: 'running',
      target_url: payload?.data?.target_url || defaultLabUrl.value
    }
    ElMessage.success('靶机已启动')
    openLabInNewTab()
  } catch (error) {
    const retrySeconds = Number(error?.response?.data?.data?.retry_after_seconds || 0)
    if (retrySeconds > 0) {
      ElMessage.error(`环境冷却中，请 ${retrySeconds} 秒后再试`)
      return
    }
    ElMessage.error(error?.response?.data?.message || '启动靶机失败')
  } finally {
    launchLoading.value = false
  }
}

async function handleStopLab() {
  if (!activeInstance.value?.id) return

  stopLoading.value = true
  try {
    await labApi.updateInstanceStatus(activeInstance.value.id, 'stopped')
    activeInstance.value = null
    ElMessage.success('靶机环境已关闭')
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '关闭靶机失败')
  } finally {
    stopLoading.value = false
  }
}

async function handleSubmitFlag() {
  const flag = submittedFlag.value.trim()
  if (!flag) {
    ElMessage.warning('请输入 Flag')
    return
  }

  submitLoading.value = true
  try {
    const payload = await experimentApi.submitFlag(experimentId, flag)
    submitResult.value = payload?.data || null
    ElMessage.success(payload?.data?.is_correct ? 'Flag 正确' : 'Flag 不正确')
    submittedFlag.value = ''
    await refreshProgressAndSubmissions()
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '提交失败')
  } finally {
    submitLoading.value = false
  }
}

onMounted(loadData)
</script>

<style scoped>
.experiment-page {
  display: grid;
  gap: 14px;
}

.card {
  border-radius: 16px;
  border: 1px solid rgba(80, 147, 255, 0.28);
  background: linear-gradient(180deg, rgba(7, 19, 48, 0.96), rgba(10, 26, 62, 0.96));
  box-shadow: 0 14px 30px rgba(2, 8, 24, 0.3);
  padding: 16px;
  color: #dbeafe;
}

.hero-card h1 {
  margin: 8px 0;
  font-size: 30px;
}

.hero-top,
.hero-meta,
.action-row,
.question-item,
.submission-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.hero-desc,
.tip-text,
.step-body p,
.submission-row p {
  color: #9fb4d6;
}

.hero-status {
  color: #7dd3fc;
}

.hero-meta {
  margin-top: 12px;
  color: #b9c9e7;
  font-size: 13px;
  flex-wrap: wrap;
}

.content-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 14px;
}

.left-column,
.right-column {
  display: grid;
  gap: 14px;
}

.section-title {
  font-size: 20px;
  font-weight: 700;
  margin-bottom: 10px;
}

.step-item,
.question-item,
.submission-row {
  border-radius: 12px;
  border: 1px solid rgba(80, 147, 255, 0.18);
  background: rgba(10, 22, 53, 0.75);
  padding: 12px;
  margin-bottom: 10px;
}

.step-item {
  display: grid;
  grid-template-columns: 38px 1fr;
  gap: 10px;
}

.step-index {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(59, 130, 246, 0.18);
  border: 1px solid rgba(96, 165, 250, 0.45);
  color: #cfe3ff;
  font-weight: 700;
}

.target-url {
  word-break: break-all;
  color: #7dd3fc;
  margin-bottom: 10px;
}

.submit-btn {
  width: 100%;
  margin-top: 10px;
}

.submit-result {
  margin-top: 10px;
  border-radius: 10px;
  padding: 10px 12px;
}

.submit-result.ok {
  border: 1px solid rgba(34, 197, 94, 0.4);
  background: rgba(34, 197, 94, 0.16);
  color: #86efac;
}

.submit-result.fail {
  border: 1px solid rgba(239, 68, 68, 0.4);
  background: rgba(239, 68, 68, 0.16);
  color: #fca5a5;
}

.text-ok {
  color: #86efac;
}

.text-fail {
  color: #fca5a5;
}

.empty-text,
.empty-panel {
  color: #8fa6cc;
}

.card :deep(.el-input__wrapper) {
  background: rgba(8, 21, 50, 0.85);
  box-shadow: 0 0 0 1px rgba(80, 147, 255, 0.28) inset;
}

.card :deep(.el-input__inner) {
  color: #dbeafe;
}

@media (max-width: 1080px) {
  .content-grid {
    grid-template-columns: 1fr;
  }
}
</style>
