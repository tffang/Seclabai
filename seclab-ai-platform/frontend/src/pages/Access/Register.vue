<script setup>
import { reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { useUserStore } from '../../store/user'
import { getAvatarThemeList } from '../../utils/avatar'

const router = useRouter()
const userStore = useUserStore()
const registerFormRef = ref(null)
const registerLoading = ref(false)

const registerForm = reactive({
  studentId: '',
  name: '',
  major: '软件工程',
  gender: '男',
  password: '',
  confirmPassword: ''
})

const defaultAvatars = getAvatarThemeList()

const majorOptions = [
  '软件工程',
  '计算机科学与技术',
  '计算机师范',
  '计算机金融',
  '电子信息'
]

const registerRules = {
  studentId: [
    { required: true, message: '请输入学号', trigger: 'blur' },
    { min: 3, max: 20, message: '学号长度应在 3 到 20 个字符', trigger: 'blur' }
  ],
  name: [
    { required: true, message: '请输入姓名', trigger: 'blur' },
    { min: 2, max: 20, message: '姓名长度应在 2 到 20 个字符', trigger: 'blur' }
  ],
  major: [{ required: true, message: '请选择专业', trigger: 'change' }],
  gender: [{ required: true, message: '请选择性别', trigger: 'change' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, max: 30, message: '密码长度应在 6 到 30 个字符', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请确认密码', trigger: 'blur' },
    {
      validator: (rule, value, callback) => {
        if (value !== registerForm.password) {
          callback(new Error('两次输入的密码不一致'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
}

const handleRegister = async () => {
  if (!registerFormRef.value) return

  try {
    await registerFormRef.value.validate()
    registerLoading.value = true

    const ok = await userStore.register(registerForm)
    if (!ok) {
      ElMessage.error(userStore.lastError || '注册失败，请检查输入')
      return
    }

    ElMessage.success('注册成功，请登录')
    router.push('/login')
  } catch (error) {
    ElMessage.error(userStore.lastError || '注册失败，请检查输入')
  } finally {
    registerLoading.value = false
  }
}

const toLogin = () => {
  router.push('/login')
}
</script>

<template>
  <div class="register-container">
    <div class="register-left">
      <h1>Sec Lab</h1>
      <h2>网络安全实验平台</h2>
      <p>创建学生账号，进入课程学习与实验环境。</p>
      <div class="avatar-showcase">
        <p>默认头像预设</p>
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

    <div class="register-right">
      <div class="register-form-container">
        <h2 class="title">账号注册</h2>

        <el-form ref="registerFormRef" :model="registerForm" :rules="registerRules" label-position="top">
          <el-form-item label="学号" prop="studentId">
            <el-input v-model="registerForm.studentId" placeholder="请输入学号" size="large" />
          </el-form-item>

          <el-form-item label="姓名" prop="name">
            <el-input v-model="registerForm.name" placeholder="请输入姓名" size="large" />
          </el-form-item>

          <el-form-item label="专业" prop="major">
            <el-select v-model="registerForm.major" placeholder="请选择专业" size="large" class="full-width">
              <el-option v-for="major in majorOptions" :key="major" :label="major" :value="major" />
            </el-select>
          </el-form-item>

          <el-form-item label="性别" prop="gender">
            <el-radio-group v-model="registerForm.gender">
              <el-radio label="男">男</el-radio>
              <el-radio label="女">女</el-radio>
            </el-radio-group>
          </el-form-item>

          <el-form-item label="密码" prop="password">
            <el-input
              v-model="registerForm.password"
              type="password"
              show-password
              placeholder="请输入密码"
              size="large"
            />
          </el-form-item>

          <el-form-item label="确认密码" prop="confirmPassword">
            <el-input
              v-model="registerForm.confirmPassword"
              type="password"
              show-password
              placeholder="请再次输入密码"
              size="large"
            />
          </el-form-item>

          <el-button type="primary" class="full-width" :loading="registerLoading" @click="handleRegister">
            注册
          </el-button>

          <div class="login-link">
            <span>已有账号?</span>
            <el-link type="primary" underline="never" @click="toLogin">去登录</el-link>
          </div>
        </el-form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.register-container {
  display: flex;
  min-height: 100vh;
}

.register-left {
  flex: 1;
  background: rgba(15, 23, 42, 0.95);
  color: white;
  padding: 4rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.register-left h1 {
  margin: 0;
  font-size: 3rem;
}

.register-left h2 {
  margin: 0.5rem 0 1rem;
}

.register-left p {
  color: rgba(255, 255, 255, 0.7);
}

.avatar-showcase {
  margin-top: 1.8rem;
}

.avatar-showcase p {
  margin: 0 0 0.65rem;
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

.register-right {
  width: 420px;
  background: rgba(30, 41, 59, 0.95);
  padding: 2rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.register-form-container {
  width: 100%;
  max-width: 340px;
}

.title {
  color: white;
  margin: 0 0 1rem;
  text-align: center;
}

:deep(.el-form-item__label) {
  color: rgba(255, 255, 255, 0.85);
}

:deep(.el-input__wrapper),
:deep(.el-select__wrapper) {
  background: rgba(255, 255, 255, 0.08);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.16) inset;
}

:deep(.el-input__inner),
:deep(.el-select__selected-item),
:deep(.el-radio__label) {
  color: #fff;
}

.full-width {
  width: 100%;
}

.login-link {
  margin-top: 1rem;
  text-align: center;
  color: rgba(255, 255, 255, 0.65);
}

.login-link span {
  margin-right: 0.5rem;
}

@media (max-width: 768px) {
  .register-left {
    display: none;
  }

  .register-right {
    width: 100%;
    min-height: 100vh;
  }
}
</style>
