<template>
  <div class="admin-layout">
    <header class="top-nav">
      <div class="nav-left">
        <div class="logo-group" @click="router.push('/admin/dashboard')">
          <h1 class="logo">Sec Lab</h1>
          <span class="admin-badge">管理端</span>
        </div>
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
          <el-menu-item index="/admin/dashboard">
            <template #title>
              <span class="menu-text">概览</span>
            </template>
          </el-menu-item>
          <el-menu-item index="/admin/students">
            <template #title>
              <span class="menu-text">学生管理</span>
            </template>
          </el-menu-item>
          <el-menu-item index="/admin/courses">
            <template #title>
              <span class="menu-text">课程管理</span>
            </template>
          </el-menu-item>
          <el-menu-item index="/admin/experiments">
            <template #title>
              <span class="menu-text">实验管理</span>
            </template>
          </el-menu-item>
        </el-menu>
      </div>

      <div class="nav-right">
        <el-button link @click="router.push('/admin/profile')">管理员中心</el-button>
        <el-button link @click="logout">退出登录</el-button>
      </div>
    </header>

    <main class="main-content">
      <RouterView />
    </main>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { ElMessage } from 'element-plus'
import { RouterView, useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const activeNav = computed(() => {
  if (route.path.startsWith('/admin/students')) {
    return '/admin/students'
  }
  if (route.path.startsWith('/admin/courses')) {
    return '/admin/courses'
  }
  if (route.path.startsWith('/admin/experiments')) {
    return '/admin/experiments'
  }
  return '/admin/dashboard'
})

const logout = () => {
  sessionStorage.removeItem('userInfo')
  sessionStorage.removeItem('token')
  sessionStorage.removeItem('isLoggedIn')
  ElMessage.success('已退出登录')
  router.push('/login')
}
</script>

<style scoped>
.admin-layout {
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

.logo-group {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  cursor: pointer;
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

.admin-badge {
  border-radius: 999px;
  padding: 0.2rem 0.65rem;
  border: 1px solid rgba(64, 158, 255, 0.55);
  color: #dbeafe;
  font-size: 0.75rem;
  background: rgba(59, 130, 246, 0.16);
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
  gap: 0.8rem;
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

