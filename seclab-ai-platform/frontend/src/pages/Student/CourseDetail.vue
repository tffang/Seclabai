<template>
  <Layout>
    <div class="course-detail-page" v-loading="loading">
      <section class="hero-grid">
        <article class="video-panel">
          <div class="panel-head">
            <h1>{{ course.title || '课程详情' }}</h1>
            <el-tag size="small" type="success">{{ statusText(course.status) }}</el-tag>
          </div>

          <div class="video-box">
            <video v-if="course.video_url" :src="course.video_url" controls class="video-player" preload="metadata" />
            <el-empty v-else description="暂无课程视频" />
          </div>
        </article>

        <aside class="intro-panel">
          <h3>相关视频简介</h3>
          <p v-for="(paragraph, index) in videoIntroParagraphs" :key="`intro-${index}`" class="intro-paragraph">
            {{ paragraph }}
          </p>

          <div class="summary-grid">
            <div class="summary-item">
              <span>授课教师</span>
              <strong>{{ course.teacher_name || '未设置' }}</strong>
            </div>
            <div class="summary-item">
              <span>选择题总数</span>
              <strong>{{ quizStats.total }} 题</strong>
            </div>
            <div class="summary-item">
              <span>已答题目</span>
              <strong>{{ quizStats.answered }} 题</strong>
            </div>
            <div class="summary-item">
              <span>答对题目</span>
              <strong>{{ quizStats.correct }} 题</strong>
            </div>
          </div>

          <div class="summary-progress">
            <div class="progress-head">
              <span>学习进度</span>
              <strong>{{ quizStats.progress }}%</strong>
            </div>
            <el-progress :percentage="quizStats.progress" :show-text="false" :stroke-width="8" />
          </div>

          <div class="download-row">
            <el-button
              type="primary"
              :disabled="!course.ppt_url"
              :loading="downloadLoadingType === 'ppt'"
              @click="downloadResource('ppt')"
            >
              下载课程PPT
            </el-button>
            <el-button
              type="primary"
              plain
              :disabled="!course.manual_url"
              :loading="downloadLoadingType === 'manual'"
              @click="downloadResource('manual')"
            >
              下载实验手册
            </el-button>
          </div>
        </aside>
      </section>

      <section class="bottom-card">
        <header class="quiz-headline">
          <h3>课程练习（选择题）</h3>
          <p>选择方块选项后提交，系统会在后端按数据库答案判题。</p>
        </header>

        <div class="quiz-wrap">
          <div class="quiz-stats">
            <div class="stat-cell">
              <span>总题数</span>
              <strong>{{ quizStats.total }}</strong>
            </div>
            <div class="stat-cell">
              <span>已作答</span>
              <strong>{{ quizStats.answered }}</strong>
            </div>
            <div class="stat-cell">
              <span>答对</span>
              <strong>{{ quizStats.correct }}</strong>
            </div>
          </div>

          <article v-for="(question, index) in quizQuestions" :key="question.id" class="quiz-question">
            <div class="question-title">
              <span class="index">Q{{ index + 1 }}</span>
              <h4>{{ question.title || `第${index + 1}题` }}</h4>
            </div>

            <p class="question-text">{{ question.question_text }}</p>

            <div class="option-grid">
              <button
                v-for="opt in question.options"
                :key="`${question.id}-${opt.key}`"
                type="button"
                :class="[
                  'option-block',
                  selectedOptions[question.id] === opt.key ? 'active' : '',
                  answerMap[question.id] && answerMap[question.id].correct_option === opt.key ? 'state-answer' : '',
                  answerMap[question.id] &&
                  selectedOptions[question.id] === opt.key &&
                  !answerMap[question.id].is_correct
                    ? 'state-wrong'
                    : ''
                ]"
                @click="selectOption(question.id, opt.key)"
              >
                <span class="option-key">{{ opt.key }}</span>
                <span class="option-text">{{ opt.text }}</span>
              </button>
            </div>

            <div class="answer-row">
              <el-button
                type="primary"
                :loading="submitLoadingQuestionId === question.id"
                @click="submitAnswer(question.id)"
              >
                提交答案
              </el-button>
              <span
                v-if="answerMap[question.id]"
                :class="['answer-result', answerMap[question.id].is_correct ? 'ok' : 'bad']"
              >
                {{ answerMap[question.id].is_correct ? '回答正确' : `回答错误（正确答案 ${answerMap[question.id].correct_option}）` }}
              </span>
            </div>

            <p v-if="answerMap[question.id]?.analysis" class="analysis">
              解析：{{ answerMap[question.id].analysis }}
            </p>
          </article>

          <el-empty v-if="quizQuestions.length === 0" description="当前课程暂未配置选择题" />
        </div>
      </section>
    </div>
  </Layout>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import Layout from './Layout.vue'
