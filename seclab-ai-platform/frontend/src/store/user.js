import { defineStore } from 'pinia'
import { userApi } from '../api/user'

const STORAGE_KEYS = {
  userInfo: 'userInfo',
  token: 'token',
  isLoggedIn: 'isLoggedIn'
}

function canUseSessionStorage() {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined'
}

function readUserInfoFromStorage() {
  if (!canUseSessionStorage()) {
    return null
  }

  const raw = sessionStorage.getItem(STORAGE_KEYS.userInfo)
  if (!raw) {
    return null
  }

  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function normalizeUser(user = {}) {
  return {
    ...user,
    studentId: user.studentId || user.student_id || '',
    student_id: user.student_id || user.studentId || ''
  }
}

export const useUserStore = defineStore('user', {
  state: () => ({
    userInfo: readUserInfoFromStorage(),
    token: canUseSessionStorage() ? sessionStorage.getItem(STORAGE_KEYS.token) || '' : '',
    lastError: ''
  }),

  getters: {
    role: (state) => state.userInfo?.role || '',
    isLoggedIn: (state) => Boolean(state.token && state.userInfo)
  },

  actions: {
    persistAuth(user, token = this.token) {
      const normalizedUser = normalizeUser(user)
      this.userInfo = normalizedUser
      this.token = token || ''
      this.lastError = ''

      if (!canUseSessionStorage()) {
        return
      }

      sessionStorage.setItem(STORAGE_KEYS.userInfo, JSON.stringify(normalizedUser))
      if (token) {
        sessionStorage.setItem(STORAGE_KEYS.token, token)
        sessionStorage.setItem(STORAGE_KEYS.isLoggedIn, 'true')
      } else if (this.userInfo) {
        sessionStorage.setItem(STORAGE_KEYS.isLoggedIn, 'true')
      }
    },

    clearAuth() {
      this.userInfo = null
      this.token = ''
      this.lastError = ''

      if (!canUseSessionStorage()) {
        return
      }

      sessionStorage.removeItem(STORAGE_KEYS.userInfo)
      sessionStorage.removeItem(STORAGE_KEYS.token)
      sessionStorage.removeItem(STORAGE_KEYS.isLoggedIn)
    },

    async login(credentials) {
      this.lastError = ''
      try {
        const response = await userApi.login(credentials)
        const user = response?.data?.user
        const token = response?.data?.token

        if (!user || !token) {
          this.lastError = '登录响应不完整'
          return false
        }

        this.persistAuth(user, token)
        return true
      } catch (error) {
        this.lastError = error?.response?.data?.message || error?.message || '登录失败'
        return false
      }
    },

    async register(payload) {
      this.lastError = ''
      try {
        await userApi.register({
          studentId: payload.studentId,
          name: payload.name,
          gender: payload.gender,
          major: payload.major,
          password: payload.password
        })
        return true
      } catch (error) {
        this.lastError = error?.response?.data?.message || error?.message || '注册失败'
        return false
      }
    },

    async fetchCurrentUser() {
      this.lastError = ''
      try {
        const response = await userApi.getCurrentUser()
        const user = response?.data
        if (!user) {
          this.lastError = '未获取到用户信息'
          return false
        }

        this.persistAuth(user, this.token)
        return true
      } catch (error) {
        this.lastError = error?.response?.data?.message || error?.message || '获取用户信息失败'
        return false
      }
    },

    async updateUserInfo(userData) {
      this.lastError = ''
      try {
        const response = await userApi.updateUserInfo(userData)
        const user = response?.data?.user
        if (!user) {
          this.lastError = '更新后的用户信息缺失'
          return false
        }

        this.persistAuth(user, this.token)
        return true
      } catch (error) {
        this.lastError = error?.response?.data?.message || error?.message || '更新资料失败'
        return false
      }
    },

    async changePassword(passwordData) {
      this.lastError = ''
      try {
        await userApi.changePassword(passwordData)
        return true
      } catch (error) {
        this.lastError = error?.response?.data?.message || error?.message || '修改密码失败'
        return false
      }
    },

    logout() {
      this.clearAuth()
    }
  }
})
