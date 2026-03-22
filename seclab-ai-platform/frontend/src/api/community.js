import apiClient from './config'

export const communityApi = {
  getPosts: async (params = {}) => {
    return await apiClient.get('/community/posts', { params })
  },

  getMyStats: async () => {
    return await apiClient.get('/community/me/stats')
  },

  getActiveUsers: async (params = {}) => {
    return await apiClient.get('/community/active-users', { params })
  },

  getPost: async (postId) => {
    return await apiClient.get(`/community/posts/${postId}`)
  },

  createPost: async (postData) => {
    return await apiClient.post('/community/posts', postData)
  },

  deletePost: async (postId) => {
    return await apiClient.delete(`/community/posts/${postId}`)
  },

  getComments: async (postId) => {
    return await apiClient.get(`/community/posts/${postId}/comments`)
  },

  createComment: async (postId, content) => {
    return await apiClient.post(`/community/posts/${postId}/comments`, { content })
  },

  likePost: async (postId) => {
    return await apiClient.post(`/community/posts/${postId}/like`)
  },

  unlikePost: async (postId) => {
    return await apiClient.delete(`/community/posts/${postId}/like`)
  }
}
