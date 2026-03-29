import apiClient from './config'

export const experimentApi = {
  getExperiments: async () => {
    return await apiClient.get('/experiments')
  },

  getMyProgress: async () => {
    return await apiClient.get('/experiments/my/progress')
  },

  getMySummary: async () => {
    return await apiClient.get('/experiments/my/summary')
  },

  getExperimentById: async (experimentId) => {
    return await apiClient.get(`/experiments/${experimentId}`)
  },

  getExperimentSteps: async (experimentId) => {
    return await apiClient.get(`/experiments/${experimentId}/steps`)
  },

  getExperimentQuestions: async (experimentId) => {
    return await apiClient.get(`/experiments/${experimentId}/questions`)
  },

  submitFlag: async (experimentId, submittedFlag) => {
    return await apiClient.post(`/experiments/${experimentId}/submit-flag`, {
      submitted_flag: submittedFlag
    })
  },

  getMySubmissions: async (experimentId) => {
    return await apiClient.get(`/experiments/${experimentId}/submissions/my`)
  }
}
