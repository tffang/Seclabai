<template>
  <Layout>
    <div class="course-page" v-loading="loading">
      <section class="hero-card">
        <div>
          <p class="hero-breadcrumb">课程模块 / 视频学习</p>
          <h1>课程列表</h1>
          <p class="hero-sub">目前共有 {{ totalCourses }} 门课程，可按关键词和资源类型快速筛选。</p>
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <strong>{{ totalCourses }}</strong>
            <span>课程总数</span>
          </div>
          <div class="hero-stat filter">
            <strong>{{ filteredCourseCount }}</strong>
            <span>筛选结果</span>
          </div>
          <div class="hero-stat video">
            <strong>{{ videoReadyCount }}</strong>
            <span>含视频课程</span>
          </div>
          <div class="hero-stat download">
            <strong>{{ downloadableCount }}</strong>
            <span>可下载资料</span>
          </div>
        </div>
      </section>

      <section class="toolbar-card">
        <el-input
          v-model="keyword"
          placeholder="搜索课程名称、简介或教师"
          clearable
          class="search-input"
        />
        <el-select v-model="statusFilter" placeholder="状态筛选" class="tool-select" clearable>
          <el-option label="全部状态" value="" />
          <el-option label="已发布" value="published" />
          <el-option label="草稿" value="draft" />
          <el-option label="已下线" value="unpublished" />
        </el-select>
        <el-select v-model="resourceFilter" placeholder="资源筛选" class="tool-select" clearable>
          <el-option label="全部资源" value="" />
          <el-option label="含视频" value="video" />
          <el-option label="含PPT" value="ppt" />
          <el-option label="含手册" value="manual" />
          <el-option label="可下载资料" value="downloadable" />
        </el-select>
      </section>

      <section class="course-grid">
        <article
          v-for="course in filteredCourses"
          :key="course.id"
          class="course-card"
          @click="openCourse(course.id)"
        >
          <div class="cover-wrap">
            <img :src="course.coverUrl" :alt="course.title" class="cover-image" />
            <span class="status-chip">{{ statusText(course.status) }}</span>
          </div>

          <div class="card-body">
            <h3 class="course-title">{{ course.title }}</h3>
            <p class="video-line">对应教学视频：{{ course.videoTitle }}</p>

            <div class="resource-row">
              <span class="res-tag" :class="{ on: !!course.video_url }">视频</span>
              <span class="res-tag" :class="{ on: !!course.ppt_url }">PPT</span>
              <span class="res-tag" :class="{ on: !!course.manual_url }">手册</span>
            </div>

            <div class="footer-row">
              <span class="teacher-line">教师：{{ course.teacher_name || '未设置' }}</span>
              <el-button type="primary" class="enter-btn" size="small" @click.stop="openCourse(course.id)">
                进入学习
              </el-button>
            </div>
          </div>
        </article>

        <div v-if="!loading && filteredCourses.length === 0" class="empty-card">当前筛选条件下暂无课程</div>
      </section>
    </div>
  </Layout>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import Layout from './Layout.vue'
import { getCourses } from '../../api/course'

const router = useRouter()
const loading = ref(false)
const courses = ref([])
const keyword = ref('')
const statusFilter = ref('')
const resourceFilter = ref('')

const fallbackCovers = [
  '1.SQL注入攻防实战.png',
  '2.XSS漏洞深度解析.png',
  '3.文件上传漏洞突破 .png',
  '4.中间件漏洞利用.png',
  '5.组件漏洞挖掘.png',
  '6.框架漏洞利用.png',
  '7.业务逻辑漏洞实战.png',
  '8.内网渗透技术.png',
  '9.代码审计进阶.png',
  '10.CTF攻防实战.png',
  '11.红队武器库.png',
  '12.漏洞挖掘方法论.png'
]

