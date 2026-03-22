<template>
  <Layout>
    <div class="community-page">
      <section class="feed-panel">
        <div class="hero-row">
          <div>
            <div class="hero-breadcrumb">做题区 / 题解讨论</div>
            <h2 class="hero-title">题解讨论</h2>
          </div>
          <div class="hero-score">{{ stats.likes + stats.myComments + stats.posts }} 积分</div>
        </div>

        <div class="feed-header">
          <div class="tabs">
            <button
              v-for="tab in tabs"
              :key="tab.value"
              :class="['tab-btn', { active: selectedTab === tab.value }]"
              @click="selectedTab = tab.value"
            >
              {{ tab.label }}
            </button>
          </div>

          <div class="header-actions">
            <el-input
              v-model="keyword"
              placeholder="搜索帖子"
              clearable
              class="search-input"
              @keyup.enter="searchPosts"
              @clear="searchPosts"
            />
            <el-button type="primary" round @click="openCreateDialog">
              {{ showComposer ? '取消发布' : '发起讨论' }}
            </el-button>
          </div>
        </div>

        <div class="top-tip">深色主题社区已接入真实数据，支持发帖、评论、点赞、搜索。</div>

        <section v-if="showComposer" class="composer-card">
          <div class="composer-title">发布新帖子</div>
          <el-form label-position="top">
            <el-form-item label="帖子类型">
              <el-radio-group v-model="createForm.category">
                <el-radio-button label="discussion">讨论</el-radio-button>
                <el-radio-button label="solution">题解</el-radio-button>
              </el-radio-group>
            </el-form-item>

            <el-form-item label="标题">
              <el-input v-model="createForm.title" maxlength="120" show-word-limit placeholder="输入帖子标题" />
            </el-form-item>

            <el-form-item label="内容">
              <el-input
                v-model="createForm.content"
                type="textarea"
                :rows="6"
                maxlength="5000"
                show-word-limit
                placeholder="分享你的经验、问题或心得..."
              />
            </el-form-item>

            <div class="composer-actions">
              <el-button @click="showComposer = false">取消</el-button>
              <el-button type="primary" :loading="submittingPost" @click="submitCreatePost">发布</el-button>
            </div>
          </el-form>
        </section>

        <div class="post-list" v-loading="loadingPosts">
          <div v-if="displayPosts.length === 0" class="empty-card">暂无帖子，先发一条吧。</div>

          <article
            v-for="post in displayPosts"
            :key="post.id"
            class="post-card"
            @click="openPostDetail(post.id)"
          >
            <div class="post-avatar" :style="{ background: avatarTheme(post.author).bg }">
              <span>{{ avatarTheme(post.author).icon }}</span>
            </div>

            <div class="post-body">
              <div class="post-title-row">
                <h3>{{ post.title }}</h3>
                <span class="post-tag">{{ post.category }}</span>
              </div>

              <div class="post-meta">
                <span class="author">{{ post.author?.name || '匿名用户' }}</span>
                <span>发起于 {{ formatDate(post.create_time) }}</span>
                <span>暂无回复</span>
              </div>

              <p class="post-excerpt">{{ toExcerpt(post.content) }}</p>
            </div>

            <div class="post-stats" @click.stop>
              <button class="stats-btn" @click="toggleLike(post)">
                <span>{{ post.liked_by_me ? '已赞' : '点赞' }}</span>
                <strong>{{ post.like_count || 0 }}</strong>
              </button>
              <button class="stats-btn" @click="openPostDetail(post.id)">
                <span>评论</span>
                <strong>{{ post.comment_count || 0 }}</strong>
              </button>
            </div>
          </article>

          <div class="load-more">
            <el-button v-if="hasMore" :loading="loadingMore" @click="loadMore">加载更多</el-button>
          </div>
        </div>
      </section>

      <aside class="right-panel">
        <div class="side-card stats-card">
          <div class="grid-stat">
            <div>
              <strong>{{ stats.exposure }}</strong>
              <span>曝光量</span>
            </div>
            <div>
              <strong>{{ stats.myComments }}</strong>
              <span>我的评论</span>
            </div>
            <div>
              <strong>{{ stats.likes }}</strong>
              <span>点赞数</span>
            </div>
            <div>
              <strong>{{ stats.posts }}</strong>
              <span>帖子数量</span>
            </div>
          </div>
        </div>

        <div class="side-card profile-card">
          <div class="mini-user">
            <div class="mini-avatar" :style="{ background: avatarTheme(currentUser).bg }">
              <span>{{ avatarTheme(currentUser).icon }}</span>
            </div>
            <div>
              <p class="mini-name">{{ currentUser.name || '未登录' }}</p>
              <p class="mini-sub">{{ currentUser.major || '' }}</p>
            </div>
          </div>
          <el-button class="msg-btn" @click="showMessageTip">查看私信</el-button>
        </div>

        <div class="side-card active-card">
          <h4>活跃用户</h4>
          <div v-if="activeUsers.length === 0" class="muted">暂无活跃数据</div>
          <div v-for="user in activeUsers" :key="user.id" class="active-user-row">
            <span>{{ user.name }}</span>
            <span>{{ user.activity }}</span>
          </div>
        </div>
      </aside>

      <el-dialog v-model="detailDialogVisible" title="帖子详情" width="780px" @closed="handleDetailClosed">
        <div v-if="activePost" class="detail-box">
          <header class="detail-head">
            <div class="detail-avatar" :style="{ background: avatarTheme(activePost.author).bg }">
              <span>{{ avatarTheme(activePost.author).icon }}</span>
            </div>
            <div class="detail-author">
              <h3>{{ activePost.title }}</h3>
              <p class="muted">{{ activePost.author?.name || '匿名用户' }} · {{ formatDate(activePost.create_time) }}</p>
            </div>
          </header>

          <div class="detail-content">{{ activePost.content || '（无正文）' }}</div>

          <div class="detail-actions">
            <el-button link :type="activePost.liked_by_me ? 'danger' : 'primary'" @click="toggleLike(activePost)">
              {{ activePost.liked_by_me ? '取消点赞' : '点赞' }} {{ activePost.like_count || 0 }}
            </el-button>
            <span class="muted">评论 {{ activePost.comment_count || 0 }}</span>
            <el-button
              v-if="canDelete(activePost)"
              link
              type="danger"
              :loading="deletingPostId === activePost.id"
              @click="removePostFromDetail"
            >
              删除帖子
            </el-button>
          </div>

          <div class="comment-list" v-loading="loadingComments">
            <h4>评论区</h4>
            <div v-if="comments.length === 0" class="muted">暂无评论</div>
            <div v-for="item in comments" :key="item.id" class="comment-row">
              <div class="comment-avatar" :style="{ background: avatarTheme(item.author).bg }">
                <span>{{ avatarTheme(item.author).icon }}</span>
              </div>
              <div class="comment-main">
                <div class="comment-name">{{ item.author?.name || '匿名用户' }}</div>
                <div class="comment-content">{{ item.content }}</div>
                <div class="comment-time">{{ formatDate(item.create_time) }}</div>
              </div>
            </div>
          </div>

          <div class="comment-editor">
            <el-input v-model="commentText" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="写下你的评论..." />
            <el-button type="primary" :loading="submittingComment" @click="submitComment">发表评论</el-button>
          </div>
        </div>
      </el-dialog>
    </div>
  </Layout>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import Layout from './Layout.vue'
