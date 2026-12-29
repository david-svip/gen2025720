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

export default defineEventHandler(async (event) => {
  const date = getQuery(event).date

  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(new Date(`${date}T00:00:00.000Z`).getTime()) ||
    new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: "请提供有效的报告日期（YYYY-MM-DD）",
    })
  }

  const response = await apiGet<ConfluenceSearchResponse>("/content", {
    spaceKey: "AI",
    title: date,
    expand: "body.storage,space,version",
    limit: 1,
  })

  const page = response.results[0]

  if (!page) {
    throw createError({
      statusCode: 404,
      statusMessage: `未找到 AI 空间中日期为 ${date} 的报告`,
    })
  }

  return page
})
