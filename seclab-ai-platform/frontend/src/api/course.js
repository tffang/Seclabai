import apiClient from './config'

export const listCourses = async (params = {}) => {
  return await apiClient.get('/courses', { params })
}

export const getCourses = async () => {
  return await listCourses()
}

export const getCourseById = async (courseId) => {
  return await apiClient.get(`/courses/${courseId}`)
}

export const getCourseExperiments = async (courseId) => {
  return await apiClient.get(`/courses/${courseId}/experiments`)
}

export const getCourseQuizQuestions = async (courseId) => {
  return await apiClient.get(`/courses/${courseId}/quiz/questions`)
}

export const submitCourseQuizAnswer = async (courseId, payload) => {
  return await apiClient.post(`/courses/${courseId}/quiz/answer`, payload)
}

export const createCourse = async (courseData) => {
  return await apiClient.post('/courses', courseData)
}

export const updateCourse = async (courseId, courseData) => {
  return await apiClient.put(`/courses/${courseId}`, courseData)
}

export const deleteCourse = async (courseId) => {
  return await apiClient.delete(`/courses/${courseId}`)
}

const uploadCourseFile = async (courseId, fieldName, file, endpoint) => {
  const formData = new FormData()
  formData.append(fieldName, file)
  return await apiClient.post(`/courses/${courseId}/${endpoint}`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  })
}

export const uploadCourseVideo = async (courseId, file) => {
  return await uploadCourseFile(courseId, 'video', file, 'upload-video')
}

export const uploadCoursePpt = async (courseId, file) => {
  return await uploadCourseFile(courseId, 'ppt', file, 'upload-ppt')
}

export const uploadCourseManual = async (courseId, file) => {
  return await uploadCourseFile(courseId, 'manual', file, 'upload-manual')
}

export const uploadCourseCover = async (courseId, file) => {
  return await uploadCourseFile(courseId, 'cover', file, 'upload-cover')
}

export const downloadCourseResource = async (courseId, resourceType, courseTitle = 'course') => {
  const blob = await apiClient.get(`/courses/${courseId}/resources/${resourceType}/download`, {
    responseType: 'blob'
  })

  const extensionMap = {
    ppt: '.pptx',
    manual: '.pdf'
  }
  const labelMap = {
    ppt: '课程PPT',
    manual: '实验手册'
  }

  const extension = extensionMap[resourceType] || ''
  const label = labelMap[resourceType] || '课程资料'
  const safeTitle = String(courseTitle || 'course').replace(/[\\/:*?"<>|]+/g, '_')
  const fileName = `${safeTitle}-${label}${extension}`

  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}
