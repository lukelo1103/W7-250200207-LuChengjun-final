/** 带超时与指数退避重试的 fetch，用于容忍模型接口偶发 429/5xx。 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
  ) {
    super(`HTTP ${status}：${body.slice(0, 300)}`);
    this.name = 'HttpError';
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface FetchWithRetryOptions {
  retries?: number;
  timeoutMs?: number;
  retryStatuses?: number[];
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  options: FetchWithRetryOptions = {},
): Promise<Response> {
  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 90_000;
  const retryStatuses = new Set(options.retryStatuses ?? [408, 429, 500, 502, 503, 504]);

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (res.ok) return res;

      const body = await res.text().catch(() => '');
      if (retryStatuses.has(res.status) && attempt < retries) {
        await sleep(700 * 2 ** attempt);
        continue;
      }
      throw new HttpError(res.status, body);
    } catch (err) {
      // 4xx（除 429）等业务错误不需要重试。
      if (err instanceof HttpError) throw err;

      lastError = err;
      if (attempt < retries) {
        await sleep(700 * 2 ** attempt);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('请求失败');
}
