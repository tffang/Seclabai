import { defineStore } from 'pinia'
import { userApi } from '../api/user'

export const useUserStore = defineStore('user', {
  // 状态定义
  state: () => ({
    // 用户基本信息
    userInfo: null,
    // 登录状态
    isLoggedIn: false,
    // 角色信息
    role: '',
    // 学习统计数据
    learningStats: {
      completedCourses: 0,
      totalScore: 0,
      ranking: 0,
      consecutiveDays: 0
    },
    // 学习历史记录
    learningHistory: [],
    // 收藏的课程
    favoriteCourses: [],
    // 学习进度
    learningProgress: [],
    // 通知中心
    notifications: [],
    // 系统设置
    settings: {
      emailNotifications: true,
      darkMode: false,
      language: 'zh-CN'
    },
    // 加载状态
    loading: false,
    // 最近一次请求错误信息（用于登录/注册提示）
    lastError: ''
  }),
  
  // Getters
  getters: {
    // 获取用户信息
    getUserInfo: (state) => state.userInfo,
    
    // 获取登录状态
    getLoginStatus: (state) => state.isLoggedIn,
    
    // 获取角色信息
    getRole: (state) => state.role,
    
    // 获取学习统计
    getLearningStats: (state) => state.learningStats,
    
    // 获取加载状态
    getLoading: (state) => state.loading,
    
    // 是否为学生
    isStudent: (state) => state.role === 'student',
    
    // 是否为教师
    isTeacher: (state) => state.role === 'teacher',
    
    // 是否为管理员
    isAdmin: (state) => state.role === 'admin',
    
    // 获取学习历史记录
    getLearningHistory: (state) => state.learningHistory,
    
    // 获取收藏的课程
    getFavoriteCourses: (state) => state.favoriteCourses,
    
    // 获取学习进度
    getLearningProgress: (state) => state.learningProgress,
    
    // 获取通知中心
    getNotifications: (state) => state.notifications,
    
    // 获取系统设置
    getSettings: (state) => state.settings
  },
  
  // Actions
  actions: {
    normalizeUserInfo(user) {
      if (!user) return null
      return {
        ...user,
        studentId: user.studentId || user.student_id || '',
        student_id: user.student_id || user.studentId || '',
        major: user.major || ''
      }
    },

    // 设置加载状态
    setLoading(status) {
      this.loading = status
    },
    
    // 登录
    async login(credentials) {
      try {
        this.setLoading(true)
        this.lastError = ''

        const loginData = {
          account: credentials?.account || credentials?.username || credentials?.studentId || credentials?.student_id || '',
          password: credentials?.password || ''
        }
        
        // 调用真实API
        const response = await userApi.login(loginData)
        const payload = response?.data ? response.data : response

        // 兼容后端两种返回格式:
        // 1) { success: true, data: { user, token } }
        // 2) { user, token }
        const user = this.normalizeUserInfo(payload?.user || payload?.data?.user)
        const token = payload?.token || payload?.data?.token

        if (!user || !token) {
          throw new Error(payload?.message || '登录响应格式不正确')
        }
        
        // 更新状态
        this.userInfo = user
        this.isLoggedIn = true
        this.role = user.role
        
        // 保存到本地存储
        localStorage.setItem('userInfo', JSON.stringify(user))
        localStorage.setItem('token', token)
        localStorage.setItem('isLoggedIn', 'true')
        
        return true
      } catch (error) {
        console.error('登录失败', error)
        this.lastError = error?.response?.data?.message || error?.message || '登录失败'
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 注册
    async register(userData) {
      try {
        this.setLoading(true)
        this.lastError = ''
        
        // 只发送后端需要的字段
        const registerData = {
        studentId: userData.studentId,
        name: userData.name,
        password: userData.password,
        gender: userData.gender,
          major: userData.major
        }
        
        console.log('发送注册数据:', registerData)
        
        // 调用真实API
        const response = await userApi.register(registerData)
        
        return true
      } catch (error) {
        console.error('注册失败', error)
        this.lastError = error?.response?.data?.message || error?.message || '注册失败'
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 退出登录
    logout() {
      // 清除状态
      this.userInfo = null
      this.isLoggedIn = false
      this.role = ''
      this.lastError = ''
      
      // 清除本地存储
      localStorage.removeItem('userInfo')
      localStorage.removeItem('token')
      localStorage.removeItem('isLoggedIn')
    },
    
    // 加载本地存储的用户信息
    loadUserFromStorage() {
      try {
        const userInfoStr = localStorage.getItem('userInfo')
        const isLoggedIn = localStorage.getItem('isLoggedIn')
        
        if (userInfoStr && isLoggedIn === 'true') {
          const userInfo = this.normalizeUserInfo(JSON.parse(userInfoStr))
          this.userInfo = userInfo
          this.isLoggedIn = true
          this.role = userInfo.role
        }
      } catch (error) {
        console.error('加载本地用户信息失败', error)
        this.logout()
      }
    },
    
    // 更新用户信息
    async updateUserInfo(updatedInfo) {
      try {
        this.setLoading(true)
        
        // 调用真实API
        const response = await userApi.updateUserInfo(updatedInfo)
        
        // 更新状态
        const payload = response?.data ? response.data : response
        this.userInfo = this.normalizeUserInfo(payload.user || payload)
        
        // 保存到本地存储
        localStorage.setItem('userInfo', JSON.stringify(this.userInfo))
        
        return true
      } catch (error) {
        console.error('更新用户信息失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 获取学习统计数据
    async getLearningStatistics() {
      try {
        this.setLoading(true)
        
        // 调用真实API
        const response = await userApi.getLearningStats()
        
        // 更新学习统计数据
        this.learningStats = response.data
        
        return true
      } catch (error) {
        console.error('获取学习统计失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 获取当前用户信息
    async fetchCurrentUser() {
      try {
        this.setLoading(true)
        
        // 调用真实API
        const response = await userApi.getCurrentUser()
        
        // 更新用户信息
        const payload = response?.data ? response.data : response
        this.setUserInfo(payload.user || payload)
        
        return true
      } catch (error) {
        console.error('获取用户信息失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 设置用户信息
    setUserInfo(info) {
      this.userInfo = this.normalizeUserInfo(info)
      this.isLoggedIn = true
      this.role = this.userInfo.role
    },
    
    // 修改密码
    async changePassword(passwordData) {
      try {
        this.setLoading(true)
        
        // 调用真实API
        await userApi.changePassword(passwordData)
        
        return true
      } catch (error) {
        console.error('修改密码失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 上传头像
    async uploadAvatar(file) {
      try {
        this.setLoading(true)
        
        // 调用真实API
        const response = await userApi.uploadAvatar(file)
        
        // 更新头像信息
        if (response.data.avatar) {
          this.userInfo.avatar = response.data.avatar
          localStorage.setItem('userInfo', JSON.stringify(this.userInfo))
        }
        
        return true
      } catch (error) {
        console.error('上传头像失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 加载学习历史记录
    async loadLearningHistory() {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 500))
        
        // 模拟数据
        this.learningHistory = [
          {
            id: 1,
            courseId: 1,
            courseName: '网络安全基础',
            timestamp: '2023-10-15 14:30',
            duration: 45,
            progress: 80
          },
          {
            id: 2,
            courseId: 2,
            courseName: 'SQL注入攻击与防御',
            timestamp: '2023-10-14 09:15',
            duration: 60,
            progress: 100
          },
          {
            id: 3,
            courseId: 3,
            courseName: 'XSS攻击技术',
            timestamp: '2023-10-13 16:45',
            duration: 30,
            progress: 50
          }
        ]
        
        return true
      } catch (error) {
        console.error('获取学习历史失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 加载收藏的课程
    async loadFavoriteCourses() {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 500))
        
        // 模拟数据
        this.favoriteCourses = [
          {
            id: 1,
            name: '网络安全基础',
            cover: 'https://picsum.photos/id/1/300/200',
            teacher: '张老师',
            category: '网络安全',
            progress: 80
          },
          {
            id: 4,
            name: '密码学原理',
            cover: 'https://picsum.photos/id/2/300/200',
            teacher: '李老师',
            category: '密码学',
            progress: 0
          }
        ]
        
        return true
      } catch (error) {
        console.error('获取收藏课程失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 加载学习进度
    async loadLearningProgress() {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 500))
        
        // 模拟数据
        this.learningProgress = [
          {
            courseId: 1,
            courseName: '网络安全基础',
            totalChapters: 10,
            completedChapters: 8,
            progress: 80
          },
          {
            courseId: 2,
            courseName: 'SQL注入攻击与防御',
            totalChapters: 8,
            completedChapters: 8,
            progress: 100
          },
          {
            courseId: 3,
            courseName: 'XSS攻击技术',
            totalChapters: 6,
            completedChapters: 3,
            progress: 50
          }
        ]
        
        return true
      } catch (error) {
        console.error('获取学习进度失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 加载通知中心
    async loadNotifications() {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 500))
        
        // 模拟数据
        this.notifications = [
          {
            id: 1,
            title: '课程更新通知',
            content: 'SQL注入攻击与防御课程已更新最新章节',
            timestamp: '2023-10-16 10:30',
            read: false
          },
          {
            id: 2,
            title: '学习提醒',
            content: '您有3天未学习网络安全基础课程了',
            timestamp: '2023-10-15 18:00',
            read: false
          },
          {
            id: 3,
            title: '系统公告',
            content: '平台将于10月20日进行维护升级',
            timestamp: '2023-10-10 09:00',
            read: true
          }
        ]
        
        return true
      } catch (error) {
        console.error('获取通知中心失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 切换课程收藏状态
    async toggleFavoriteCourse(courseId) {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 300))
        
        // 查找课程是否已收藏
        const index = this.favoriteCourses.findIndex(course => course.id === courseId)
        
        if (index > -1) {
          // 已收藏，取消收藏
          this.favoriteCourses.splice(index, 1)
        } else {
          // 未收藏，添加到收藏
          this.favoriteCourses.push({
            id: courseId,
            name: `课程${courseId}`,
            cover: `https://picsum.photos/id/${courseId}/300/200`,
            teacher: '未知',
            category: '网络安全',
            progress: 0
          })
        }
        
        return true
      } catch (error) {
        console.error('切换收藏状态失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 更新学习进度
    async updateLearningProgress(courseId, progress) {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 300))
        
        // 查找课程进度
        const index = this.learningProgress.findIndex(item => item.courseId === courseId)
        
        if (index > -1) {
          // 更新进度
          this.learningProgress[index].progress = progress
        } else {
          // 添加新进度
          this.learningProgress.push({
            courseId: courseId,
            courseName: `课程${courseId}`,
            totalChapters: 10,
            completedChapters: Math.round(progress * 10 / 100),
            progress: progress
          })
        }
        
        return true
      } catch (error) {
        console.error('更新学习进度失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 标记通知为已读
    async markNotificationAsRead(notificationId) {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 200))
        
        // 查找通知并标记为已读
        const notification = this.notifications.find(item => item.id === notificationId)
        if (notification) {
          notification.read = true
        }
        
        return true
      } catch (error) {
        console.error('标记通知为已读失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 清除所有通知
    async clearNotifications() {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 300))
        
        // 清空通知
        this.notifications = []
        
        return true
      } catch (error) {
        console.error('清除通知失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 更新系统设置
    async updateSettings(newSettings) {
      try {
        this.setLoading(true)
        
        // 模拟API调用
        await new Promise(resolve => setTimeout(resolve, 300))
        
        // 更新设置
        this.settings = { ...this.settings, ...newSettings }
        
        return true
      } catch (error) {
        console.error('更新系统设置失败', error)
        return false
      } finally {
        this.setLoading(false)
      }
    },
    
    // 重置状态
    resetState() {
      this.userInfo = null
      this.isLoggedIn = false
      this.role = ''
      this.learningStats = {
        completedCourses: 0,
        totalScore: 0,
        ranking: 0,
        consecutiveDays: 0
      }
      this.learningHistory = []
      this.favoriteCourses = []
      this.learningProgress = []
      this.notifications = []
      this.settings = {
        emailNotifications: true,
        darkMode: false,
        language: 'zh-CN'
      }
    }
  }
})
