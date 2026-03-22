<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import Layout from './Layout.vue'
import { useUserStore } from '../../store/user'

const router = useRouter()
const userStore = useUserStore()

const loading = ref(false)
const editVisible = ref(false)
const saveLoading = ref(false)

const bio = ref('这个人很懒，还没有编写个人简介')

const editForm = reactive({
  studentId: '',
  name: '',
  gender: '',
  major: ''
})

const passwordForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
})

const displayName = computed(() => userStore.userInfo?.name || '管理员')

const metaItems = computed(() => {
  const info = userStore.userInfo || {}
  return [
    { label: 'UID', value: info.studentId || info.student_id || '-' },
    { label: '角色', value: info.role || '-' },
    { label: '岗位', value: info.major || '-' },
    { label: '性别', value: info.gender || '-' }
  ]
})

const syncEditForm = () => {
  const info = userStore.userInfo || {}
  editForm.studentId = info.studentId || info.student_id || ''
  editForm.name = info.name || ''
  editForm.gender = info.gender || ''
  editForm.major = info.major || ''
  passwordForm.oldPassword = ''
  passwordForm.newPassword = ''
  passwordForm.confirmPassword = ''
}

const loadProfile = async () => {
  loading.value = true
  try {
    const ok = await userStore.fetchCurrentUser()
    if (!ok) {
      ElMessage.error(userStore.lastError || '获取个人资料失败，请重新登录')
      router.push('/login')
      return
    }
    syncEditForm()
  } finally {
    loading.value = false
  }
}

const copyUid = async () => {
  const uid = userStore.userInfo?.studentId || userStore.userInfo?.student_id
  if (!uid) {
    ElMessage.warning('暂无可复制的UID')
    return
  }

  try {
    await navigator.clipboard.writeText(uid)
    ElMessage.success('UID已复制')
  } catch {
    ElMessage.warning('复制失败，请手动复制')
  }
}

const openEdit = () => {
  syncEditForm()
  editVisible.value = true
}

const saveProfile = async () => {
  if (!editForm.studentId || !editForm.name) {
    ElMessage.warning('账号和姓名不能为空')
    return
  }

  const hasPasswordInput = !!(passwordForm.oldPassword || passwordForm.newPassword || passwordForm.confirmPassword)
  if (hasPasswordInput) {
    if (!passwordForm.oldPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
      ElMessage.warning('若要修改密码，请把三个密码项填写完整')
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      ElMessage.warning('两次新密码不一致')
      return
    }
  }

  saveLoading.value = true
  try {
    const profileOk = await userStore.updateUserInfo({
      studentId: editForm.studentId,
      name: editForm.name,
      gender: editForm.gender,
      major: editForm.major
    })

    if (!profileOk) {
      ElMessage.error('资料更新失败，请稍后重试')
      return
    }

    if (hasPasswordInput) {
      const passwordOk = await userStore.changePassword({
        oldPassword: passwordForm.oldPassword,
        newPassword: passwordForm.newPassword
      })
      if (!passwordOk) {
        ElMessage.error('资料已更新，但密码修改失败')
        return
      }
    }

    ElMessage.success(hasPasswordInput ? '资料和密码已更新' : '资料已更新')
    editVisible.value = false
  } finally {
    saveLoading.value = false
  }
}

const logout = () => {
  userStore.logout()
  ElMessage.success('已退出登录')
  router.push('/login')
}

onMounted(loadProfile)
</script>

