<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import Layout from './Layout.vue'
import { useUserStore } from '../../store/user'
import { communityApi } from '../../api/community'
import { learningRecordApi } from '../../api/learning-record'
import { getAvatarThemeBySeed } from '../../utils/avatar'

const router = useRouter()
const userStore = useUserStore()

const loading = ref(false)
const editVisible = ref(false)
const saveLoading = ref(false)
const loadingPosts = ref(false)
const loadingLearningRecords = ref(false)
const myPosts = ref([])
const learningRecords = ref([])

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

const displayName = computed(() => userStore.userInfo?.name || '')
const pageTitle = computed(() => (displayName.value ? `${displayName.value} 的个人主页` : '个人主页'))
const avatarTheme = computed(() => {
  const info = userStore.userInfo || {}
  const seed = info.studentId || info.student_id || info.id || info.name || 'guest'
  return getAvatarThemeBySeed(seed)
})

const basicLine = computed(() => {
  const info = userStore.userInfo || {}
  const items = [info.gender, info.major].filter(Boolean)
  return items.join(' ')
})

const postCountText = computed(() => `${myPosts.value.length} 条帖子`)
const learningRecordCountText = computed(() => `${learningRecords.value.length} 条学习记录`)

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
    await Promise.all([loadMyPosts(), loadLearningRecords()])
  } finally {
    loading.value = false
  }
}

const formatDate = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const toExcerpt = (content) => {
  if (!content) return '（无正文）'
  return content.length > 88 ? `${content.slice(0, 88)}...` : content
}

const loadMyPosts = async () => {
  loadingPosts.value = true
  try {
    const payload = await communityApi.getPosts({
      mine: 1,
      page: 1,
      pageSize: 20
    })
    myPosts.value = payload?.data || []
  } catch (error) {
    myPosts.value = []
    ElMessage.error(error?.response?.data?.message || '获取个人帖子失败')
  } finally {
    loadingPosts.value = false
  }
}

const loadLearningRecords = async () => {
  loadingLearningRecords.value = true
  try {
    const payload = await learningRecordApi.getMyCourseRecords()
    learningRecords.value = payload?.data || []
  } catch (error) {
    learningRecords.value = []
    ElMessage.error(error?.response?.data?.message || '获取学习记录失败')
  } finally {
    loadingLearningRecords.value = false
  }
}

const openCourseByRecord = (record) => {
  if (!record?.course_id) return
  router.push(`/student/course/${record.course_id}`)
}


const openPostInCommunity = (postId) => {
  if (!postId) return
  router.push({
    name: 'StudentCommunity',
    query: { postId: String(postId) }
  })
}

const openEdit = () => {
  syncEditForm()
  editVisible.value = true
}

