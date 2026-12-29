<template>
  <main class="report-daily">
    <form class="page-form" @submit.prevent="readRange()">
      <input
        id="reporter-name"
        v-model.trim="reporterName"
        aria-label="用户名"
        type="text"
        placeholder="输入用户名"
        required
      >
      <button type="button" :disabled="loading" @click="readPeriod('weekly')">
        周报
      </button>
      <button type="button" :disabled="loading" @click="readPeriod('monthly')">
        月报
      </button>
      
    </form>

    <p v-if="errorMessage" class="error" role="alert">
      {{ errorMessage }}
    </p>

    <article v-if="resultHeading" class="page-content">
      <h2>{{ resultHeading }}</h2>
      <p v-if="missingDates.length" class="page-meta">
        以下日期没有日报：{{ missingDates.join('、') }}
      </p>
      <p v-if="invalidDates.length" class="error">
        以下日期的日报格式无法解析：{{ invalidDates.join('；') }}
      </p>
      <p v-if="!reports.length">该时间范围内没有可展示的日报。</p>
      <ol v-if="allGoals.length" class="goal-list">
        <li v-for="(goal, index) in allGoals" :key="`${index}-${goal.number}`">
          <span class="task-number">{{ formatTaskNumber(index) }}</span>
          <span>{{ goal.content }}</span>
        </li>
      </ol>
      <section v-if="allBugGoals.length" class="bug-list">
        <h3>Bug 列表</h3>
        <ol class="goal-list">
          <li v-for="(bug, index) in allBugGoals" :key="`${index}-${bug.number}`">
            <span class="task-number">{{ formatTaskNumber(index) }}</span>
            <span>{{ bug.content }}
              <!--
              <time :datetime="bug.date">{{ bug.date }}</time>
              -->
            </span>
          </li>
        </ol>
      </section>
    </article>
  </main>
</template>

<script setup lang="ts">
interface ReportGoal {
  number: number
  content: string
}

interface ConfluencePage {
  title: string
  space: {
    name: string
  }
  version: {
    number: number
  }
  body: {
    storage: {
      value: string
    }
  }
}

interface ReportView {
  date: string
  title: string
  spaceName: string
  version: number
  goals: ReportGoal[]
  bugGoals: ReportGoal[]
}

interface PeriodResponse {
  reports: Array<{
    date: string
    page: ConfluencePage
  }>
  missingDates: string[]
}

function getYesterdayDate() {
  const date = new Date()
  date.setDate(date.getDate() - 1)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

const startDate = ref(getYesterdayDate())
const endDate = ref(getYesterdayDate())
const reporterName = ref('')
const reports = ref<ReportView[]>([])
const missingDates = ref<string[]>([])
const invalidDates = ref<string[]>([])
const resultHeading = ref('')
const loading = ref(false)
const errorMessage = ref('')
const allGoals = computed(() => reports.value.flatMap(report => report.goals))
const allBugGoals = computed(() =>
  reports.value.flatMap(report =>
    report.bugGoals.map(bug => ({ ...bug, date: report.date })),
  ),
)

function formatTaskNumber(index: number) {
  return String(index + 1).padStart(3, '0')
}

function getTextWithLineBreaks(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? ''
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return ''
  }

  const element = node as Element
  if (element.tagName === 'BR') {
    return '\n'
  }

  const content = Array.from(element.childNodes)
    .map(getTextWithLineBreaks)
    .join('')
  return /^(P|DIV|LI|TR|H[1-6])$/.test(element.tagName)
    ? `\n${content}\n`
    : content
}