<template>
  <Layout>
    <div class="profile-page" v-loading="loading">
      <h1 class="page-title">{{ displayName }} 的个人主页</h1>

      <section class="profile-header-card">
        <div class="banner" />
        <div class="profile-meta">
          <div class="avatar">{{ displayName.slice(0, 1) }}</div>
          <div class="identity">
            <h2>{{ displayName }}</h2>
            <p>{{ bio }}</p>
            <div class="identity-grid">
              <div v-for="item in metaItems" :key="item.label" class="identity-item">
                <span class="label">{{ item.label }}</span>
                <span class="value">{{ item.value }}</span>
              </div>
            </div>
          </div>
          <div class="meta-actions">
            <el-button plain type="primary" @click="copyUid">复制UID</el-button>
            <el-button type="primary" @click="openEdit">编辑资料</el-button>
            <el-button @click="logout">退出</el-button>
          </div>
        </div>
      </section>

      <section class="content-grid">
        <div class="left-column">
          <el-card class="panel-card">
            <template #header>
              <div class="panel-title">个人简述</div>
            </template>
            <div class="bio-box">{{ bio }}</div>
          </el-card>

          <el-card class="panel-card">
            <template #header>
              <div class="panel-title">系统动态</div>
            </template>
            <div class="empty-box">暂无系统动态</div>
          </el-card>
        </div>

        <div class="right-column">
          <el-card class="panel-card side-card">
            <template #header>
              <div class="panel-title">管理成就</div>
            </template>
            <div class="empty-box">暂无管理成就</div>
          </el-card>

          <el-card class="panel-card side-card">
            <template #header>
              <div class="panel-title">操作记录</div>
            </template>
            <div class="empty-box small">暂无操作记录</div>
          </el-card>
        </div>
      </section>

      <el-dialog v-model="editVisible" title="编辑资料（含改密码）" width="560px">
        <el-form label-position="top">
          <el-form-item label="账号">
            <el-input v-model="editForm.studentId" />
          </el-form-item>
          <el-form-item label="姓名">
            <el-input v-model="editForm.name" />
          </el-form-item>
          <el-form-item label="性别">
            <el-select v-model="editForm.gender" placeholder="请选择性别">
              <el-option label="男" value="男" />
              <el-option label="女" value="女" />
              <el-option label="保密" value="保密" />
            </el-select>
          </el-form-item>
          <el-form-item label="岗位">
            <el-input v-model="editForm.major" />
          </el-form-item>

          <div class="divider">如需修改密码再填写下面三项</div>

          <el-form-item label="原密码">
            <el-input v-model="passwordForm.oldPassword" type="password" show-password />
          </el-form-item>
          <el-form-item label="新密码">
            <el-input v-model="passwordForm.newPassword" type="password" show-password />
          </el-form-item>
          <el-form-item label="确认新密码">
            <el-input v-model="passwordForm.confirmPassword" type="password" show-password />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="editVisible = false">取消</el-button>
          <el-button type="primary" :loading="saveLoading" @click="saveProfile">保存</el-button>
        </template>
      </el-dialog>
    </div>
  </Layout>
</template>

<style scoped>
.profile-page {
  padding: 8px 0 20px;
  color: var(--text-primary);
}

.page-title {
  margin: 0 0 14px;
  font-size: 30px;
  font-family: 'Trebuchet MS', 'PingFang SC', sans-serif;
}

.profile-header-card {
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(15, 23, 42, 0.62);
  box-shadow: 0 10px 26px rgba(2, 6, 23, 0.35);
}

.banner {
  height: 240px;
  background-image:
    radial-gradient(circle at 78% 30%, rgba(59, 130, 246, 0.28), transparent 34%),
    radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.12) 1px, transparent 0),
    linear-gradient(135deg, #0b1220, #0f172a 46%, #17233a);
  background-size: cover, 24px 24px, cover;
}

.profile-meta {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 16px;
  padding: 16px 18px 18px;
  align-items: start;
}

.avatar {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  border: 4px solid #60a5fa;
  background: #1e3a8a;
  color: #dbeafe;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34px;
  font-weight: 700;
  margin-top: -58px;
}

.identity h2 {
  margin: 0;
  font-size: 30px;
  color: #60a5fa;
}

.identity p {
  margin: 6px 0 10px;
  color: var(--text-tertiary);
}

.identity-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.identity-item {
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 10px;
  padding: 7px 10px;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.identity-item .label {
  color: #94a3b8;
  font-size: 12px;
}

.identity-item .value {
  color: #e2e8f0;
  font-size: 13px;
}

.meta-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.content-grid {
  margin-top: 16px;
  display: grid;
  grid-template-columns: 1.9fr 0.9fr;
  gap: 14px;
}

.left-column,
.right-column {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-card {
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(15, 23, 42, 0.58);
}

.panel-title {
  font-size: 22px;
  color: #e2e8f0;
  font-family: 'Trebuchet MS', 'PingFang SC', sans-serif;
}

.bio-box,
.empty-box {
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(15, 23, 42, 0.35);
  color: #cbd5e1;
  padding: 12px;
  min-height: 64px;
}

.empty-box {
  min-height: 150px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-box.small {
  min-height: 96px;
}

.divider {
  margin: 4px 0 12px;
  color: #94a3b8;
  font-size: 12px;
}

@media (max-width: 1200px) {
  .content-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .profile-meta {
    grid-template-columns: 1fr;
  }

  .avatar {
    margin-top: -54px;
  }

  .meta-actions {
    justify-content: flex-start;
  }

  .identity-grid {
    grid-template-columns: 1fr;
  }
}
</style>
