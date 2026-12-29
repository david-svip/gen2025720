
import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
} from "axios";

import "dotenv/config";

const BASE_URL = process.env.CONFLUENCE_BASE_URL;

if (!BASE_URL) {
  throw new Error("缺少 CONFLUENCE_BASE_URL 配置");
}

const AUTH_TYPE = process.env.CONFLUENCE_AUTH || "none";

const TIMEOUT = Number(
  process.env.REQUEST_TIMEOUT || 30000
);

const MAX_RETRIES = Number(
  process.env.MAX_RETRIES || 3
);

function getAuthConfig() {
  if (AUTH_TYPE === "none") {
    return {};
  }

  if (AUTH_TYPE === "pat") {
    const token = process.env.CONFLUENCE_PAT;

    if (!token) {
      throw new Error("缺少 CONFLUENCE_PAT");
    }

    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  }

  if (AUTH_TYPE === "basic") {
    const username = process.env.CONFLUENCE_USERNAME;
    const password = process.env.CONFLUENCE_PASSWORD;

    if (!username || !password) {
      throw new Error("缺少用户名或密码");
    }

    return {
      auth: {
        username,
        password,
      },
    };
  }

  throw new Error(`不支持的认证方式: ${AUTH_TYPE}`);
}

const apiBase = `${BASE_URL.replace(/\/+$/, "")}/rest/api`;

const authConfig = getAuthConfig();

const client: AxiosInstance = axios.create({
  baseURL: apiBase,
  timeout: TIMEOUT,
  ...authConfig,
  headers: {
    Accept: "application/json",
    ...authConfig.headers,
  },
});

// 错误处理
function handleError(error: unknown): never {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;

    if (status === 401) {
      if (AUTH_TYPE === "none") {
        throw new Error(
          "匿名访问失败：请确认 Confluence 已允许匿名访问该页面及 REST API"
        );
      }

      throw new Error(
        "认证失败：请检查 Token、用户名或密码"
      );
    }

    if (status === 403) {
      throw new Error(
        "权限不足：请确认当前 Confluence 访问方式可以读取该资源"
      );
    }

    if (status === 404) {
      throw new Error(
        "接口不存在：请检查 Confluence 地址或 API 路径"
      );
    }

    throw new Error(
      `Confluence API 请求失败: ${status || "网络错误"} - ${error.message}`
    );
  }

  throw error;
}

// 自动重试
async function request<T>(
  config: AxiosRequestConfig,
  retries = MAX_RETRIES
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await client.request<T>(config);
      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;

      const status = axiosError.response?.status;

      const retryable =
        !status ||
        status === 429 ||
        status >= 500;

      if (!retryable || attempt >= retries) {
        handleError(error);
      }

      const retryAfter = Number(
        axiosError.response?.headers?.["retry-after"]
      );

      const delay = retryAfter > 0
        ? retryAfter * 1000
        : Math.min(1000 * 2 ** attempt, 10000);

      console.warn(
        `请求失败，${delay}ms 后重试 (${attempt + 1}/${retries})`
      );

      await new Promise(resolve =>
        setTimeout(resolve, delay)
      );
    }
  }
}

// GET 请求
export async function apiGet<T>(
  path: string,
  params?: Record<string, unknown>
): Promise<T> {
  return request<T>({
    method: "GET",
    url: path,
    params,
  });
}

// GET 下一页完整 URL
export async function apiGetNext<T>(
  nextUrl: string
): Promise<T> {
  const target = new URL(nextUrl, `${apiBase}/`);

  // 防止服务器返回异常分页链接导致 Token 泄漏
  const trusted = new URL(`${apiBase}/`);

  if (target.origin !== trusted.origin) {
    throw new Error("分页链接指向非 Confluence 服务器，已拒绝请求");
  }

  return request<T>({
    method: "GET",
    url: target.toString(),
  });
}

export { client };