function parsePage(
  date: string,
  page: ConfluencePage,
  reporter: string,
): ReportView {
  const document = new DOMParser().parseFromString(
    page.body.storage.value,
    'text/html',
  )
  let rawText: string | undefined
  let rawLines = ''
  const qDoc = document.querySelectorAll('table.relative-table.wrapped');
  for (const table of qDoc) {
    for (const row of table.rows) {
      const cells = Array.from(row.cells)
      if (
        cells.length >= 4 &&
        cells[1].textContent?.trim().toLowerCase() === reporter.toLowerCase()
      ) {
        rawText = cells[2].textContent?.trim() ?? ''
        rawLines = getTextWithLineBreaks(cells[2]).trim()
        break
      }
    }
    if (rawText !== undefined) {
      break
    }
  }

  if (rawText === undefined) {
    throw new Error(`未找到姓名为“${reporter}”的日报行`)
  }

  const rawLinesBeforePlan = rawLines.split(/\r?\n/)
  const tomorrowPlanIndex = rawLinesBeforePlan.findIndex(line =>
    line.includes('明日计划'),
  )
  const reportLines = tomorrowPlanIndex === -1
    ? rawLinesBeforePlan
    : rawLinesBeforePlan.slice(0, tomorrowPlanIndex)
  const goals: ReportGoal[] = []
  const bugGoals: ReportGoal[] = []
  let section: 'task' | 'bug' | null = null
  let currentGoal: ReportGoal | undefined

  for (const rawLine of reportLines) {
    const line = rawLine.replace(
      /(?:\d+(?:\.\d+)?\s*[%％]|百分之\s*\d+(?:\.\d+)?)/g,
      '',
    ).replace(/\s+/g, ' ').trim()

    if (!line) {
      continue
    }

    const target = line.match(/^目标\s*(\d+)\s*[、:：]?\s*(.*)$/)
    if (target) {
      const number = Number(target[1])
      const content = target[2].trim()

      if (/^Bug(?:修复)?[：:]?$/i.test(content)) {
        section = 'bug'
        currentGoal = undefined
      } else {
        section = 'task'
        currentGoal = { number, content }
        if (content) {
          goals.push(currentGoal)
        }
      }
      continue
    }

    if (/(?:版本号|整体进度|AI使用度)/i.test(line)) {
      continue
    }

    if (section === 'bug') {
      if (!/^(?:Bug(?:修复)?[：:]?)$/i.test(line)) {
        bugGoals.push({
          number: bugGoals.length + 1,
          content: line,
        })
      }
    } else if (section === 'task' && currentGoal) {
      if (!currentGoal.content) {
        currentGoal.content = line
        goals.push(currentGoal)
      } else {
        currentGoal.content = `${currentGoal.content} ${line}`
      }
    }
  }

  if (!goals.length && !bugGoals.length) {
    throw new Error('未找到可解析的任务或 Bug 条目')
  }

  return {
    date,
    title: page.title,
    spaceName: page.space.name,
    version: page.version.number,
    goals,
    bugGoals,
  }
}

function clearResults() {
  reports.value = []
  missingDates.value = []
  invalidDates.value = []
  resultHeading.value = ''
  errorMessage.value = ''
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
}

async function readRange(title = '日报') {
  if (!reporterName.value) {
    errorMessage.value = '请输入姓名'
    return
  }

  if (!isValidDate(startDate.value) || !isValidDate(endDate.value)) {
    errorMessage.value = '请选择有效的开始和结束日期'
    return
  }

  const duration = (
    Date.parse(`${endDate.value}T00:00:00.000Z`) -
    Date.parse(`${startDate.value}T00:00:00.000Z`)
  ) / 86400000

  if (duration < 0 || duration >= 31) {
    errorMessage.value = '日期范围必须从开始日期起，且不超过 31 天'
    return
  }

  loading.value = true
  clearResults()

  try {
    const result = await $fetch<PeriodResponse>(
      '/api/confluence/report-range',
      {
        query: {
          start: startDate.value,
          end: endDate.value,
        },
      },
    )
    missingDates.value = result.missingDates
    for (const item of result.reports) {
      try {
        reports.value.push(parsePage(item.date, item.page, reporterName.value))
      } catch {
        invalidDates.value.push(item.date)
      }
    }
    resultHeading.value = `${title} · ${startDate.value} 至 ${endDate.value}`
  } catch (error) {
    errorMessage.value = error instanceof Error
      ? error.message
      : '读取日期范围内的日报失败'
  } finally {
    loading.value = false
  }
}

function formatDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

async function readPeriod(period: 'weekly' | 'monthly') {
  const today = new Date()
  let start: Date
  let end: Date

  if (period === 'weekly') {
    start = new Date(today)
    start.setDate(today.getDate() - today.getDay())
    end = new Date(start)
    end.setDate(start.getDate() + 5)
  } else {
    start = new Date(today.getFullYear(), today.getMonth(), 1)
    end = today
  }

  startDate.value = formatDate(start)
  endDate.value = formatDate(end)
  await readRange(period === 'weekly' ? '周报' : '月报')
}
</script>

<style scoped>
.report-daily {
  max-width: 900px;
  margin: 0 auto;
  padding: 24px;
}

.page-form {
  display: flex;
  align-items: center;
  gap: 12px;
}

.page-form input {
  min-width: 240px;
  padding: 8px;
}
#reporter-name{
  width:102px;
  min-width:0;
}
.page-form button {
  padding: 8px 16px;
  cursor: pointer;
}

.page-form button:disabled {
  cursor: wait;
}

.error {
  color: #c00;
}

.page-meta {
  color: #666;
}

.goal-list li {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
}

.goal-list {
  padding-left: 0;
  list-style: none;
}

.task-number {
  flex: 0 0 32px;
  font-variant-numeric: tabular-nums;
}

.goal-list span {
  white-space: pre-wrap;
}
</style>
