import apiClient from './config'

export const studentApi = {
  getStudents: async (params) => {
    return await apiClient.get('/students', { params })
  },

  createStudent: async (studentData) => {
    return await apiClient.post('/students', studentData)
  },

  updateStudent: async (id, studentData) => {
    return await apiClient.put(`/students/${id}`, studentData)
  },

  deleteStudent: async (id) => {
    return await apiClient.delete(`/students/${id}`)
  },

  updateStudentStatus: async (id, status) => {
    return await apiClient.patch(`/students/${id}/status`, { status })
  },

  getStudentDetail: async (id) => {
    return await apiClient.get(`/students/${id}`)
  }
}
