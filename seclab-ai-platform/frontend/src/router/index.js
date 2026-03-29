import { createRouter, createWebHistory } from 'vue-router'

function normalizeRole(role) {
  return String(role || '').trim().toLowerCase()
}

const routes = [
  {
    path: '/',
    name: 'Welcome',
    component: () => import('../pages/Welcome/Welcome.vue'),
    meta: { requiresAuth: false, title: '欢迎来到网络安全实验平台' }
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('../pages/Access/Login.vue'),
    meta: { requiresAuth: false, title: '登录 - 网络安全实验平台' }
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('../pages/Access/Register.vue'),
    meta: { requiresAuth: false, title: '注册 - 网络安全实验平台' }
  },
  {
    path: '/student',
    name: 'Student',
    redirect: '/student/dashboard',
    meta: { requiresAuth: true, role: 'student' },
    children: [
      {
        path: 'dashboard',
        name: 'StudentDashboard',
        component: () => import('../pages/Student/Dashboard.vue'),
        meta: { title: '学生首页 - 网络安全实验平台' }
      },
      {
        path: 'courses',
        name: 'StudentCourses',
        component: () => import('../pages/Student/CourseList.vue'),
        meta: { title: '我的课程 - 网络安全实验平台' }
      },
      {
        path: 'course/:id',
        name: 'StudentCourseDetail',
        component: () => import('../pages/Student/CourseDetail.vue'),
        meta: { title: '课程详情 - 网络安全实验平台' }
      },
      {
        path: 'experiments',
        name: 'StudentExperiments',
        component: () => import('../pages/Student/ExperimentList.vue'),
        meta: { title: '实验列表 - 网络安全实验平台' }
      },
      {
        path: 'experiment/:id',
        name: 'StudentExperiment',
        component: () => import('../pages/Student/Experiment.vue'),
        meta: { title: '实验页面 - 网络安全实验平台' }
      },
      {
        path: 'profile',
        name: 'StudentProfile',
        component: () => import('../pages/Student/Profile.vue'),
        meta: { title: '个人中心 - 网络安全实验平台' }
      },
      {
        path: 'ranking',
        name: 'StudentRanking',
        component: () => import('../pages/Student/Ranking.vue'),
        meta: { title: '排行榜 - 网络安全实验平台' }
      },
      {
        path: 'community',
        name: 'StudentCommunity',
        component: () => import('../pages/Student/Community.vue'),
        meta: { title: '学习社区 - 网络安全实验平台' }
      },
      {
        path: 'ai-helper',
        name: 'StudentAIHelper',
        component: () => import('../pages/Student/AIHelper.vue'),
        meta: { title: 'AI 助手 - 网络安全实验平台' }
      }
    ]
  },
  {
    path: '/teacher',
    name: 'Teacher',
    redirect: '/teacher/courses',
    meta: { requiresAuth: true, role: 'teacher' },
    children: [
      {
        path: 'courses',
        name: 'TeacherCourseManage',
        component: () => import('../pages/Teacher/CourseManage.vue'),
        meta: { title: '课程管理 - 网络安全实验平台' }
      },
      {
        path: 'experiments',
        name: 'TeacherExperimentManage',
        component: () => import('../pages/Teacher/ExperimentManage.vue'),
        meta: { title: '实验管理 - 网络安全实验平台' }
      },
      {
        path: 'students',
        name: 'TeacherStudentManage',
        component: () => import('../pages/Teacher/StudentManage.vue'),
        meta: { title: '学生管理 - 网络安全实验平台' }
      },
      {
        path: 'profile',
        name: 'TeacherProfile',
        component: () => import('../pages/Teacher/Profile.vue'),
        meta: { title: '个人中心 - 网络安全实验平台' }
      }
    ]
  },
  {
    path: '/admin',
    name: 'Admin',
    component: () => import('../pages/Admin/Layout.vue'),
    redirect: '/admin/dashboard',
    meta: { requiresAuth: true, role: 'admin' },
    children: [
      {
        path: 'dashboard',
        name: 'AdminDashboard',
        component: () => import('../pages/Admin/Dashboard.vue'),
        meta: { title: '管理员首页 - 网络安全实验平台' }
      },
      {
        path: 'students',
        name: 'AdminStudentManage',
        component: () => import('../pages/Admin/StudentManage.vue'),
        meta: { title: '学生管理 - 网络安全实验平台' }
      },
      {
        path: 'courses',
        name: 'AdminCourseManage',
        component: () => import('../pages/Admin/CourseManage.vue'),
        meta: { title: '课程管理 - 网络安全实验平台' }
      },
      {
        path: 'experiments',
        name: 'AdminExperimentManage',
        component: () => import('../pages/Admin/ExperimentManage.vue'),
        meta: { title: '实验管理 - 网络安全实验平台' }
      },
      {
        path: 'profile',
        name: 'AdminProfile',
        component: () => import('../pages/Admin/Profile.vue'),
        meta: { title: '管理员中心 - 网络安全实验平台' }
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('../pages/NotFound.vue'),
    meta: { requiresAuth: false, title: '页面不存在 - 网络安全实验平台' }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }
    return { top: 0 }
  }
})

router.beforeEach((to) => {
  if (to.meta.title) {
    document.title = to.meta.title
  }

  const requiresAuth = to.matched.some((record) => record.meta.requiresAuth)
  if (!requiresAuth) {
    return true
  }

  const userInfoStr = sessionStorage.getItem('userInfo')
  const isLoggedIn = sessionStorage.getItem('isLoggedIn') === 'true'
  if (!userInfoStr || !isLoggedIn) {
    return { name: 'Login', query: { redirect: to.fullPath } }
  }

  let userInfo = null
  try {
    userInfo = JSON.parse(userInfoStr)
  } catch (error) {
    console.error('解析用户信息失败', error)
    sessionStorage.removeItem('userInfo')
    sessionStorage.removeItem('token')
    sessionStorage.removeItem('isLoggedIn')
    return { name: 'Login', query: { redirect: to.fullPath } }
  }

  const userRole = normalizeRole(userInfo?.role)
  if (!userRole) {
    return { name: 'Login', query: { redirect: to.fullPath } }
  }

  const requiredRoleRaw = to.matched.find((record) => record.meta.role)?.meta.role
  const requiredRole = normalizeRole(requiredRoleRaw)
  if (requiredRole && requiredRole !== userRole) {
    switch (userRole) {
      case 'student':
        return { name: 'StudentDashboard' }
      case 'teacher':
        return { name: 'TeacherCourseManage' }
      case 'admin':
        return { name: 'AdminDashboard' }
      default:
        return { name: 'Login' }
    }
  }

  return true
})

export default router