import {
  downloadCourseResource,
  getCourseById,
  getCourseQuizQuestions,
  submitCourseQuizAnswer
} from '../../api/course'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const submitLoadingQuestionId = ref(null)
const downloadLoadingType = ref('')

const course = reactive({
  id: null,
  title: '',
  description: '',
  status: 'published',
  video_url: '',
  ppt_url: '',
  manual_url: '',
  teacher_name: ''
})

const quizQuestions = ref([])
const quizStats = ref({
  total: 0,
  answered: 0,
  correct: 0,
  progress: 0
})
const selectedOptions = ref({})
const answerMap = ref({})

const videoIntroParagraphs = computed(() => {
  const title = course.title || '本课程'
  const plainDesc = String(course.description || '')
    .replace(/^简介\s*[:：]?\s*/i, '')
    .trim()

  const core = plainDesc || `本课程将围绕核心漏洞场景展开，从攻击原理、利用链构造到防御修复策略进行完整讲解。`

  return [
    `本节视频聚焦《${title}》的关键知识点。${core}。视频会按照“背景 -> 原理 -> 漏洞复现 -> 防护落地”的节奏推进，帮助你把碎片化知识串成完整的攻击与防守链路。`,
    `建议先完整观看一遍视频，再结合下方题目进行二次学习。第二轮学习时，重点记录攻击前置条件、触发点、关键日志特征以及可复用的修复基线，这样在实验环节定位问题会更快。`,
    `完成视频学习后，你可以直接下载课程PPT和实验手册，按步骤复现实验并提交题目答案。题目答案由后端接口基于数据库进行判定，确保学习记录、正确率和进度统计都和真实作答保持一致。`
  ]
})

function statusText(status) {
  if (status === 'draft') return '草稿'
  if (status === 'unpublished') return '已下线'
  return '已发布'
}

function applyQuizPayload(payload) {
  const data = payload || {}
  quizQuestions.value = Array.isArray(data.questions) ? data.questions : []
  answerMap.value = data.answers || {}
  quizStats.value = data.stats || {
    total: 0,
    answered: 0,
    correct: 0,
    progress: 0
  }

  const nextSelections = {}
  Object.entries(answerMap.value).forEach(([questionId, answer]) => {
    nextSelections[Number(questionId)] = answer.selected_option
  })
  selectedOptions.value = nextSelections
}

async function loadCourseData() {
  loading.value = true
  try {
    const courseId = Number(route.params.id)
    const [courseResp, quizResp] = await Promise.all([
      getCourseById(courseId),
      getCourseQuizQuestions(courseId)
    ])

    Object.assign(course, courseResp?.data || {})
    applyQuizPayload(quizResp?.data)
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '课程数据加载失败')
    router.push('/student/courses')
  } finally {
    loading.value = false
  }
}

async function downloadResource(type) {
  const hasResource = type === 'ppt' ? !!course.ppt_url : !!course.manual_url
  if (!hasResource) {
    ElMessage.warning(type === 'ppt' ? '课程PPT暂未上传' : '实验手册暂未上传')
    return
  }

  downloadLoadingType.value = type
  try {
    const courseId = Number(route.params.id)
    await downloadCourseResource(courseId, type, course.title)
    ElMessage.success(type === 'ppt' ? '课程PPT下载已开始' : '实验手册下载已开始')
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '资源下载失败')
  } finally {
    downloadLoadingType.value = ''
  }
}

function selectOption(questionId, optionKey) {
  selectedOptions.value = {
    ...selectedOptions.value,
    [questionId]: optionKey
  }
}

async function submitAnswer(questionId) {
  const selectedOption = selectedOptions.value[questionId]
  if (!selectedOption) {
    ElMessage.warning('请先选择一个选项再提交')
    return
  }

  submitLoadingQuestionId.value = questionId
  try {
    const courseId = Number(route.params.id)
    const response = await submitCourseQuizAnswer(courseId, {
      question_id: questionId,
      selected_option: selectedOption
    })

    const result = response?.data || {}
    answerMap.value = {
      ...answerMap.value,
      [questionId]: {
        selected_option: result.selected_option,
        is_correct: !!result.is_correct,
        correct_option: result.correct_option,
        analysis: result.analysis || ''
      }
    }
    if (result.stats) {
      quizStats.value = result.stats
    }

    ElMessage.success(result.is_correct ? '回答正确，继续加油' : '已提交，查看解析后再试下一题')
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '提交答案失败')
  } finally {
    submitLoadingQuestionId.value = null
  }
}

onMounted(loadCourseData)

watch(
  () => route.params.id,
  () => loadCourseData()
)
</script>

