import apiClient from './config'

export const labApi = {
  createInstance: async (payload) => {
    return await apiClient.post('/labs/instances', payload)
  },

  getMyInstances: async () => {
    return await apiClient.get('/labs/instances/my')
  },

  updateInstanceStatus: async (instanceId, status) => {
    return await apiClient.patch(`/labs/instances/${instanceId}/status`, { status })
  }
}