const saveProfile = async () => {
  if (!editForm.studentId || !editForm.name) {
    ElMessage.warning('学号和姓名不能为空')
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
      <h1 class="page-title">{{ pageTitle }}</h1>

      <section class="profile-header-card">
        <div class="banner" />
        <div class="profile-meta">
          <div class="avatar" :style="{ background: avatarTheme.bg }">{{ avatarTheme.icon }}</div>
          <div class="identity">
            <h2 v-if="displayName">{{ displayName }}</h2>
            <div v-if="basicLine" class="identity-line">{{ basicLine }}</div>
          </div>
          <div class="meta-actions">
            <el-button type="primary" @click="openEdit">编辑资料</el-button>
            <el-button @click="logout">退出</el-button>
          </div>
        </div>
      </section>

      <section class="content-grid">
        <div class="left-column">
          <el-card class="panel-card">
            <template #header>
              <div class="panel-title">ta 的帖子</div>
              <div class="panel-sub">{{ postCountText }}</div>
            </template>
            <div class="post-list" v-loading="loadingPosts">
              <div v-if="myPosts.length === 0" class="empty-box">ta 还没有发过帖子哦</div>
              <article
                v-for="post in myPosts"
                :key="post.id"
                class="post-item"
                @click="openPostInCommunity(post.id)"
              >
                <div class="post-top">
                  <h4>{{ post.title }}</h4>
                  <span class="post-link-tip">查看详情</span>
                </div>
                <p class="post-excerpt">{{ toExcerpt(post.content) }}</p>
                <div class="post-meta">
                  <span>{{ formatDate(post.create_time) }}</span>
                  <span>点赞 {{ post.like_count || 0 }}</span>
                  <span>评论 {{ post.comment_count || 0 }}</span>
                </div>
              </article>
            </div>
          </el-card>
        </div>

        <div class="right-column">
          <el-card class="panel-card side-card">
            <template #header>
              <div class="panel-title">用户成就</div>
            </template>
            <div class="empty-box">暂无成就。现在就去解锁吧！</div>
          </el-card>

          <el-card class="panel-card side-card">
            <template #header>
              <div class="panel-title">学习记录</div>
              <div class="panel-sub">{{ learningRecordCountText }}</div>
            </template>
            <div class="record-list" v-loading="loadingLearningRecords">
              <div v-if="learningRecords.length === 0" class="empty-box small">暂无学习记录</div>
              <article
                v-for="record in learningRecords"
                :key="record.id"
                class="record-item"
                @click="openCourseByRecord(record)"
              >
                <div class="record-top">
                  <h4>{{ record.course_title || `课程 #${record.course_id}` }}</h4>
                  <span class="record-status">{{ Number(record.finish_status) === 1 ? '已完成' : '进行中' }}</span>
                </div>
                <div class="record-meta">
                  <span>进度 {{ Number(record.progress || 0) }}%</span>
                  <span>最近学习 {{ formatDate(record.update_time) }}</span>
                </div>
                <el-progress
                  :percentage="Math.max(0, Math.min(100, Number(record.progress || 0)))"
                  :show-text="false"
                  :stroke-width="6"
                  color="#60a5fa"
                />
              </article>
            </div>
          </el-card>
        </div>
      </section>

      <el-dialog v-model="editVisible" title="编辑资料（含改密码）" width="560px">
        <el-form label-position="top">
          <el-form-item label="学号">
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
          <el-form-item label="专业">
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
  color: #dbeafe;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  font-weight: 700;
  margin-top: -58px;
}

.identity h2 {
  margin: 0;
  font-size: 30px;
  color: #60a5fa;
}

.identity-line {
  color: #cbd5e1;
  font-size: 14px;
  letter-spacing: 0.2px;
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

.panel-sub {
  margin-top: 4px;
  color: #94a3b8;
  font-size: 13px;
}

.post-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.post-item {
  border-radius: 10px;
  border: 1px solid rgba(96, 165, 250, 0.35);
  background: rgba(15, 23, 42, 0.35);
  padding: 10px 12px;
  cursor: pointer;
  transition: border-color 0.2s ease, transform 0.2s ease;
}

.post-item:hover {
  border-color: rgba(96, 165, 250, 0.72);
  transform: translateY(-1px);
}

.post-item h4 {
  margin: 0;
  color: #e2e8f0;
  font-size: 17px;
}

.post-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.post-link-tip {
  color: #93c5fd;
  font-size: 12px;
}

.post-excerpt {
  margin: 8px 0 0;
  color: #cbd5e1;
  line-height: 1.5;
}

.post-meta {
  margin-top: 8px;
  display: flex;
  gap: 12px;
  color: #94a3b8;
  font-size: 13px;
}

.record-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.record-item {
  border-radius: 10px;
  border: 1px solid rgba(96, 165, 250, 0.35);
  background: rgba(15, 23, 42, 0.35);
  padding: 10px 12px;
  cursor: pointer;
  transition: border-color 0.2s ease, transform 0.2s ease;
}

.record-item:hover {
  border-color: rgba(96, 165, 250, 0.72);
  transform: translateY(-1px);
}

.record-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.record-top h4 {
  margin: 0;
  color: #e2e8f0;
  font-size: 15px;
}

.record-status {
  color: #93c5fd;
  font-size: 12px;
}

.record-meta {
  margin: 6px 0 8px;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: #94a3b8;
  font-size: 12px;
}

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
}
</style>

