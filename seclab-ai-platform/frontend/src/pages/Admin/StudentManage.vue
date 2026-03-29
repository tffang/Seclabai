<template>
  <div class="student-manage-container" v-loading="loading">
    <div class="page-header">
      <div>
        <h1 class="page-title">学生管理</h1>
        <p class="page-subtitle">这里展示的是数据库中真实存在的学生记录，不再使用前端假数据。</p>
      </div>
      <el-button type="primary" @click="handleAddStudent">新增学生</el-button>
    </div>

    <div class="operation-area">
      <div class="search-filter">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索学号或姓名"
          clearable
          @keyup.enter="handleSearch"
        />
        <el-input
          v-model="filterMajor"
          placeholder="按专业筛选"
          clearable
          @keyup.enter="handleSearch"
        />
        <el-button type="primary" @click="handleSearch">搜索</el-button>
        <el-button @click="resetSearch">重置</el-button>
      </div>
    </div>

    <div class="student-list">
      <el-table :data="students" stripe border style="width: 100%">
        <el-table-column prop="id" label="ID" width="80" align="center" />
        <el-table-column prop="studentId" label="学号" width="150" align="center" />
        <el-table-column prop="name" label="姓名" width="120" align="center" />
        <el-table-column prop="gender" label="性别" width="100" align="center">
          <template #default="{ row }">
            {{ row.gender || '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="major" label="专业" min-width="180">
          <template #default="{ row }">
            {{ row.major || '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="role" label="角色" width="100" align="center" />
        <el-table-column prop="createTime" label="创建时间" width="180" align="center" />
        <el-table-column label="操作" width="180" align="center" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="handleEditStudent(row)">编辑</el-button>
            <el-button type="danger" link @click="handleDeleteStudent(row)">删除</el-button>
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
        :total="totalStudents"
        @size-change="handleSizeChange"
        @current-change="handleCurrentChange"
      />
    </div>

    <el-dialog
      v-model="dialogVisible"
      :title="isEditMode ? '编辑学生' : '新增学生'"
      width="520px"
      destroy-on-close
    >
      <el-form ref="studentFormRef" :model="studentForm" :rules="studentRules" label-width="84px">
        <el-form-item label="学号" prop="studentId">
          <el-input v-model="studentForm.studentId" maxlength="20" show-word-limit />
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model="studentForm.name" maxlength="50" show-word-limit />
        </el-form-item>
        <el-form-item label="性别" prop="gender">
          <el-select v-model="studentForm.gender" clearable placeholder="请选择性别">
            <el-option label="男" value="男" />
            <el-option label="女" value="女" />
            <el-option label="保密" value="保密" />
          </el-select>
        </el-form-item>
        <el-form-item label="专业" prop="major">
          <el-input v-model="studentForm.major" maxlength="50" show-word-limit />
        </el-form-item>
        <el-form-item v-if="!isEditMode" label="密码" prop="password">
          <el-input v-model="studentForm.password" type="password" show-password maxlength="20" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ isEditMode ? '保存修改' : '创建学生' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { nextTick, reactive, ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { studentApi } from '../../api/student'

const loading = ref(false)
const submitting = ref(false)
const students = ref([])
const totalStudents = ref(0)
const currentPage = ref(1)
const pageSize = ref(10)
const searchKeyword = ref('')
const filterMajor = ref('')

const dialogVisible = ref(false)
const isEditMode = ref(false)
const studentFormRef = ref()

const createEmptyForm = () => ({
  id: null,
  studentId: '',
  name: '',
  gender: '',
  major: '',
  password: ''
})

const studentForm = reactive(createEmptyForm())

const studentRules = {
  studentId: [
    { required: true, message: '请输入学号', trigger: 'blur' }
  ],
  name: [
    { required: true, message: '请输入姓名', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入初始密码', trigger: 'blur' },
    { min: 6, max: 20, message: '密码长度需在 6 到 20 位之间', trigger: 'blur' }
  ]
}

const fillForm = (row = {}) => {
  Object.assign(studentForm, createEmptyForm(), row)
}

const loadStudents = async () => {
  loading.value = true
  try {
    const response = await studentApi.getStudents({
      page: currentPage.value,
      pageSize: pageSize.value,
      keyword: searchKeyword.value.trim(),
      major: filterMajor.value.trim()
    })
    students.value = response.data || []
    totalStudents.value = Number(response.total || 0)
  } catch (error) {
    students.value = []
    totalStudents.value = 0
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  currentPage.value = 1
  loadStudents()
}

const resetSearch = () => {
  searchKeyword.value = ''
  filterMajor.value = ''
  currentPage.value = 1
  loadStudents()
}

const handleSizeChange = (size) => {
  pageSize.value = size
  currentPage.value = 1
  loadStudents()
}

const handleCurrentChange = (page) => {
  currentPage.value = page
  loadStudents()
}

const handleAddStudent = async () => {
  isEditMode.value = false
  fillForm()
  dialogVisible.value = true
  await nextTick()
  studentFormRef.value?.clearValidate()
}

const handleEditStudent = async (row) => {
  isEditMode.value = true
  fillForm({
    id: row.id,
    studentId: row.studentId,
    name: row.name,
    gender: row.gender,
    major: row.major
  })
  dialogVisible.value = true
  await nextTick()
  studentFormRef.value?.clearValidate()
}

const handleDeleteStudent = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除学生“${row.name}”吗？`, '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })

    await studentApi.deleteStudent(row.id)
    ElMessage.success('学生删除成功')

    if (students.value.length === 1 && currentPage.value > 1) {
      currentPage.value -= 1
    }
    loadStudents()
  } catch (error) {
    if (error === 'cancel') {
      return
    }
  }
}

const handleSubmit = async () => {
  if (!studentFormRef.value) {
    return
  }

  try {
    await studentFormRef.value.validate()
    submitting.value = true

    const payload = {
      studentId: studentForm.studentId.trim(),
      name: studentForm.name.trim(),
      gender: studentForm.gender || null,
      major: studentForm.major.trim() || null
    }

    if (isEditMode.value && studentForm.id) {
      await studentApi.updateStudent(studentForm.id, payload)
      ElMessage.success('学生信息已更新')
    } else {
      await studentApi.createStudent({
        ...payload,
        password: studentForm.password
      })
      ElMessage.success('学生创建成功')
      currentPage.value = 1
    }

    dialogVisible.value = false
    loadStudents()
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  loadStudents()
})
</script>

<style scoped>
.student-manage-container {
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
  grid-template-columns: minmax(260px, 1.5fr) minmax(180px, 1fr) auto auto;
  gap: 0.75rem;
}

.student-list {
  margin-bottom: 1.5rem;
}

.pagination {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 960px) {
  .search-filter {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 768px) {
  .student-manage-container {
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
}
</style>