<style scoped>
.course-detail-page {
  max-width: 1480px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.hero-grid {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 16px;
}

.video-panel,
.intro-panel,
.bottom-card {
  border-radius: 16px;
  border: 1px solid rgba(68, 129, 233, 0.35);
  background: linear-gradient(180deg, rgba(5, 20, 55, 0.95), rgba(3, 15, 42, 0.98));
  box-shadow: 0 14px 30px rgba(2, 9, 29, 0.36);
}

.video-panel {
  padding: 16px;
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.panel-head h1 {
  margin: 0;
  font-size: 30px;
  color: #e4eeff;
}

.video-box {
  border-radius: 12px;
  border: 1px solid rgba(88, 146, 245, 0.32);
  overflow: hidden;
  background: rgba(2, 8, 26, 0.8);
}

.video-player {
  width: 100%;
  min-height: 460px;
  max-height: 600px;
  display: block;
  background: #000;
}

.intro-panel {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.intro-panel h3 {
  margin: 0;
  color: #dfebff;
  font-size: 20px;
}

.intro-paragraph {
  margin: 0;
  color: #b6caec;
  line-height: 1.8;
  text-align: justify;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(120px, 1fr));
  gap: 8px 12px;
  margin-top: 6px;
}

.summary-item {
  display: flex;
  justify-content: space-between;
  color: #b6caec;
  gap: 10px;
}

.summary-item strong {
  color: #e8f2ff;
  text-align: right;
}

.summary-progress {
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid rgba(78, 132, 220, 0.3);
}

.progress-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  color: #bfd2f2;
}

.download-row {
  margin-top: 8px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.bottom-card {
  padding: 14px;
}

.quiz-headline {
  margin-bottom: 12px;
}

.quiz-headline h3 {
  margin: 0;
  color: #e4eeff;
  font-size: 21px;
}

.quiz-headline p {
  margin: 6px 0 0;
  color: #9db6dd;
  font-size: 13px;
}

.quiz-wrap {
  display: grid;
  gap: 12px;
}

.quiz-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(100px, 1fr));
  gap: 10px;
}

.stat-cell {
  border-radius: 10px;
  border: 1px solid rgba(88, 146, 245, 0.28);
  background: rgba(6, 21, 52, 0.75);
  padding: 10px;
}

.stat-cell span {
  color: #9fb6df;
  font-size: 13px;
}

.stat-cell strong {
  display: block;
  color: #e5efff;
  font-size: 24px;
}

.quiz-question {
  border-radius: 12px;
  border: 1px solid rgba(82, 139, 230, 0.32);
  background: rgba(6, 21, 52, 0.72);
  padding: 12px;
}

.question-title {
  display: flex;
  gap: 10px;
  align-items: center;
}

.question-title .index {
  min-width: 38px;
  height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(58, 122, 223, 0.25);
  color: #d5e6ff;
  font-size: 12px;
}

.question-title h4 {
  margin: 0;
  color: #e4efff;
}

.question-text {
  margin: 8px 0 10px;
  color: #b4c8e8;
  line-height: 1.7;
}

.option-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(220px, 1fr));
  gap: 10px;
}

.option-block {
  border: 1px solid rgba(99, 146, 223, 0.4);
  border-radius: 12px;
  background: rgba(11, 30, 69, 0.72);
  min-height: 68px;
  padding: 10px 12px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  text-align: left;
  color: #cfe0ff;
  transition: all 0.18s ease;
  cursor: pointer;
}

.option-block:hover {
  border-color: rgba(140, 184, 255, 0.9);
  background: rgba(16, 39, 86, 0.86);
  transform: translateY(-1px);
}

.option-block.active {
  border-color: rgba(114, 184, 255, 0.98);
  background: rgba(22, 56, 116, 0.92);
  box-shadow: inset 0 0 0 1px rgba(96, 165, 250, 0.5);
}

.option-block.state-answer {
  border-color: rgba(83, 202, 128, 0.9);
}

.option-block.state-wrong {
  border-color: rgba(243, 123, 123, 0.9);
}

.option-key {
  min-width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid rgba(135, 178, 248, 0.6);
  background: rgba(31, 77, 149, 0.52);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 13px;
}

.option-text {
  flex: 1;
  line-height: 1.55;
  font-size: 14px;
}

.answer-row {
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.answer-result {
  font-size: 13px;
}

.answer-result.ok {
  color: #5bd38c;
}

.answer-result.bad {
  color: #f59e9e;
}

.analysis {
  margin: 8px 0 0;
  color: #9db8e0;
  font-size: 13px;
}

@media (max-width: 1180px) {
  .hero-grid {
    grid-template-columns: 1fr;
  }

  .video-player {
    min-height: 320px;
  }
}

@media (max-width: 860px) {
  .summary-grid {
    grid-template-columns: 1fr;
  }

  .quiz-stats {
    grid-template-columns: 1fr;
  }

  .option-grid {
    grid-template-columns: 1fr;
  }
}
</style>
