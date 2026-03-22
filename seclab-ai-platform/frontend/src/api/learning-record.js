import apiClient from './config'

export const learningRecordApi = {
  getMyCourseRecords: async () => {
    return await apiClient.get('/learning-records/courses/my')
  },

  updateCourseProgress: async (courseId, payload) => {
    return await apiClient.put(`/learning-records/courses/${courseId}/progress`, payload)
  }
}
