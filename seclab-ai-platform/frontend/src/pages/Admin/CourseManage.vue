<template>
  <div class="course-manage-container" v-loading="loading">
    <div class="page-header">
      <div>
        <h1 class="page-title">课程管理</h1>
        <p class="page-subtitle">课程信息、PPT 和实验手册都直接走真实后端接口，不再是占位字段。</p>
      </div>
      <el-button type="primary" @click="handleAddCourse">新增课程</el-button>
    </div>

    <div class="operation-area">
      <div class="search-filter">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索课程名称或描述"
          clearable
          @keyup.enter="handleSearch"
        />
        <el-select
          v-model="filterStatus"
          clearable
          placeholder="按状态筛选"
          @change="handleSearch"
        >
          <el-option label="全部状态" value="" />
          <el-option label="已发布" value="published" />
          <el-option label="草稿" value="draft" />
          <el-option label="已下架" value="unpublished" />
        </el-select>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
        <el-button @click="resetSearch">重置</el-button>
      </div>
    </div>

    <div class="course-list">
      <el-table :data="courses" stripe border style="width: 100%">
        <el-table-column prop="id" label="ID" width="80" align="center" />
        <el-table-column prop="title" label="课程名称" min-width="180" />
        <el-table-column label="课程描述" min-width="240">
          <template #default="{ row }">
            <span>{{ row.description || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="授课教师" width="140" align="center">
          <template #default="{ row }">
            <span>{{ row.teacher_name || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusTagType(row.status)">
              {{ getStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="课程资料" width="280" align="center">
          <template #default="{ row }">
            <div class="resource-tags">
              <el-tag size="small" :type="row.ppt_url ? 'success' : 'info'">PPT</el-tag>
              <el-tag size="small" :type="row.manual_url ? 'success' : 'info'">实验手册</el-tag>
            </div>
            <div class="resource-actions">
              <el-button
                v-if="row.ppt_url"
                type="primary"
                link
                @click="downloadResource(row, 'ppt')"
              >
                下载 PPT
              </el-button>
              <el-button
                v-if="row.manual_url"
                type="primary"
                link
                @click="downloadResource(row, 'manual')"
              >
                下载手册
              </el-button>
              <span v-if="!row.ppt_url && !row.manual_url" class="resource-empty">未上传</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="180" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.create_time) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" align="center" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="handleEditCourse(row)">编辑</el-button>
            <el-button type="danger" link @click="handleDeleteCourse(row)">删除</el-button>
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
        :total="totalCourses"
        @size-change="handleSizeChange"
        @current-change="handleCurrentChange"
      />
    </div>

    <el-dialog
      v-model="dialogVisible"
      :title="isEditMode ? '编辑课程' : '新增课程'"
      width="720px"
      destroy-on-close
    >
      <el-form ref="courseFormRef" :model="courseForm" :rules="courseRules" label-width="92px">
        <el-form-item label="课程名称" prop="title">
          <el-input v-model="courseForm.title" maxlength="100" show-word-limit />
        </el-form-item>
        <el-form-item label="课程描述">
          <el-input
            v-model="courseForm.description"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="课程状态" prop="status">
          <el-radio-group v-model="courseForm.status">
            <el-radio label="published">已发布</el-radio>
            <el-radio label="draft">草稿</el-radio>
            <el-radio label="unpublished">已下架</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="课程 PPT">
          <div class="upload-card">
            <div class="upload-info">
              <div class="upload-title">上传真实 PPT 文件</div>
              <div class="upload-meta">
                <span v-if="courseForm.pptUrl">当前已上传：{{ getFileNameFromUrl(courseForm.pptUrl) }}</span>
                <span v-else>当前未上传 PPT</span>
              </div>
              <div v-if="pptFileName" class="selected-file">待上传：{{ pptFileName }}</div>
            </div>
            <div class="upload-actions">
              <el-upload
                :auto-upload="false"
                :show-file-list="false"
                accept=".ppt,.pptx"
                :on-change="handlePptChange"
              >
                <el-button type="primary" plain>选择 PPT</el-button>
              </el-upload>
              <el-button v-if="pptFileName" @click="clearPptFile">清空选择</el-button>
              <el-button v-if="courseForm.pptUrl" link type="primary" @click="openResource(courseForm.pptUrl)">
                查看当前文件
              </el-button>
            </div>
          </div>
        </el-form-item>

        <el-form-item label="实验手册">
          <div class="upload-card">
            <div class="upload-info">
              <div class="upload-title">上传真实实验手册</div>
              <div class="upload-meta">
                <span v-if="courseForm.manualUrl">当前已上传：{{ getFileNameFromUrl(courseForm.manualUrl) }}</span>
                <span v-else>当前未上传实验手册</span>
              </div>
              <div v-if="manualFileName" class="selected-file">待上传：{{ manualFileName }}</div>
            </div>
            <div class="upload-actions">
              <el-upload
                :auto-upload="false"
                :show-file-list="false"
                accept=".pdf,.doc,.docx"
                :on-change="handleManualChange"
              >
                <el-button type="primary" plain>选择手册</el-button>
              </el-upload>
              <el-button v-if="manualFileName" @click="clearManualFile">清空选择</el-button>
              <el-button v-if="courseForm.manualUrl" link type="primary" @click="openResource(courseForm.manualUrl)">
                查看当前文件
              </el-button>
            </div>
          </div>
        </el-form-item>

        <div class="upload-hint">
          新增课程时可以先选择文件，保存课程后会自动上传；编辑课程时也可以直接替换已有文件。
        </div>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ isEditMode ? '保存修改' : '创建课程' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { nextTick, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  createCourse,
  deleteCourse,
  downloadCourseResource,
  listCourses,
  updateCourse,
  uploadCourseManual,
  uploadCoursePpt
} from '../../api/course'

const loading = ref(false)
const submitting = ref(false)
const courses = ref([])
const totalCourses = ref(0)
const currentPage = ref(1)
const pageSize = ref(10)
const searchKeyword = ref('')
const filterStatus = ref('')

const dialogVisible = ref(false)
const isEditMode = ref(false)
const courseFormRef = ref()

const pptFile = ref(null)
const manualFile = ref(null)
const pptFileName = ref('')
const manualFileName = ref('')

const createEmptyForm = () => ({
  id: null,
  title: '',
  description: '',
  status: 'published',
  pptUrl: '',
  manualUrl: ''
})

const courseForm = reactive(createEmptyForm())

const courseRules = {
  title: [{ required: true, message: '请输入课程名称', trigger: 'blur' }]
}

const STATUS_LABEL_MAP = {
  published: '已发布',
  draft: '草稿',
  unpublished: '已下架'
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

const getStatusLabel = (status) => STATUS_LABEL_MAP[status] || status || '-'

const getStatusTagType = (status) => {
  if (status === 'published') {
    return 'success'
  }
  if (status === 'draft') {
    return 'warning'
  }
  return 'info'
}

const normalizeCourse = (item = {}) => ({
  ...item,
  title: item.title || item.name || '',
  description: item.description || '',
  status: item.status || 'draft',
  teacher_name: item.teacher_name || '',
  ppt_url: item.ppt_url || item.pptUrl || '',
  manual_url: item.manual_url || item.manualUrl || '',
  create_time: item.create_time || item.createTime || ''
})

const resetUploadState = () => {
  pptFile.value = null
  manualFile.value = null
  pptFileName.value = ''
  manualFileName.value = ''
}

const fillForm = (row = {}) => {
  resetUploadState()
  Object.assign(courseForm, createEmptyForm(), {
    id: row.id ?? null,
    title: row.title || '',
    description: row.description || '',
    status: row.status || 'published',
    pptUrl: row.ppt_url || '',
    manualUrl: row.manual_url || ''
  })
}

const getFileNameFromUrl = (url) => {
  if (!url) {
    return ''
  }

  try {
    const pathname = new URL(url).pathname
    return decodeURIComponent(pathname.split('/').pop() || url)
  } catch {
    const normalized = String(url).split('?')[0]
    return decodeURIComponent(normalized.split('/').pop() || normalized)
  }
}

const openResource = (url) => {
  if (!url) {
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

const downloadResource = async (row, type) => {
  await downloadCourseResource(row.id, type, row.title)
}

const handlePptChange = (uploadFile) => {
  pptFile.value = uploadFile.raw || null
  pptFileName.value = uploadFile.name || ''
}

const handleManualChange = (uploadFile) => {
  manualFile.value = uploadFile.raw || null
  manualFileName.value = uploadFile.name || ''
}

const clearPptFile = () => {
  pptFile.value = null
  pptFileName.value = ''
}

const clearManualFile = () => {
  manualFile.value = null
  manualFileName.value = ''
}

const loadCourses = async () => {
  loading.value = true
  try {
    const response = await listCourses({
      page: currentPage.value,
      pageSize: pageSize.value,
      keyword: searchKeyword.value.trim(),
      status: filterStatus.value
    })

    courses.value = Array.isArray(response.data) ? response.data.map(normalizeCourse) : []
    totalCourses.value = Number(response.total || 0)
  } catch (error) {
    courses.value = []
    totalCourses.value = 0
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  currentPage.value = 1
  loadCourses()
}

const resetSearch = () => {
  searchKeyword.value = ''
  filterStatus.value = ''
  currentPage.value = 1
  loadCourses()
}

const handleSizeChange = (size) => {
  pageSize.value = size
  currentPage.value = 1
  loadCourses()
}

const handleCurrentChange = (page) => {
  currentPage.value = page
  loadCourses()
}

const handleAddCourse = async () => {
  isEditMode.value = false
  fillForm()
  dialogVisible.value = true
  await nextTick()
  courseFormRef.value?.clearValidate()
}

const handleEditCourse = async (row) => {
  isEditMode.value = true
  fillForm(row)
  dialogVisible.value = true
  await nextTick()
  courseFormRef.value?.clearValidate()
}

const handleDeleteCourse = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除课程“${row.title}”吗？`, '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })

    await deleteCourse(row.id)
    ElMessage.success('课程删除成功')

    if (courses.value.length === 1 && currentPage.value > 1) {
      currentPage.value -= 1
    }
    loadCourses()
  } catch (error) {
    if (error === 'cancel') {
      return
    }
  }
}

const handleSubmit = async () => {
  if (!courseFormRef.value) {
    return
  }

  let courseId = courseForm.id
  let savedBaseInfo = false

  try {
    await courseFormRef.value.validate()
    submitting.value = true

    const payload = {
      title: courseForm.title.trim(),
      description: courseForm.description.trim() || null,
      status: courseForm.status
    }

    if (isEditMode.value && courseForm.id) {
      const response = await updateCourse(courseForm.id, payload)
      courseId = response?.data?.id || courseForm.id
      savedBaseInfo = true
    } else {
      const response = await createCourse(payload)
      courseId = response?.data?.id
      savedBaseInfo = true
      currentPage.value = 1
    }

    const uploadedLabels = []

    if (pptFile.value && courseId) {
      await uploadCoursePpt(courseId, pptFile.value)
      uploadedLabels.push('PPT')
    }

    if (manualFile.value && courseId) {
      await uploadCourseManual(courseId, manualFile.value)
      uploadedLabels.push('实验手册')
    }

    if (uploadedLabels.length > 0) {
      ElMessage.success(
        `${isEditMode.value ? '课程已更新' : '课程已创建'}，并已上传${uploadedLabels.join('、')}`
      )
    } else {
      ElMessage.success(isEditMode.value ? '课程已更新' : '课程创建成功')
    }

    dialogVisible.value = false
    await loadCourses()
  } catch (error) {
    if (savedBaseInfo) {
      ElMessage.warning('课程基本信息已保存，但文件上传未全部完成，请重新打开编辑框继续上传')
    }
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  loadCourses()
})
</script>

<style scoped>
.course-manage-container {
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
  grid-template-columns: minmax(280px, 1.8fr) minmax(180px, 1fr) auto auto;
  gap: 0.75rem;
}

.course-list {
  margin-bottom: 1.5rem;
}

.resource-tags {
  display: flex;
  justify-content: center;
  gap: 0.35rem;
  flex-wrap: wrap;
  margin-bottom: 0.35rem;
}

.resource-actions {
  display: flex;
  justify-content: center;
  gap: 0.25rem;
  flex-wrap: wrap;
}

.resource-empty {
  color: var(--text-secondary);
  font-size: 0.85rem;
}

.pagination {
  display: flex;
  justify-content: flex-end;
}

.upload-card {
  width: 100%;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(15, 23, 42, 0.46);
  padding: 0.95rem 1rem;
}

.upload-info {
  margin-bottom: 0.8rem;
}

.upload-title {
  font-weight: 600;
  margin-bottom: 0.3rem;
}

.upload-meta,
.selected-file,
.upload-hint {
  color: var(--text-secondary);
  font-size: 0.92rem;
}

.selected-file {
  margin-top: 0.35rem;
  color: #93c5fd;
}

.upload-actions {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  align-items: center;
}

.upload-hint {
  margin-top: 0.35rem;
  padding-left: 92px;
}

@media (max-width: 960px) {
  .search-filter {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 768px) {
  .course-manage-container {
    padding: 1rem;
  }

  .page-header {
    flex-direction: column;
    align-items: stretch;
  }

  .search-filter {
    grid-template-columns: 1fr;
  }

  .pagination {
    justify-content: center;
  }

  .upload-hint {
    padding-left: 0;
  }
}
</style>