const titleCoverRules = [
  { keys: ['sql'], cover: '1.SQL注入攻防实战.png' },
  { keys: ['xss', 'csrf'], cover: '2.XSS漏洞深度解析.png' },
  { keys: ['ids', 'ips'], cover: '9.代码审计进阶.png' },
  { keys: ['apt'], cover: '11.红队武器库.png' },
  { keys: ['防火墙'], cover: '8.内网渗透技术.png' },
  { keys: ['古典密码'], cover: '10.CTF攻防实战.png' },
  { keys: ['公钥密码'], cover: '12.漏洞挖掘方法论.png' },
  { keys: ['rsa'], cover: '5.组件漏洞挖掘.png' },
  { keys: ['数字签名'], cover: '6.框架漏洞利用.png' },
  { keys: ['操作系统'], cover: '4.中间件漏洞利用.png' },
  { keys: ['可信计算'], cover: '7.业务逻辑漏洞实战.png' },
  { keys: ['网络安全概述'], cover: '3.文件上传漏洞突破 .png' }
]

function pickCover(course, index) {
  const text = `${course.title || ''} ${course.description || ''}`.toLowerCase()
  const matched = titleCoverRules.find((rule) => rule.keys.some((key) => text.includes(key)))
  const coverName = matched ? matched.cover : fallbackCovers[index % fallbackCovers.length]
  return `/images/courses/${encodeURIComponent(coverName)}`
}

function readVideoTitle(url, fallback) {
  if (!url) return fallback || '未设置'
  const fileName = decodeURIComponent(String(url).split('/').pop() || '')
  const noExt = fileName.replace(/\.[^/.]+$/, '')
  return noExt.replace(/^[\d.\-\s]+/, '').trim() || fallback || '未设置'
}

function statusText(status) {
  if (status === 'draft') return '草稿'
  if (status === 'unpublished') return '已下线'
  return '已发布'
}

const renderedCourses = computed(() =>
  (courses.value || []).map((course, index) => {
    const coverUrl = pickCover(course, index)
    const videoTitle = readVideoTitle(course.video_url, course.title)
    const searchText = `${course.title || ''} ${course.description || ''} ${course.teacher_name || ''} ${videoTitle}`.toLowerCase()
    return {
      ...course,
      coverUrl,
      videoTitle,
      searchText
    }
  })
)

const filteredCourses = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return renderedCourses.value.filter((course) => {
    const keywordOk = !kw || course.searchText.includes(kw)
    const statusOk = !statusFilter.value || String(course.status || 'published') === statusFilter.value

    let resourceOk = true
    if (resourceFilter.value === 'video') resourceOk = !!course.video_url
    if (resourceFilter.value === 'ppt') resourceOk = !!course.ppt_url
    if (resourceFilter.value === 'manual') resourceOk = !!course.manual_url
    if (resourceFilter.value === 'downloadable') resourceOk = !!course.ppt_url || !!course.manual_url

    return keywordOk && statusOk && resourceOk
  })
})

const totalCourses = computed(() => renderedCourses.value.length)
const filteredCourseCount = computed(() => filteredCourses.value.length)
const videoReadyCount = computed(() => renderedCourses.value.filter((course) => !!course.video_url).length)
const downloadableCount = computed(() =>
  renderedCourses.value.filter((course) => !!course.ppt_url || !!course.manual_url).length
)

function openCourse(courseId) {
  if (!courseId) return
  router.push(`/student/course/${courseId}`)
}

