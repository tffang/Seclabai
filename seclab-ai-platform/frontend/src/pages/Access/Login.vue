<script setup>
import { reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter, useRoute } from 'vue-router'
import { useUserStore } from '../../store/user'
import { getAvatarThemeList } from '../../utils/avatar'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const loginFormRef = ref(null)
const loginLoading = ref(false)

const loginForm = reactive({
  account: '',
  password: '',
  rememberMe: false
})

const defaultAvatars = getAvatarThemeList()

const loginRules = {
  account: [
    { required: true, message: '请输入用户名或学号', trigger: 'blur' },
    { min: 2, max: 30, message: '账号长度应在 2 到 30 个字符', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, max: 30, message: '密码长度应在 6 到 30 个字符', trigger: 'blur' }
  ]
}

function resolveHomePathByRole(role) {
  if (role === 'teacher') return '/teacher/courses'
  if (role === 'admin') return '/admin/dashboard'
  return '/student/dashboard'
}

const handleLogin = async () => {
  if (!loginFormRef.value) return

  try {
    await loginFormRef.value.validate()
    loginLoading.value = true

    const ok = await userStore.login({
      account: loginForm.account,
      password: loginForm.password
    })

    if (!ok) {
      ElMessage.error(userStore.lastError || '登录失败，请检查账号和密码')
      return
    }

    ElMessage.success('登录成功')

    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    if (redirect) {
      router.push(redirect)
      return
    }

    router.push(resolveHomePathByRole(userStore.role))
  } catch (error) {
    ElMessage.error(userStore.lastError || '登录失败，请检查输入信息')
  } finally {
    loginLoading.value = false
  }
}

const handleForgotPassword = () => {
  ElMessage.info('请联系管理员重置密码')
}

const toRegister = () => {
  router.push('/register')
}
</script>

<template>
  <div class="login-container">
    <div class="login-left">
      <div class="logo-container">
        <h1 class="logo">Sec Lab</h1>
        <h2 class="subtitle text-gradient">网络安全实验平台</h2>
        <p class="description">输入用户名或学号即可登录，系统会自动识别角色。</p>
      </div>

      <div class="features">
        <div class="feature-item">
          <div class="feature-icon">课程</div>
          <div class="feature-content">
            <h3 class="feature-title">理论 + 实战</h3>
            <p class="feature-desc">课程、实验、社区、AI 助手一体化学习。</p>
          </div>
        </div>

        <div class="feature-item">
          <div class="feature-icon">数据</div>
          <div class="feature-content">
            <h3 class="feature-title">进度可追踪</h3>
            <p class="feature-desc">学习记录、实验得分与反馈全程留痕。</p>
          </div>
        </div>
      </div>

      <div class="avatar-showcase">
        <p>默认头像</p>
        <div class="avatar-grid">
          <div
            v-for="item in defaultAvatars"
            :key="item.key"
            class="avatar-item"
            :style="{ background: item.bg }"
          >
            {{ item.icon }}
          </div>
        </div>
      </div>
    </div>

    <div class="login-right">
      <div class="login-form-container">
        <div class="login-header">
          <h2 class="login-title">欢迎回来</h2>
          <p class="login-subtitle">请登录继续学习</p>
        </div>

        <el-form
          ref="loginFormRef"
          :model="loginForm"
          :rules="loginRules"
          label-position="top"
          class="login-form"
        >
          <el-form-item label="账号" prop="account">
            <el-input
              v-model="loginForm.account"
              placeholder="请输入用户名或学号"
              size="large"
              class="input-field"
            />
          </el-form-item>

          <el-form-item label="密码" prop="password">
            <el-input
              v-model="loginForm.password"
              type="password"
              show-password
              placeholder="请输入密码"
              size="large"
              class="input-field"
              @keyup.enter="handleLogin"
            />
          </el-form-item>

          <div class="form-options">
            <el-checkbox v-model="loginForm.rememberMe" size="small">记住我</el-checkbox>
            <el-link type="primary" underline="never" @click="handleForgotPassword" size="small">忘记密码?</el-link>
          </div>

          <el-button
            type="primary"
            size="large"
            class="login-button"
            :loading="loginLoading"
            @click="handleLogin"
          >
            登录
          </el-button>

          <div class="register-link">
            <span>还没有账号?</span>
            <el-link type="primary" underline="never" @click="toRegister">立即注册</el-link>
          </div>
        </el-form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-container {
  display: flex;
  min-height: 100vh;
  background: transparent;
}

.login-left {
  flex: 1;
  background: rgba(15, 23, 42, 0.95);
  padding: 4rem;
  color: white;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.login-right {
  width: 420px;
  background: rgba(30, 41, 59, 0.95);
  padding: 2rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.logo-container {
  margin-bottom: 3rem;
}

.logo {
  font-size: 3rem;
  font-weight: 700;
  margin: 0 0 0.5rem;
}

.subtitle {
  font-size: 1.4rem;
  margin: 0 0 1rem;
}

.description {
  color: rgba(255, 255, 255, 0.75);
}

.features {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.avatar-showcase {
  margin-top: 2rem;
}

.avatar-showcase p {
  margin: 0 0 0.6rem;
  color: rgba(255, 255, 255, 0.7);
}

.avatar-grid {
  display: flex;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.avatar-item {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.28);
  font-size: 20px;
}

.feature-item {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
}

.feature-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85rem;
}

.feature-title {
  margin: 0 0 0.4rem;
  font-size: 1rem;
}

.feature-desc {
  margin: 0;
  color: rgba(255, 255, 255, 0.72);
  font-size: 0.9rem;
}

.login-form-container {
  width: 100%;
  max-width: 340px;
}

.login-header {
  text-align: center;
  margin-bottom: 1.5rem;
}

.login-title {
  color: white;
  margin: 0;
  font-size: 1.8rem;
}

.login-subtitle {
  margin-top: 0.5rem;
  color: rgba(255, 255, 255, 0.65);
}

:deep(.el-form-item__label) {
  color: rgba(255, 255, 255, 0.85);
}

.input-field :deep(.el-input__wrapper) {
  background: rgba(255, 255, 255, 0.08);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.16) inset;
}

.input-field :deep(.el-input__inner) {
  color: #fff;
}

.form-options {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 0.3rem 0 1rem;
}

.login-button {
  width: 100%;
  margin-top: 0.5rem;
  height: 44px;
}

.register-link {
  margin-top: 1rem;
  text-align: center;
  color: rgba(255, 255, 255, 0.65);
}

.register-link span {
  margin-right: 0.5rem;
}

@media (max-width: 768px) {
  .login-left {
    display: none;
  }

  .login-right {
    width: 100%;
    min-height: 100vh;
  }
}
</style>
