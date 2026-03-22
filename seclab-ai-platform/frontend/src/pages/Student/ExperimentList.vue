<template>
  <Layout>
    <div class="experiments-page" v-loading="loading">
      <section class="hero-card">
        <div>
          <p class="hero-breadcrumb">实验模块 / 攻防实战</p>
          <h1>实验列表</h1>
          <p class="hero-sub">选择一个实验，开始你的漏洞分析与攻防训练。</p>
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <strong>{{ totalExperiments }}</strong>
            <span>实验总数</span>
          </div>
          <div class="hero-stat done">
            <strong>{{ completedExperiments }}</strong>
            <span>已攻克</span>
          </div>
          <div class="hero-stat process">
            <strong>{{ inProgressExperiments }}</strong>
            <span>进行中</span>
          </div>
          <div class="hero-stat wait">
            <strong>{{ notStartedExperiments }}</strong>
            <span>待挑战</span>
          </div>
        </div>
      </section>

      <section class="toolbar-card">
        <el-input
          v-model="keyword"
          placeholder="搜索实验名称或描述"
          clearable
          class="search-input"
        />
        <el-select v-model="difficultyFilter" placeholder="难度筛选" class="tool-select" clearable>
          <el-option label="全部难度" value="" />
          <el-option label="基础" value="easy" />
          <el-option label="进阶" value="medium" />
          <el-option label="高阶" value="hard" />
        </el-select>
        <el-select v-model="statusFilter" placeholder="进度筛选" class="tool-select" clearable>
          <el-option label="全部进度" value="" />
          <el-option label="已完成" value="completed" />
          <el-option label="进行中" value="in_progress" />
          <el-option label="未开始" value="not_started" />
        </el-select>
      </section>

      <section class="list-grid">
        <article
          v-for="item in filteredExperiments"
          :key="item.id"
          class="exp-card"
          @click="openExperiment(item.id)"
        >
          <header class="exp-head">
            <h3>{{ item.title }}</h3>
            <span :class="['level-tag', item.difficultyKey]">{{ item.difficultyText }}</span>
          </header>

          <p class="exp-desc">{{ item.excerpt }}</p>

          <div class="exp-meta">
            <span>分值 {{ item.score }}</span>
            <span>提交 {{ item.submitCount }} 次</span>
            <span>{{ item.lastSubmitText }}</span>
          </div>

          <div class="exp-progress">
            <div class="progress-text">
              <span>{{ item.statusText }}</span>
              <strong>{{ item.progressPercent }}%</strong>
            </div>
            <el-progress
              :percentage="item.progressPercent"
              :show-text="false"
              :stroke-width="7"
              :color="progressColor(item)"
            />
          </div>

          <div class="exp-action">
            <el-button type="primary" @click.stop="openExperiment(item.id)">进入实验</el-button>
          </div>
        </article>

        <div v-if="!loading && filteredExperiments.length === 0" class="empty-card">
          当前筛选条件下暂无实验。
        </div>
      </section>
    </div>
  </Layout>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import Layout from './Layout.vue'
import { experimentApi } from '../../api/experiment'

const router = useRouter()

const loading = ref(false)
const keyword = ref('')
const difficultyFilter = ref('')
const statusFilter = ref('')

const experiments = ref([])
const progressMap = ref({})

function normalizeDifficulty(value) {
  const raw = String(value || '').toLowerCase()
  if (raw.includes('easy') || raw.includes('基础') || raw.includes('入门')) return 'easy'
  if (raw.includes('medium') || raw.includes('进阶') || raw.includes('中')) return 'medium'
  if (raw.includes('hard') || raw.includes('高阶') || raw.includes('困难')) return 'hard'
  return 'easy'
}

function difficultyText(key) {
  if (key === 'hard') return '高阶'
  if (key === 'medium') return '进阶'
  return '基础'
}

function statusText(status) {
  if (status === 'completed') return '已完成'
  if (status === 'in_progress') return '进行中'
  return '未开始'
}

function formatDate(value) {
  if (!value) return '暂无记录'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function toExcerpt(content) {
  const text = String(content || '暂无实验描述')
  return text.length > 86 ? `${text.slice(0, 86)}...` : text
}

const normalizedExperiments = computed(() => {
  return (experiments.value || []).map((item) => {
    const progress = progressMap.value[item.id] || {}
    const solved = Number(progress.solved || 0) === 1
    const submitCount = Number(progress.submit_count || 0)

    let status = 'not_started'
    if (solved) status = 'completed'
    else if (submitCount > 0) status = 'in_progress'

    let progressPercent = 0
    if (solved) progressPercent = 100
    else if (submitCount > 0) progressPercent = Math.min(15 + submitCount * 12, 88)

    const difficultyKey = normalizeDifficulty(item.difficulty)

    return {
      ...item,
      difficultyKey,
      difficultyText: difficultyText(difficultyKey),
      excerpt: toExcerpt(item.description),
      submitCount,
      status,
      statusText: statusText(status),
      progressPercent,
      lastSubmitText: progress.last_submit_time ? `最近提交 ${formatDate(progress.last_submit_time)}` : '暂无提交',
      score: Number(item.score || 0)
    }
  })
})

const filteredExperiments = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return normalizedExperiments.value.filter((item) => {
    const keywordOk = !kw || item.title.toLowerCase().includes(kw) || String(item.description || '').toLowerCase().includes(kw)
    const difficultyOk = !difficultyFilter.value || item.difficultyKey === difficultyFilter.value
    const statusOk = !statusFilter.value || item.status === statusFilter.value
    return keywordOk && difficultyOk && statusOk
  })
})

