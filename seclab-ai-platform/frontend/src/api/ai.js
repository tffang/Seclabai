import apiClient from './config'

export const aiApi = {
  async getStatus() {
    return apiClient.get('/ai/status', { timeout: 20000, silentError: true })
  },

  async rebuildIndex() {
    return apiClient.post('/ai/reindex', {}, { timeout: 180000, silentError: true })
  },

  async chat(payload) {
    return apiClient.post('/ai/chat', payload, { timeout: 120000, silentError: true })
  },

  async getHistory(limit = 30) {
    return apiClient.get('/ai/history', {
      params: { limit },
      timeout: 20000,
      silentError: true
    })
  }
}
