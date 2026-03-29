<template>
  <div class="admin-dashboard-container" v-loading="loading">
    <div class="page-header">
      <h1 class="page-title">管理员首页</h1>
      <p class="page-subtitle">这里的统计全部来自真实数据库，不再展示班级模块和占位图表。</p>
    </div>

    <div class="stats-cards">
      <div class="stat-card">
        <div class="stat-icon stat-courses">课</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.courses }}</div>
          <div class="stat-label">课程总数</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon stat-experiments">实</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.experiments }}</div>
          <div class="stat-label">实验总数</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon stat-students">生</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.students }}</div>
          <div class="stat-label">学生总数</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon stat-published">发</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.publishedCourses }}</div>
          <div class="stat-label">已发布课程</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon stat-lab-live">14</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.publishedExperiments }}</div>
          <div class="stat-label">已发布实验</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon stat-unbound">未</div>
        <div class="stat-content">
          <div class="stat-number">{{ stats.unboundExperiments }}</div>
          <div class="stat-label">未关联课程实验</div>
        </div>
      </div>
    </div>

    <div class="content-grid">
      <el-card class="panel-card">
        <template #header>
          <div class="panel-title">最近学生</div>
        </template>
        <div v-if="latestStudents.length" class="list-block">
          <div v-for="student in latestStudents" :key="student.id" class="list-item">
            <div>
              <div class="item-title">{{ student.name }}</div>
              <div class="item-subtitle">{{ student.studentId }} · {{ student.major || '未填写专业' }}</div>
            </div>
            <div class="item-time">{{ formatDateTime(student.createTime) }}</div>
          </div>
        </div>
        <div v-else class="empty-box">暂无学生数据</div>
      </el-card>

      <el-card class="panel-card">
        <template #header>
          <div class="panel-title">最近课程</div>
        </template>
        <div v-if="latestCourses.length" class="list-block">
          <div v-for="course in latestCourses" :key="course.id" class="list-item">
            <div>
              <div class="item-title">{{ course.title }}</div>
              <div class="item-subtitle">{{ course.description || '暂无课程描述' }}</div>
            </div>
            <el-tag :type="getCourseStatusTagType(course.status)">
              {{ getCourseStatusLabel(course.status) }}
            </el-tag>
          </div>
        </div>
        <div v-else class="empty-box">暂无课程数据</div>
      </el-card>
    </div>

    <div class="content-grid secondary-grid">
      <el-card class="panel-card">
        <template #header>
          <div class="panel-title">实验难度分布</div>
        </template>
        <div class="summary-grid">
          <div class="summary-item">
            <span>简单</span>
            <strong>{{ difficultySummary.easy }}</strong>
          </div>
          <div class="summary-item">
            <span>中等</span>
            <strong>{{ difficultySummary.medium }}</strong>
          </div>
          <div class="summary-item">
            <span>困难</span>
            <strong>{{ difficultySummary.hard }}</strong>
          </div>
        </div>
      </el-card>

      <el-card class="panel-card">
        <template #header>
          <div class="panel-title">课程状态分布</div>
        </template>
        <div class="summary-grid">
          <div class="summary-item">
            <span>已发布</span>
            <strong>{{ courseStatusSummary.published }}</strong>
          </div>
          <div class="summary-item">
            <span>草稿</span>
            <strong>{{ courseStatusSummary.draft }}</strong>
          </div>
          <div class="summary-item">
            <span>已下架</span>
            <strong>{{ courseStatusSummary.unpublished }}</strong>
          </div>
        </div>
      </el-card>
    </div>

    <el-card class="panel-card experiment-panel">
      <template #header>
        <div class="panel-title">实验清单预览</div>
      </template>
      <div v-if="latestExperiments.length" class="list-block">
        <div v-for="experiment in latestExperiments" :key="experiment.id" class="list-item">
          <div>
            <div class="item-title">{{ experiment.title }}</div>
            <div class="item-subtitle">
              {{ experiment.lab_key }} · {{ experiment.course_title || '未关联课程' }}
            </div>
          </div>
          <div class="item-tags">
            <el-tag :type="getExperimentStatusTagType(experiment.lab_status)">
              {{ getExperimentStatusLabel(experiment.lab_status) }}
            </el-tag>
            <el-tag :type="getDifficultyTagType(experiment.difficulty)">
              {{ getDifficultyLabel(experiment.difficulty) }}
            </el-tag>
          </div>
        </div>
      </div>
      <div v-else class="empty-box">暂无实验数据</div>
    </el-card>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { listCourses } from '../../api/course'
