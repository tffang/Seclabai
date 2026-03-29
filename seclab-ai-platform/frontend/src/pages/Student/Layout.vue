<template>
  <div class="student-layout">
    <header class="top-nav">
      <div class="nav-left">
        <h1 class="logo">Sec Lab</h1>
      </div>

      <div class="nav-center">
        <el-menu
          :default-active="activeNav"
          class="nav-menu"
          mode="horizontal"
          background-color="transparent"
          text-color="#a1a1aa"
          active-text-color="#409eff"
          :router="true"
          :ellipsis="false"
        >
          <el-menu-item index="/student/dashboard">
            <template #title>
              <span class="menu-text">首页</span>
            </template>
          </el-menu-item>
          <el-menu-item index="/student/courses">
            <template #title>
              <span class="menu-text">课程</span>
            </template>
          </el-menu-item>
          <el-menu-item index="/student/experiments">
            <template #title>
              <span class="menu-text">实验</span>
            </template>
          </el-menu-item>
          <el-menu-item index="/student/community">
            <template #title>
              <span class="menu-text">社区</span>
            </template>
          </el-menu-item>
        </el-menu>
      </div>

      <div class="nav-right">
        <el-button link @click="$router.push('/student/profile')">个人中心</el-button>
        <el-button link @click="$router.push('/student/ai-helper')">AI 助手</el-button>
        <el-button link @click="logout">退出登录</el-button>
      </div>
    </header>

    <main class="main-content">
      <slot />
    </main>

    <footer class="footer">
      <div class="footer-content">
        <div class="footer-logo">Sec Lab</div>
        <div class="footer-info">
          <p>&copy; 2026 Sec Lab. All rights reserved.</p>
          <p>网络安全实验学习平台</p>
        </div>
      </div>
    </footer>

    <AIFloatingChat />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import AIFloatingChat from '../../components/AIFloatingChat.vue'

const route = useRoute()
const router = useRouter()

const activeNav = computed(() => {
  if (route.path.startsWith('/student/course')) return '/student/courses'
  if (route.path.startsWith('/student/experiment')) return '/student/experiments'
  if (route.path.startsWith('/student/community')) return '/student/community'
  return '/student/dashboard'
})

const logout = () => {
  sessionStorage.removeItem('userInfo')
  sessionStorage.removeItem('token')
  sessionStorage.removeItem('isLoggedIn')
  ElMessage.success('退出登录成功')
  router.push('/login')
}
</script>

<style scoped>
.student-layout {
  min-height: 100vh;
  background: transparent;
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
}

.top-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 2rem;
  background: rgba(15, 23, 42, 0.9);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--border-color);
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
}

.logo {
  font-size: 1.5rem;
  font-weight: 700;
  margin: 0;
  background: linear-gradient(135deg, var(--primary-color), var(--secondary-color));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.nav-center {
  flex: 1;
  display: flex;
  justify-content: center;
}

.nav-menu {
  border-bottom: none;
}

.menu-text {
  font-size: 0.95rem;
}

.nav-right {
  display: flex;
  gap: 1rem;
}

.nav-right .el-button {
  font-size: 0.9rem;
  border: none;
}

.main-content {
  flex: 1;
  padding: 2rem;
  max-width: 1400px;
  width: 100%;
  margin: 0 auto;
}

.footer {
  background: rgba(15, 23, 42, 0.9);
  border-top: 1px solid rgba(79, 172, 254, 0.2);
  padding: 2rem 1rem;
  margin-top: 4rem;
}

.footer-content {
  max-width: 1200px;
  margin: 0 auto;
  text-align: center;
}

.footer-logo {
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 1rem;
  background: linear-gradient(135deg, #4facfe 0%, #e052ed 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.footer-info {
  color: rgba(255, 255, 255, 0.7);
  font-size: 0.9rem;
  line-height: 1.6;
}

.footer-info p {
  margin: 0.5rem 0;
}

@media (max-width: 768px) {
  .top-nav {
    padding: 0.8rem 1rem;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .logo {
    font-size: 1.2rem;
  }

  .nav-center {
    display: flex;
    width: 100%;
    order: 3;
  }

  .menu-text {
    font-size: 0.85rem;
  }

  .nav-right .el-button {
    font-size: 0.8rem;
  }

  .main-content {
    padding: 1rem;
  }
}

@media (max-width: 480px) {
  .nav-menu {
    padding: 0;
  }

  .menu-text {
    font-size: 0.8rem;
  }

  .el-menu-item {
    padding: 0 8px !important;
  }
}
</style>
