import { apiGet } from "~/business/confluence.client"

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

interface ConfluenceSearchResponse {
  results: ConfluencePage[]
}

interface DatedReport {
  date: string
  page: ConfluencePage
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const start = query.start
  const end = query.end

  if (
    !isValidDate(start) ||
    !isValidDate(end) ||
    start > end ||
    (Date.parse(`${end}T00:00:00.000Z`) -
      Date.parse(`${start}T00:00:00.000Z`)) / 86400000 >= 31
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: "请提供有效且不超过 31 天的报告日期范围",
    })
  }

  const dates: string[] = []
  const current = new Date(`${start}T00:00:00.000Z`)
  const last = new Date(`${end}T00:00:00.000Z`)

  while (current <= last) {
    dates.push(current.toISOString().slice(0, 10))
    current.setUTCDate(current.getUTCDate() + 1)
  }

  const reports: DatedReport[] = []
  const missingDates: string[] = []

  for (let index = 0; index < dates.length; index += 5) {
    const batch = await Promise.all(
      dates.slice(index, index + 5).map(async (date) => {
        const response = await apiGet<ConfluenceSearchResponse>("/content", {
          spaceKey: "AI",
          title: date,
          expand: "body.storage,space,version",
          limit: 1,
        })

        return {
          date,
          page: response.results[0],
        }
      }),
    )

    for (const result of batch) {
      if (result.page) {
        reports.push({
          date: result.date,
          page: result.page,
        })
      } else {
        missingDates.push(result.date)
      }
    }
  }

  return {
    reports,
    missingDates,
  }
})