import { communityApi } from '../../api/community'
import { useUserStore } from '../../store/user'
import { getAvatarThemeBySeed } from '../../utils/avatar'

const userStore = useUserStore()
const route = useRoute()
const router = useRouter()

const tabs = [
  { label: '全部', value: 'all' },
  { label: '题解', value: 'solution' },
  { label: '讨论', value: 'discussion' }
]

const selectedTab = ref('all')
const keyword = ref('')

const loadingPosts = ref(false)
const loadingMore = ref(false)
const loadingComments = ref(false)
const submittingPost = ref(false)
const submittingComment = ref(false)

const posts = ref([])
const pagination = reactive({ page: 1, pageSize: 10, total: 0, hasMore: false })

const showComposer = ref(false)
const createForm = reactive({
  category: 'discussion',
  title: '',
  content: ''
})

const detailDialogVisible = ref(false)
const activePost = ref(null)
const comments = ref([])
const commentText = ref('')
const deletingPostId = ref(null)
const stats = reactive({
  exposure: 0,
  myComments: 0,
  likes: 0,
  posts: 0
})
const activeUsers = ref([])

const currentUser = computed(() => userStore.userInfo || {})

const hasMore = computed(() => pagination.hasMore)

function inferCategory(post) {
  const text = `${post?.title || ''} ${post?.content || ''}`
  return /题解|writeup|wp/i.test(text) ? 'solution' : 'discussion'
}