async function fetchCourses() {
  loading.value = true
  try {
    const response = await getCourses()
    courses.value = Array.isArray(response?.data) ? response.data : []
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '课程加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(fetchCourses)
</script>

<style scoped>
.course-page {
  max-width: 1450px;
  margin: 0 auto;
  padding-top: 6px;
  min-height: calc(100vh - 170px);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.hero-card,
.toolbar-card,
.course-card,
.empty-card {
  border-radius: 16px;
  border: 1px solid rgba(59, 130, 246, 0.35);
  background: linear-gradient(180deg, rgba(12, 32, 80, 0.3), rgba(10, 28, 70, 0.35));
  box-shadow: 0 14px 32px rgba(2, 8, 24, 0.35);
}

.hero-card {
  padding: 18px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.hero-breadcrumb {
  margin: 0;
  color: #7fb2ff;
  font-size: 13px;
}

.hero-card h1 {
  margin: 6px 0 8px;
  color: #dbeafe;
  font-size: 32px;
}

.hero-sub {
  margin: 0;
  color: #93a9c9;
}

.hero-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(120px, 1fr));
  gap: 10px;
  min-width: 320px;
}

.hero-stat {
  border-radius: 12px;
  border: 1px solid rgba(71, 125, 223, 0.45);
  background: rgba(8, 23, 56, 0.8);
  padding: 10px;
}

.hero-stat strong {
  display: block;
  color: #60a5fa;
  font-size: 28px;
}

.hero-stat span {
  color: #9cb2d6;
  font-size: 12px;
}

.hero-stat.filter strong {
  color: #38bdf8;
}

.hero-stat.video strong {
  color: #22c55e;
}

.hero-stat.download strong {
  color: #f59e0b;
}

.toolbar-card {
  padding: 12px;
  display: grid;
  grid-template-columns: 1fr 180px 180px;
  gap: 10px;
}

.search-input :deep(.el-input__wrapper),
.tool-select :deep(.el-select__wrapper) {
  background: rgba(7, 20, 48, 0.85);
  box-shadow: 0 0 0 1px rgba(70, 126, 221, 0.36) inset;
}

.search-input :deep(.el-input__inner),
.tool-select :deep(.el-select__selected-item),
.tool-select :deep(.el-select__placeholder) {
  color: #cfe0ff;
}

.course-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 16px;
}

.course-card {
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease;
}

.course-card:hover {
  transform: translateY(-3px);
  border-color: rgba(114, 171, 255, 0.9);
}

.cover-wrap {
  padding: 12px 12px 0;
  position: relative;
}

.cover-image {
  width: 100%;
  height: 176px;
  object-fit: cover;
  border-radius: 12px;
  border: 1px solid rgba(102, 153, 252, 0.32);
  display: block;
}

.status-chip {
  position: absolute;
  right: 16px;
  top: 16px;
  background: #eaffdf;
  color: #70ab64;
  border: 1px solid #b9dcae;
  border-radius: 8px;
  padding: 2px 10px;
  font-size: 12px;
  line-height: 1.4;
}

.card-body {
  padding: 12px 14px 14px;
}

.course-title {
  margin: 0 0 8px;
  color: #eaf2ff;
  font-size: 18px;
  line-height: 1.2;
  font-weight: 700;
}

.video-line {
  margin: 0 0 12px;
  color: #b8cae8;
  font-size: 14px;
  line-height: 1.35;
}

.resource-row {
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
}

.res-tag {
  padding: 3px 10px;
  border-radius: 7px;
  font-size: 12px;
  color: #7e8899;
  background: #eff2f6;
  border: 1px solid #d7dde5;
}

.res-tag.on {
  color: #68ad58;
  background: #ebffe6;
  border-color: #b9e2af;
}

.footer-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.teacher-line {
  color: #b7c9e8;
  font-size: 14px;
}

.enter-btn {
  border-radius: 8px;
  height: 38px;
  padding: 0 16px;
  font-weight: 600;
}

.empty-card {
  grid-column: 1 / -1;
  min-height: 150px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #93acd4;
}

@media (max-width: 1200px) {
  .course-grid {
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  }

  .course-title {
    font-size: 16px;
  }

  .video-line {
    font-size: 13px;
  }

  .teacher-line {
    font-size: 13px;
  }

  .res-tag {
    font-size: 11px;
  }
}

@media (max-width: 980px) {
  .hero-card {
    flex-direction: column;
  }

  .hero-stats {
    min-width: 0;
  }

  .toolbar-card {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 860px) {
  .course-grid {
    grid-template-columns: 1fr;
  }
}
</style>