const totalExperiments = computed(() => normalizedExperiments.value.length)
const completedExperiments = computed(() => normalizedExperiments.value.filter((item) => item.status === 'completed').length)
const inProgressExperiments = computed(() => normalizedExperiments.value.filter((item) => item.status === 'in_progress').length)
const notStartedExperiments = computed(() => normalizedExperiments.value.filter((item) => item.status === 'not_started').length)

function progressColor(item) {
  if (item.status === 'completed') return '#22c55e'
  if (item.status === 'in_progress') return '#38bdf8'
  return '#64748b'
}

function openExperiment(experimentId) {
  router.push(`/student/experiment/${experimentId}`)
}

async function loadData() {
  loading.value = true
  try {
    const [experimentsPayload, progressPayload] = await Promise.all([
      experimentApi.getExperiments(),
      experimentApi.getMyProgress()
    ])

    experiments.value = experimentsPayload?.data || []

    const nextMap = {}
    for (const row of progressPayload?.data || []) {
      nextMap[row.experiment_id] = row
    }
    progressMap.value = nextMap
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '获取实验列表失败')
  } finally {
    loading.value = false
  }
}

onMounted(loadData)
</script>

<style scoped>
.experiments-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.hero-card,
.toolbar-card,
.exp-card,
.empty-card {
  border-radius: 16px;
  border: 1px solid rgba(59, 130, 246, 0.35);
  background: linear-gradient(180deg, rgba(5, 16, 44, 0.95), rgba(6, 18, 46, 0.95));
  box-shadow: 0 14px 32px rgba(2, 8, 24, 0.35);
}

.hero-card {
  padding: 18px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.hero-breadcrumb {
  margin: 0;
  color: #7fb2ff;
  font-size: 13px;
}

.hero-card h1 {
  margin: 6px 0 8px;
  color: #dbeafe;
  font-size: 32px;
}

.hero-sub {
  margin: 0;
  color: #93a9c9;
}

.hero-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(120px, 1fr));
  gap: 10px;
  min-width: 320px;
}

.hero-stat {
  border-radius: 12px;
  border: 1px solid rgba(71, 125, 223, 0.45);
  background: rgba(8, 23, 56, 0.8);
  padding: 10px;
}

.hero-stat strong {
  display: block;
  color: #60a5fa;
  font-size: 28px;
}

.hero-stat span {
  color: #9cb2d6;
  font-size: 12px;
}

.hero-stat.done strong {
  color: #22c55e;
}

.hero-stat.process strong {
  color: #38bdf8;
}

.hero-stat.wait strong {
  color: #f59e0b;
}

.toolbar-card {
  padding: 12px;
  display: grid;
  grid-template-columns: 1fr 180px 180px;
  gap: 10px;
}

.search-input :deep(.el-input__wrapper),
.tool-select :deep(.el-select__wrapper) {
  background: rgba(7, 20, 48, 0.85);
  box-shadow: 0 0 0 1px rgba(70, 126, 221, 0.36) inset;
}

.search-input :deep(.el-input__inner),
.tool-select :deep(.el-select__selected-item),
.tool-select :deep(.el-select__placeholder) {
  color: #cfe0ff;
}

.list-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 12px;
}

.exp-card {
  padding: 14px;
  transition: transform 0.2s ease, border-color 0.2s ease;
  cursor: pointer;
}

.exp-card:hover {
  transform: translateY(-2px);
  border-color: rgba(96, 165, 250, 0.7);
}

.exp-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: center;
}

.exp-head h3 {
  margin: 0;
  color: #dbeafe;
  font-size: 19px;
}

.level-tag {
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 12px;
}

.level-tag.easy {
  color: #67e8f9;
  background: rgba(8, 145, 178, 0.25);
  border: 1px solid rgba(8, 145, 178, 0.5);
}

.level-tag.medium {
  color: #facc15;
  background: rgba(202, 138, 4, 0.24);
  border: 1px solid rgba(202, 138, 4, 0.5);
}

.level-tag.hard {
  color: #f87171;
  background: rgba(185, 28, 28, 0.24);
  border: 1px solid rgba(185, 28, 28, 0.5);
}

.exp-desc {
  margin: 10px 0;
  color: #b8caea;
  min-height: 46px;
  line-height: 1.5;
}

.exp-meta {
  color: #88a5cf;
  font-size: 12px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.exp-progress {
  margin-top: 10px;
}

.progress-text {
  display: flex;
  justify-content: space-between;
  color: #b9d2f7;
  font-size: 12px;
  margin-bottom: 6px;
}

.exp-action {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}

.empty-card {
  padding: 32px;
  text-align: center;
  color: #8ea6cd;
}

@media (max-width: 980px) {
  .hero-card {
    flex-direction: column;
  }

  .hero-stats {
    min-width: 0;
  }

  .toolbar-card {
    grid-template-columns: 1fr;
  }
}
</style>