function normalizePost(post) {
  if (!post) return null
  return {
    ...post,
    category: inferCategory(post),
    author: post.author || {
      id: post.user_id,
      name: post.user_name || '匿名用户',
      student_id: post.student_id || ''
    }
  }
}

const displayPosts = computed(() => {
  if (selectedTab.value === 'all') return posts.value
  return posts.value.filter((item) => item.category === selectedTab.value)
})

function avatarTheme(author) {
  const seed = author?.student_id || author?.studentId || author?.id || author?.name || 'guest'
  return getAvatarThemeBySeed(seed)
}

function formatDate(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)

  const now = Date.now()
  const diff = Math.floor((now - date.getTime()) / 1000)
  if (diff < 60) return '刚刚'
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} 天前`

  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function toExcerpt(content) {
  if (!content) return '（无正文）'
  return content.length > 100 ? `${content.slice(0, 100)}...` : content
}

function canDelete(post) {
  const me = currentUser.value
  if (!me?.id || !post?.id) return false
  return post.user_id === me.id || post.author?.id === me.id || me.role === 'admin' || me.role === 'teacher'
}

function getRoutePostId() {
  const n = Number.parseInt(route.query.postId, 10)
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

function replaceRoutePostId(postId) {
  const nextQuery = { ...route.query, postId: String(postId) }
  router.replace({ path: route.path, query: nextQuery }).catch(() => {})
}

function clearRoutePostId() {
  if (!route.query.postId) return
  const nextQuery = { ...route.query }
  delete nextQuery.postId
  router.replace({ path: route.path, query: nextQuery }).catch(() => {})
}

async function loadSidebarData() {
  try {
    const [statsResponse, usersResponse] = await Promise.all([
      communityApi.getMyStats(),
      communityApi.getActiveUsers({ limit: 8 })
    ])
    const nextStats = statsResponse?.data || {}
    stats.exposure = Number(nextStats.exposure || 0)
    stats.myComments = Number(nextStats.myComments || 0)
    stats.likes = Number(nextStats.likes || 0)
    stats.posts = Number(nextStats.posts || 0)

    activeUsers.value = usersResponse?.data || []
  } catch (error) {
    activeUsers.value = []
  }
}

async function loadPosts({ reset = false } = {}) {
  const targetPage = reset ? 1 : pagination.page
  const isMore = !reset && targetPage > 1

  if (isMore) loadingMore.value = true
  else loadingPosts.value = true

  try {
    const payload = await communityApi.getPosts({
      page: targetPage,
      pageSize: pagination.pageSize,
      keyword: keyword.value.trim() || undefined
    })

    const list = (payload?.data || []).map(normalizePost).filter(Boolean)
    const pageInfo = payload?.pagination || {}

    if (reset) posts.value = list
    else posts.value = [...posts.value, ...list]

    pagination.page = Number(pageInfo.page || targetPage)
    pagination.total = Number(pageInfo.total || posts.value.length)
    pagination.hasMore = Boolean(pageInfo.hasMore)
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '获取帖子失败')
  } finally {
    loadingPosts.value = false
    loadingMore.value = false
  }
}

async function searchPosts() {
  pagination.page = 1
  await loadPosts({ reset: true })
}

async function loadMore() {
  if (!hasMore.value) return
  pagination.page += 1
  await loadPosts()
}

function openCreateDialog() {
  if (showComposer.value) {
    showComposer.value = false
    return
  }
  createForm.category = 'discussion'
  createForm.title = ''
  createForm.content = ''
  showComposer.value = true
}

async function submitCreatePost() {
  const titleRaw = createForm.title.trim()
  const content = createForm.content.trim()

  if (!titleRaw) {
    ElMessage.warning('请输入帖子标题')
    return
  }

  const title = createForm.category === 'solution' && !/^\s*\[?题解\]?/.test(titleRaw)
    ? `题解：${titleRaw}`
    : titleRaw

  submittingPost.value = true
  try {
    const payload = await communityApi.createPost({ title, content })
    const newPost = normalizePost(payload?.data)

    if (newPost) {
      posts.value = [newPost, ...posts.value]
      pagination.total += 1
    } else {
      await searchPosts()
    }
    await loadSidebarData()

    showComposer.value = false
    ElMessage.success('发布成功')
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '发布失败')
  } finally {
    submittingPost.value = false
  }
}

async function loadComments(postId) {
  loadingComments.value = true
  try {
    const payload = await communityApi.getComments(postId)
    comments.value = payload?.data || []
  } catch (error) {
    comments.value = []
    ElMessage.error(error?.response?.data?.message || '获取评论失败')
  } finally {
    loadingComments.value = false
  }
}

async function openPostDetail(postId, options = {}) {
  const { syncRoute = true } = options

  detailDialogVisible.value = true
  activePost.value = null
  commentText.value = ''

  try {
    const [postResponse] = await Promise.all([communityApi.getPost(postId), loadComments(postId)])
    activePost.value = normalizePost(postResponse?.data)
    if (syncRoute) replaceRoutePostId(postId)
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '获取帖子详情失败')
  }
}

function updatePost(postId, patcher) {
  posts.value = posts.value.map((item) => {
    if (item.id !== postId) return item
    return { ...item, ...patcher(item) }
  })
}

async function toggleLike(post) {
  try {
    if (post.liked_by_me) {
      const payload = await communityApi.unlikePost(post.id)
      const count = Number(payload?.data?.like_count)

      const likeCount = Number.isFinite(count) ? count : Math.max(0, Number(post.like_count || 0) - 1)

      updatePost(post.id, () => ({ liked_by_me: false, like_count: likeCount }))
      if (activePost.value?.id === post.id) {
        activePost.value = { ...activePost.value, liked_by_me: false, like_count: likeCount }
      }
      await loadSidebarData()
    } else {
      const payload = await communityApi.likePost(post.id)
      const count = Number(payload?.data?.like_count)

      const likeCount = Number.isFinite(count) ? count : Number(post.like_count || 0) + 1

      updatePost(post.id, () => ({ liked_by_me: true, like_count: likeCount }))
      if (activePost.value?.id === post.id) {
        activePost.value = { ...activePost.value, liked_by_me: true, like_count: likeCount }
      }
      await loadSidebarData()
    }
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '操作失败')
  }
}

async function submitComment() {
  if (!activePost.value) return

  const content = commentText.value.trim()
  if (!content) {
    ElMessage.warning('请输入评论内容')
    return
  }

  submittingComment.value = true
  try {
    const payload = await communityApi.createComment(activePost.value.id, content)

    if (payload?.data) comments.value = [...comments.value, payload.data]
    else await loadComments(activePost.value.id)

    commentText.value = ''

    const nextCount = Number(activePost.value.comment_count || 0) + 1
    activePost.value = { ...activePost.value, comment_count: nextCount }
    updatePost(activePost.value.id, () => ({ comment_count: nextCount }))
    await loadSidebarData()

    ElMessage.success('评论成功')
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '评论失败')
  } finally {
    submittingComment.value = false
  }
}

async function removePostFromDetail() {
  if (!activePost.value || !canDelete(activePost.value)) return

  try {
    await ElMessageBox.confirm('确认删除这条帖子吗？', '删除帖子', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }

  deletingPostId.value = activePost.value.id
  try {
    await communityApi.deletePost(activePost.value.id)
    posts.value = posts.value.filter((item) => item.id !== activePost.value.id)
    pagination.total = Math.max(0, pagination.total - 1)
    detailDialogVisible.value = false
    await loadSidebarData()
    ElMessage.success('帖子删除成功')
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '删除失败')
  } finally {
    deletingPostId.value = null
  }
}

function handleDetailClosed() {
  activePost.value = null
  comments.value = []
  commentText.value = ''
  clearRoutePostId()
}

function showMessageTip() {
  ElMessage.info('私信功能后续补充')
}

watch(
  () => route.query.postId,
  async () => {
    const postId = getRoutePostId()
    if (!postId) return
    if (detailDialogVisible.value && activePost.value?.id === postId) return
    await openPostDetail(postId, { syncRoute: false })
  },
  { immediate: true }
)

onMounted(async () => {
  await Promise.all([searchPosts(), loadSidebarData()])
})
</script>

<style scoped>
.community-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 18px;
  color: #dbeafe;
}

.feed-panel,
.side-card {
  border-radius: 16px;
  border: 1px solid rgba(51, 102, 204, 0.36);
  background: linear-gradient(180deg, rgba(4, 13, 36, 0.95), rgba(6, 18, 45, 0.95));
  box-shadow: 0 14px 34px rgba(2, 8, 25, 0.42);
}

.feed-panel {
  padding: 18px;
}

.hero-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  padding: 8px 10px 12px;
  border-bottom: 1px solid rgba(62, 98, 182, 0.26);
}

.hero-breadcrumb {
  color: #7aa4ff;
  font-size: 13px;
  letter-spacing: 0.2px;
}

.hero-title {
  margin: 6px 0 0;
  color: #d8e6ff;
  font-size: 32px;
  font-weight: 700;
}

.hero-score {
  color: #8b9dff;
  font-size: 24px;
  font-weight: 700;
  text-shadow: 0 0 10px rgba(76, 145, 255, 0.35);
}

.feed-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.tabs {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
}

.tab-btn {
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #95a8cc;
  padding: 6px 2px;
  cursor: pointer;
  font-size: 15px;
  transition: color 0.2s ease, border-color 0.2s ease;
}

.tab-btn.active {
  border-color: #42c8ff;
  color: #d3ebff;
}

.header-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.search-input {
  width: 250px;
}

.search-input :deep(.el-input__wrapper) {
  background: rgba(8, 24, 58, 0.84);
  box-shadow: 0 0 0 1px rgba(65, 117, 223, 0.4) inset;
}

.search-input :deep(.el-input__inner) {
  color: #d5e5ff;
}

.top-tip {
  margin: 14px 0 12px;
  color: #8da7cf;
  font-size: 13px;
  letter-spacing: 0.2px;
}

.composer-card {
  margin: 8px 0 14px;
  border: 1px solid rgba(65, 140, 248, 0.36);
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(8, 23, 54, 0.92), rgba(7, 18, 42, 0.9));
  padding: 14px;
}

.composer-title {
  font-size: 24px;
  font-weight: 700;
  color: #d4e6ff;
  margin-bottom: 10px;
}

.composer-card :deep(.el-form-item__label) {
  color: #9fb6db;
}

.composer-card :deep(.el-input__wrapper),
.composer-card :deep(.el-textarea__inner) {
  background: rgba(5, 17, 40, 0.84);
  border: 1px solid rgba(63, 119, 227, 0.38);
  box-shadow: none;
  color: #d5e5ff;
}

.composer-card :deep(.el-textarea__inner) {
  border-radius: 10px;
}

.composer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.post-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.empty-card {
  border: 1px dashed rgba(89, 127, 201, 0.42);
  border-radius: 14px;
  padding: 20px;
  text-align: center;
  color: #90a7ce;
}

.post-card {
  border: 1px solid rgba(65, 131, 245, 0.32);
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(7, 19, 48, 0.85), rgba(6, 16, 38, 0.86));
  padding: 14px;
  display: grid;
  grid-template-columns: 48px 1fr auto;
  gap: 14px;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.post-card:hover {
  border-color: rgba(82, 170, 255, 0.65);
  box-shadow: 0 8px 24px rgba(7, 28, 70, 0.5);
  transform: translateY(-1px);
}

.post-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 2px solid rgba(101, 167, 255, 0.75);
  color: #f2f7ff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}

.post-avatar span {
  font-size: 20px;
}

.post-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.post-title-row h3 {
  margin: 0;
  color: #deebff;
  font-size: 19px;
}

.post-tag {
  font-size: 12px;
  color: #d8f3ff;
  background: rgba(67, 194, 255, 0.2);
  border: 1px solid rgba(67, 194, 255, 0.4);
  border-radius: 999px;
  padding: 3px 10px;
}

.post-meta {
  margin-top: 6px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  color: #8aa3ce;
  font-size: 13px;
}

.post-meta .author {
  color: #8dd6ff;
}

.post-excerpt {
  margin: 8px 0 0;
  color: #c6d6f5;
  line-height: 1.5;
}

.post-stats {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stats-btn {
  border: 1px solid rgba(78, 128, 210, 0.5);
  border-radius: 999px;
  background: rgba(7, 20, 48, 0.8);
  color: #c7dcff;
  padding: 4px 10px;
  cursor: pointer;
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
}

.stats-btn:hover {
  border-color: rgba(89, 178, 255, 0.8);
}

.load-more {
  display: flex;
  justify-content: center;
  margin-top: 8px;
}

.right-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.side-card {
  padding: 16px;
}

.grid-stat {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.grid-stat strong {
  color: #5bd3ff;
  font-size: 30px;
  display: block;
}

.grid-stat span {
  color: #8ca8d6;
  font-size: 13px;
}

.mini-user {
  display: flex;
  align-items: center;
  gap: 10px;
}

.mini-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 2px solid rgba(111, 181, 255, 0.8);
  color: #f3f8ff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}

.mini-avatar span {
  font-size: 18px;
}

.mini-name {
  margin: 0;
  color: #dbe9ff;
  font-size: 22px;
}

.mini-sub {
  margin: 4px 0 0;
  color: #8ea8d2;
}

.msg-btn {
  width: 100%;
  margin-top: 12px;
}

.active-card h4 {
  margin: 0 0 10px;
  color: #d6e8ff;
}

.active-user-row {
  display: flex;
  justify-content: space-between;
  color: #bed3f7;
  padding: 7px 0;
  border-bottom: 1px dashed rgba(88, 127, 198, 0.34);
}

.active-user-row:last-child {
  border-bottom: none;
}

.muted {
  color: #90a7ce;
}

.detail-box {
  color: #dbeafe;
}

.detail-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.detail-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  border: 2px solid rgba(104, 176, 255, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
}

.detail-avatar span {
  font-size: 24px;
}

.detail-author h3 {
  margin: 0;
  color: #deebff;
}

.detail-author .muted {
  margin-top: 4px;
}

.detail-content {
  margin-top: 12px;
  border-radius: 12px;
  border: 1px solid rgba(75, 127, 210, 0.42);
  background: rgba(6, 18, 44, 0.88);
  color: #c5d7f5;
  white-space: pre-wrap;
  line-height: 1.6;
  padding: 12px;
}

.detail-actions {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.comment-list {
  margin-top: 12px;
  border-radius: 12px;
  border: 1px solid rgba(74, 128, 214, 0.38);
  background: rgba(6, 18, 44, 0.84);
  padding: 12px;
}

.comment-list h4 {
  margin: 0 0 10px;
  color: #d9e9ff;
}

.comment-row {
  border-bottom: 1px solid rgba(77, 124, 192, 0.34);
  padding: 10px 0;
  display: flex;
  gap: 10px;
}

.comment-row:last-child {
  border-bottom: none;
}

.comment-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(106, 166, 241, 0.8);
}

.comment-avatar span {
  font-size: 17px;
}

.comment-main {
  flex: 1;
}

.comment-name {
  color: #8ed6ff;
  font-weight: 600;
}

.comment-content {
  margin-top: 3px;
  color: #c1d6f7;
  white-space: pre-wrap;
}

.comment-time {
  margin-top: 3px;
  color: #89a2ca;
  font-size: 12px;
}

.comment-editor {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.comment-editor :deep(.el-textarea__inner) {
  background: rgba(6, 18, 44, 0.88);
  border: 1px solid rgba(74, 124, 196, 0.42);
  color: #d2e1fa;
}

@media (max-width: 1100px) {
  .community-page {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 760px) {
  .feed-header {
    flex-direction: column;
    align-items: stretch;
  }

  .hero-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .header-actions {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
  }

  .search-input {
    width: 100%;
  }

  .post-card {
    grid-template-columns: 1fr;
  }

  .post-stats {
    flex-direction: row;
    flex-wrap: wrap;
  }
}
</style>



