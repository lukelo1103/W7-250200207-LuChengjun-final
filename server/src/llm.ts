import { API_KEY, CHAT_MODEL, CHAT_URL } from './config';
import { fetchWithRetry } from './http';

const MOCK = process.env.MOCK_LLM === '1';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ensureApiKey(): void {
  if (!API_KEY || API_KEY.includes('替换成你自己的key')) {
    throw new Error('缺少 SILICONFLOW_API_KEY，无法调用对话模型');
  }
}

/** 非流式对话（评测脚本 /api/chat 使用）。 */
export async function chatCompletion(system: string, user: string): Promise<string> {
  if (MOCK) return mockReply(system, user);
  ensureApiKey();

  const res = await fetchWithRetry(
    CHAT_URL,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.4,
        stream: false,
      }),
    },
    { retries: 2, timeoutMs: 90_000 },
  );

  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return json.choices?.[0]?.message?.content?.trim() ?? '（模型没有返回内容）';
}

/** 流式对话：逐 token yield，供 SSE 转发，实现打字机效果。 */
export async function* streamChatCompletion(
  system: string,
  user: string,
): AsyncGenerator<string> {
  if (MOCK) {
    const text = await mockReply(system, user);
    for (const ch of text) {
      await sleep(12);
      yield ch;
    }
    return;
  }

  ensureApiKey();

  const res = await fetchWithRetry(
    CHAT_URL,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.4,
        stream: true,
      }),
    },
    { retries: 2, timeoutMs: 90_000 },
  );

  if (!res.body) {
    throw new Error('Chat 流式接口没有返回响应体');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let newlineIndex = buffer.indexOf('\n');
    while (newlineIndex >= 0) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);
      newlineIndex = buffer.indexOf('\n');

      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;

      try {
        const json = JSON.parse(payload) as {
          choices?: { delta?: { content?: string } }[];
        };
        const delta = json.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch {
        // 忽略心跳/不完整分片
      }
    }
  }
}

/** 无 Key 时的本地冒烟回复，仅用于验证链路，禁止用于正式评测。 */
async function mockReply(system: string, user: string): Promise<string> {
  const memoryLine = user
    .split('\n')
    .find((l) => l.startsWith('- 姓名/称呼') || l.startsWith('- 偏好') || l.startsWith('- 近况'));
  if (user.includes('询问用户自己的信息') && memoryLine) {
    return `（本地模拟）我记得你呀，${memoryLine.replace('- 姓名/称呼：', '').split('；')[0]}。`;
  }
  const contextStart = user.indexOf('【知识库资料】');
  const contextEnd = user.indexOf('【用户当前消息】');
  const context = contextStart >= 0 && contextEnd > contextStart
    ? user.slice(contextStart, contextEnd)
    : '';
  const firstPara = context.split('\n').find((l) => l && !l.startsWith('【') && !l.startsWith('⚠️') && !l.startsWith('[') && !l.startsWith('来源') && !l.startsWith('标题') && l.length > 20);
  return firstPara
    ? `（本地模拟回复，配置真实 Key 后由大模型生成）${firstPara.slice(0, 120)}……`
    : '（本地模拟回复）当前没有检索到足够资料，正式环境会按拒答规则处理。';
}