import { experimentApi } from '../../api/experiment'
import { studentApi } from '../../api/student'

const loading = ref(false)
const latestStudents = ref([])
const latestCourses = ref([])
const latestExperiments = ref([])
const allCourses = ref([])
const allExperiments = ref([])

const stats = reactive({
  courses: 0,
  experiments: 0,
  students: 0,
  publishedCourses: 0,
  publishedExperiments: 0,
  unboundExperiments: 0
})

const COURSE_STATUS_LABEL_MAP = {
  published: '已发布',
  draft: '草稿',
  unpublished: '已下架'
}

const EXPERIMENT_STATUS_LABEL_MAP = {
  published: '已发布',
  draft: '草稿',
  manual: '手动'
}

const DIFFICULTY_LABEL_MAP = {
  easy: '简单',
  medium: '中等',
  hard: '困难'
}

const formatDateTime = (value) => {
  if (!value) {
    return '-'
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return String(value)
  }

  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

const getCourseStatusLabel = (status) => COURSE_STATUS_LABEL_MAP[status] || status || '-'

const getCourseStatusTagType = (status) => {
  if (status === 'published') {
    return 'success'
  }
  if (status === 'draft') {
    return 'warning'
  }
  return 'info'
}

const getExperimentStatusLabel = (status) => EXPERIMENT_STATUS_LABEL_MAP[status] || status || '-'

const getExperimentStatusTagType = (status) => {
  if (status === 'published') {
    return 'success'
  }
  if (status === 'draft') {
    return 'warning'
  }
  return 'info'
}

const getDifficultyLabel = (difficulty) => DIFFICULTY_LABEL_MAP[difficulty] || difficulty || '-'

const getDifficultyTagType = (difficulty) => {
  if (difficulty === 'easy') {
    return 'success'
  }
  if (difficulty === 'medium') {
    return 'warning'
  }
  if (difficulty === 'hard') {
    return 'danger'
  }
  return 'info'
}

const difficultySummary = computed(() => {
  const summary = { easy: 0, medium: 0, hard: 0 }
  for (const item of allExperiments.value) {
    if (summary[item.difficulty] !== undefined) {
      summary[item.difficulty] += 1
    }
  }
  return summary
})

const courseStatusSummary = computed(() => {
  const summary = { published: 0, draft: 0, unpublished: 0 }
  for (const item of allCourses.value) {
    if (summary[item.status] !== undefined) {
      summary[item.status] += 1
    }
  }
  return summary
})

const sortByCreateTimeDesc = (a, b) => {
  const first = new Date(a.create_time || a.createTime || 0).getTime()
  const second = new Date(b.create_time || b.createTime || 0).getTime()
  return second - first
}

const loadDashboard = async () => {
  loading.value = true
  try {
    const [studentResponse, courseResponse, experimentResponse] = await Promise.all([
      studentApi.getStudents({ page: 1, pageSize: 8 }),
      listCourses({ page: 1, pageSize: 500 }),
      experimentApi.getExperiments()
    ])

    const studentList = Array.isArray(studentResponse.data) ? studentResponse.data : []
    const courseList = Array.isArray(courseResponse.data) ? courseResponse.data : []
    const experimentList = Array.isArray(experimentResponse.data) ? experimentResponse.data : []

    allCourses.value = courseList
    allExperiments.value = experimentList
    latestStudents.value = studentList.slice(0, 8)
    latestCourses.value = [...courseList].sort(sortByCreateTimeDesc).slice(0, 8)
    latestExperiments.value = [...experimentList].sort(sortByCreateTimeDesc).slice(0, 14)

    stats.students = Number(studentResponse.total || 0)
    stats.courses = Number(courseResponse.total || courseList.length || 0)
    stats.experiments = experimentList.length
    stats.publishedCourses = courseList.filter((item) => item.status === 'published').length
    stats.publishedExperiments = experimentList.filter((item) => item.lab_status === 'published').length
    stats.unboundExperiments = experimentList.filter((item) => !item.course_id).length
  } catch (error) {
    allCourses.value = []
    allExperiments.value = []
    latestStudents.value = []
    latestCourses.value = []
    latestExperiments.value = []
    stats.students = 0
    stats.courses = 0
    stats.experiments = 0
    stats.publishedCourses = 0
    stats.publishedExperiments = 0
    stats.unboundExperiments = 0
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadDashboard()
})
</script>

<style scoped>
.admin-dashboard-container {
  background: rgba(15, 23, 42, 0.72);
  border-radius: 12px;
  padding: 2rem;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.16);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.page-header {
  margin-bottom: 1.75rem;
}

.page-title {
  margin: 0;
  font-size: 1.9rem;
  font-weight: 700;
}

.page-subtitle {
  margin: 0.45rem 0 0;
  color: var(--text-secondary);
}

.stats-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.stat-card {
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 12px;
  padding: 1.15rem;
  display: flex;
  align-items: center;
  gap: 0.9rem;
}

.stat-icon {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 1rem;
  font-weight: 700;
}

.stat-courses {
  background: linear-gradient(135deg, #3b82f6, #1d4ed8);
}

.stat-experiments {
  background: linear-gradient(135deg, #f97316, #ea580c);
}

.stat-students {
  background: linear-gradient(135deg, #14b8a6, #0f766e);
}

.stat-published {
  background: linear-gradient(135deg, #22c55e, #15803d);
}

.stat-lab-live {
  background: linear-gradient(135deg, #8b5cf6, #6d28d9);
}

.stat-unbound {
  background: linear-gradient(135deg, #64748b, #334155);
}

.stat-number {
  font-size: 1.9rem;
  font-weight: 700;
}

.stat-label {
  color: var(--text-secondary);
}

.content-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}

.secondary-grid {
  margin-bottom: 1rem;
}

.panel-card {
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(15, 23, 42, 0.58);
}

.panel-title {
  font-size: 1.1rem;
  font-weight: 600;
}

.list-block {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.list-item {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.85rem 0.95rem;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.38);
  border: 1px solid rgba(148, 163, 184, 0.12);
}

.item-title {
  font-weight: 600;
  margin-bottom: 0.2rem;
}

.item-subtitle {
  color: var(--text-secondary);
  line-height: 1.45;
}

.item-time {
  color: var(--text-secondary);
  white-space: nowrap;
  align-self: center;
}

.item-tags {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
}

.summary-item {
  border-radius: 10px;
  padding: 1rem;
  background: rgba(15, 23, 42, 0.38);
  border: 1px solid rgba(148, 163, 184, 0.12);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.summary-item span {
  color: var(--text-secondary);
}

.summary-item strong {
  font-size: 1.2rem;
}

.experiment-panel {
  margin-top: 0.5rem;
}

.empty-box {
  min-height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.38);
  border: 1px solid rgba(148, 163, 184, 0.12);
}

@media (max-width: 960px) {
  .content-grid,
  .summary-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .admin-dashboard-container {
    padding: 1rem;
  }

  .list-item {
    flex-direction: column;
    align-items: flex-start;
  }

  .item-time {
    white-space: normal;
  }
}
</style>
