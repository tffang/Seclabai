<template>
  <div class="experiment-manage-container" v-loading="loading">
    <div class="page-header">
      <div>
        <h1 class="page-title">实验管理</h1>
        <p class="page-subtitle">这里直接读取数据库中的真实实验记录，目前已能展示你本地已有的 14 个实验。</p>
      </div>
      <el-button type="primary" @click="handleAddExperiment">新增实验</el-button>
    </div>

    <div class="operation-area">
      <div class="search-filter">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索实验标题、Lab Key 或描述"
          clearable
          @keyup.enter="handleSearch"
        />
        <el-select
          v-model="filterCourseId"
          clearable
          placeholder="按课程筛选"
          @change="handleSearch"
        >
          <el-option label="全部课程" value="" />
          <el-option
            v-for="course in courses"
            :key="course.id"
            :label="course.title"
            :value="course.id"
          />
        </el-select>
        <el-select
          v-model="filterDifficulty"
          clearable
          placeholder="按难度筛选"
          @change="handleSearch"
        >
          <el-option label="全部难度" value="" />
          <el-option label="简单" value="easy" />
          <el-option label="中等" value="medium" />
          <el-option label="困难" value="hard" />
        </el-select>
        <el-select
          v-model="filterStatus"
          clearable
          placeholder="按状态筛选"
          @change="handleSearch"
        >
          <el-option label="全部状态" value="" />
          <el-option label="已发布" value="published" />
          <el-option label="草稿" value="draft" />
          <el-option label="手动" value="manual" />
        </el-select>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
        <el-button @click="resetSearch">重置</el-button>
      </div>
    </div>

    <div class="experiment-list">
      <el-table :data="pagedExperiments" stripe border style="width: 100%">
        <el-table-column prop="id" label="ID" width="80" align="center" />
        <el-table-column prop="title" label="实验名称" min-width="180" />
        <el-table-column prop="lab_key" label="Lab Key" min-width="180" />
        <el-table-column label="所属课程" width="180" align="center">
          <template #default="{ row }">
            {{ row.course_title || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="难度" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="getDifficultyTagType(row.difficulty)">
              {{ getDifficultyLabel(row.difficulty) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusTagType(row.lab_status)">
              {{ getStatusLabel(row.lab_status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="score" label="分值" width="90" align="center" />
        <el-table-column label="入口端口" width="100" align="center">
          <template #default="{ row }">
            {{ row.host_port ?? '-' }}
          </template>
        </el-table-column>
        <el-table-column label="Manifest" min-width="220">
          <template #default="{ row }">
            <span class="path-text">{{ row.manifest_path || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="180" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.create_time) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" align="center" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="handleEditExperiment(row)">编辑</el-button>
            <el-button type="danger" link @click="handleDeleteExperiment(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="pagination">
      <el-pagination
        :current-page="currentPage"
        :page-size="pageSize"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        :total="totalExperiments"
        @size-change="handleSizeChange"
        @current-change="handleCurrentChange"
      />
    </div>

    <el-dialog
      v-model="dialogVisible"
      :title="isEditMode ? '编辑实验' : '新增实验'"
      width="720px"
      destroy-on-close
    >
      <el-form
        ref="experimentFormRef"
        :model="experimentForm"
        :rules="experimentRules"
        label-width="96px"
      >
        <div class="form-grid">
          <el-form-item label="实验名称" prop="title">
            <el-input v-model="experimentForm.title" maxlength="100" show-word-limit />
          </el-form-item>
          <el-form-item label="Lab Key" prop="labKey">
            <el-input v-model="experimentForm.labKey" maxlength="64" show-word-limit />
          </el-form-item>
          <el-form-item label="所属课程">
            <el-select v-model="experimentForm.courseId" clearable placeholder="未关联课程">
              <el-option
                v-for="course in courses"
                :key="course.id"
                :label="course.title"
                :value="course.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="实验状态" prop="labStatus">
            <el-select v-model="experimentForm.labStatus">
              <el-option label="已发布" value="published" />
              <el-option label="草稿" value="draft" />
              <el-option label="手动" value="manual" />
            </el-select>
          </el-form-item>
          <el-form-item label="实验难度" prop="difficulty">
            <el-select v-model="experimentForm.difficulty">
              <el-option label="简单" value="easy" />
              <el-option label="中等" value="medium" />
              <el-option label="困难" value="hard" />
            </el-select>
          </el-form-item>
          <el-form-item label="实验分值" prop="score">
            <el-input-number v-model="experimentForm.score" :min="0" :max="1000" />
          </el-form-item>
          <el-form-item label="入口端口">
            <el-input-number v-model="experimentForm.hostPort" :min="1" :max="65535" controls-position="right" />
          </el-form-item>
          <el-form-item label="入口路径">
            <el-input v-model="experimentForm.entryPath" maxlength="255" />
          </el-form-item>
          <el-form-item label="Compose 路径">
            <el-input v-model="experimentForm.composePath" maxlength="255" />
          </el-form-item>
          <el-form-item label="Manifest 路径">
            <el-input v-model="experimentForm.manifestPath" maxlength="255" />
          </el-form-item>
          <el-form-item label="Flag">
            <el-input v-model="experimentForm.flag" maxlength="100" />
          </el-form-item>
        </div>
        <el-form-item label="实验描述">
          <el-input
            v-model="experimentForm.description"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ isEditMode ? '保存修改' : '创建实验' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listCourses } from '../../api/course'
import { experimentApi } from '../../api/experiment'

const loading = ref(false)
const submitting = ref(false)
const currentPage = ref(1)
const pageSize = ref(10)
const searchKeyword = ref('')
const filterCourseId = ref('')
const filterDifficulty = ref('')
const filterStatus = ref('')

const experiments = ref([])
const courses = ref([])

const dialogVisible = ref(false)
const isEditMode = ref(false)
const experimentFormRef = ref()

const createEmptyForm = () => ({
  id: null,
  title: '',
  labKey: '',
  description: '',
  difficulty: 'easy',
  labStatus: 'published',
  score: 100,
  courseId: '',
  hostPort: null,
  entryPath: '/',
  composePath: '',
  manifestPath: '',
  flag: ''
})

const experimentForm = reactive(createEmptyForm())

const experimentRules = {
  title: [{ required: true, message: '请输入实验名称', trigger: 'blur' }],
  labKey: [{ required: true, message: '请输入 Lab Key', trigger: 'blur' }],
  difficulty: [{ required: true, message: '请选择实验难度', trigger: 'change' }],
  labStatus: [{ required: true, message: '请选择实验状态', trigger: 'change' }]
}

const DIFFICULTY_LABEL_MAP = {
  easy: '简单',
  medium: '中等',
  hard: '困难'
}

const STATUS_LABEL_MAP = {
  published: '已发布',
  draft: '草稿',
  manual: '手动'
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

const getStatusLabel = (status) => STATUS_LABEL_MAP[status] || status || '-'

const getStatusTagType = (status) => {
  if (status === 'published') {
    return 'success'
  }
  if (status === 'draft') {
    return 'warning'
  }
  if (status === 'manual') {
    return 'info'
  }
  return ''
}

const normalizeExperiment = (item = {}) => ({
  ...item,
  title: item.title || '',
  lab_key: item.lab_key || '',
  description: item.description || '',
  difficulty: item.difficulty || '',
  lab_status: item.lab_status || 'manual',
  score: Number(item.score || 0),
  course_id: item.course_id ?? null,
  course_title: item.course_title || '',
  host_port: item.host_port ?? null,
  entry_path: item.entry_path || '/',
  compose_path: item.compose_path || '',
  manifest_path: item.manifest_path || '',
  create_time: item.create_time || ''
})

const filteredExperiments = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase()

  return experiments.value.filter((item) => {
    if (keyword) {
      const text = `${item.title} ${item.lab_key} ${item.description}`.toLowerCase()
      if (!text.includes(keyword)) {
        return false
      }
    }

    if (filterCourseId.value !== '' && Number(item.course_id || 0) !== Number(filterCourseId.value)) {
      return false
    }

    if (filterDifficulty.value && item.difficulty !== filterDifficulty.value) {
      return false
    }

    if (filterStatus.value && item.lab_status !== filterStatus.value) {
      return false
    }

    return true
  })
})

const totalExperiments = computed(() => filteredExperiments.value.length)

const pagedExperiments = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredExperiments.value.slice(start, start + pageSize.value)
})

watch(totalExperiments, (total) => {
  const pageCount = Math.max(1, Math.ceil(total / pageSize.value))
  if (currentPage.value > pageCount) {
    currentPage.value = pageCount
  }
})

const fillForm = (row = {}) => {
  Object.assign(experimentForm, createEmptyForm(), {
    id: row.id ?? null,
    title: row.title || '',
    labKey: row.lab_key || '',
    description: row.description || '',
    difficulty: row.difficulty || 'easy',
    labStatus: row.lab_status || 'published',
    score: Number(row.score || 0),
    courseId: row.course_id ?? '',
    hostPort: row.host_port ?? null,
    entryPath: row.entry_path || '/',
    composePath: row.compose_path || '',
    manifestPath: row.manifest_path || '',
    flag: row.flag || ''
  })
}

const loadPageData = async () => {
  loading.value = true
  try {
    const [experimentResponse, courseResponse] = await Promise.all([
      experimentApi.getExperiments(),
      listCourses({ page: 1, pageSize: 500 })
    ])

    experiments.value = Array.isArray(experimentResponse.data)
      ? experimentResponse.data.map(normalizeExperiment)
      : []

    courses.value = Array.isArray(courseResponse.data)
      ? courseResponse.data.map((item) => ({
          id: item.id,
          title: item.title || item.name || `课程 ${item.id}`
        }))
      : []
  } catch (error) {
    experiments.value = []
    courses.value = []
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  currentPage.value = 1
}

const resetSearch = () => {
  searchKeyword.value = ''
  filterCourseId.value = ''
  filterDifficulty.value = ''
  filterStatus.value = ''
  currentPage.value = 1
}

const handleSizeChange = (size) => {
  pageSize.value = size
  currentPage.value = 1
}

const handleCurrentChange = (page) => {
  currentPage.value = page
}

const handleAddExperiment = async () => {
  isEditMode.value = false
  fillForm()
  dialogVisible.value = true
  await nextTick()
  experimentFormRef.value?.clearValidate()
}

const handleEditExperiment = async (row) => {
  isEditMode.value = true
  fillForm(row)
  dialogVisible.value = true
  await nextTick()
  experimentFormRef.value?.clearValidate()
}

const handleDeleteExperiment = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除实验“${row.title}”吗？`, '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })

    await experimentApi.deleteExperiment(row.id)
    ElMessage.success('实验删除成功')
    await loadPageData()
  } catch (error) {
    if (error === 'cancel') {
      return
    }
  }
}

const handleSubmit = async () => {
  if (!experimentFormRef.value) {
    return
  }

  try {
    await experimentFormRef.value.validate()
    submitting.value = true

    const payload = {
      title: experimentForm.title.trim(),
      lab_key: experimentForm.labKey.trim(),
      description: experimentForm.description.trim() || null,
      difficulty: experimentForm.difficulty,
      lab_status: experimentForm.labStatus,
      score: Number(experimentForm.score || 0),
      course_id: experimentForm.courseId || null,
      host_port: experimentForm.hostPort || null,
      entry_path: experimentForm.entryPath.trim() || '/',
      compose_path: experimentForm.composePath.trim() || null,
      manifest_path: experimentForm.manifestPath.trim() || null,
      flag: experimentForm.flag.trim() || null
    }

    if (isEditMode.value && experimentForm.id) {
      await experimentApi.updateExperiment(experimentForm.id, payload)
      ElMessage.success('实验已更新')
    } else {
      await experimentApi.createExperiment(payload)
      ElMessage.success('实验创建成功')
    }

    dialogVisible.value = false
    await loadPageData()
    currentPage.value = 1
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  loadPageData()
})
</script>

<style scoped>
.experiment-manage-container {
  background: rgba(15, 23, 42, 0.72);
  border-radius: 12px;
  padding: 2rem;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.16);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 1.5rem;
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

.operation-area {
  margin-bottom: 1.5rem;
}

.search-filter {
  display: grid;
  grid-template-columns: minmax(260px, 1.6fr) repeat(3, minmax(150px, 1fr)) auto auto;
  gap: 0.75rem;
}

.experiment-list {
  margin-bottom: 1.5rem;
}

.path-text {
  word-break: break-all;
}

.pagination {
  display: flex;
  justify-content: flex-end;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 1rem;
}

@media (max-width: 1200px) {
  .search-filter {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .experiment-manage-container {
    padding: 1rem;
  }

  .page-header {
    flex-direction: column;
    align-items: stretch;
  }

  .search-filter,
  .form-grid {
    grid-template-columns: 1fr;
  }

  .pagination {
    justify-content: center;
  }
}
</style>
