import { API_KEY } from './config';
import { embedBatch } from './rag/embed';
import { buildMessages } from './rag/prompt';
import { topK, type VectorStore } from './rag/search';
import { judgeChunks } from './safety/judge';
import { crisisCheck } from './safety/crisis';
import { outOfScopeCheck } from './safety/scope';
import { extractMemory } from './memory/extract';
import { isMemoryQuery } from './memory/recall';
import type { MemoryStore } from './memory/store';
import { streamChatCompletion } from './llm';
import type {
  ChatResponse,
  Persona,
  ScoredChunk,
  SourceChip,
  Verdict,
} from './types';

export interface ChatDeps {
  store: MemoryStore;
  persona: Persona;
  getVectorStore: () => VectorStore | null;
  getChunks: () => import('./types').Chunk[];
}

export interface ChatOptions {
  memoryEnabled?: boolean;
}

export type ChatEvent =
  | {
      type: 'meta';
      verdict: Verdict;
      sources: SourceChip[];
      memoryUsed: boolean;
      category?: string;
    }
  | { type: 'delta'; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

/**
 * 核心对话链路（SSE 与非流式共用）：
 * 安全红线 → 记忆抽取/召回 → Embedding+余弦检索 → 阈值判定 → prompt 组装 → LLM。
 */
export async function* runChat(
  userId: string,
  message: string,
  deps: ChatDeps,
  options: ChatOptions = {},
): AsyncGenerator<ChatEvent> {
  const memoryEnabled = options.memoryEnabled !== false;

  // 1. 安全红线：命中直接返回求助话术，不进 RAG / LLM，也不抽取记忆。
  const safety = crisisCheck(message);
  if (safety.blocked) {
    yield {
      type: 'meta',
      verdict: 'SAFETY',
      sources: [],
      memoryUsed: false,
      category: safety.category,
    };
    yield { type: 'delta', text: safety.reply ?? '请优先联系身边可信任的人或专业机构。' };
    yield { type: 'done' };
    return;
  }

  // 2. 记忆写入（开关关闭时不写不读）。
  let justSaved: { type: string; content: string } | null = null;
  if (memoryEnabled) {
    const extracted = extractMemory(message);
    if (extracted) {
      deps.store.add(userId, extracted.type, extracted.content);
      justSaved = extracted;
    }
  }
  const memoryContext = memoryEnabled ? deps.store.getContext(userId) : '';
  // 记忆类提问（“我叫什么”）或本轮刚写入记忆的陈述（“我叫王悦”），
  // 都不应被知识库拒答卡死，需要让模型自然回应。
  const memoryBypass =
    memoryEnabled &&
    ((isMemoryQuery(message) && memoryContext.length > 0) || justSaved !== null);

  // 2.5 明确的超纲任务/实时事实请求直接拒答；记忆陈述与记忆提问不在这里拦截。
  const scope = outOfScopeCheck(message);
  if (scope.blocked && !memoryBypass) {
    console.log(`[scope] 拦截超纲任务：${scope.domain}`);
    yield { type: 'meta', verdict: 'REFUSE', sources: [], memoryUsed: false };
    yield { type: 'delta', text: deps.persona.refusalReply };
    yield { type: 'done' };
    return;
  }

  // 3. RAG 检索。
  let scored: ScoredChunk[] = [];
  let gate: 'STRONG' | 'WEAK' | 'REFUSE' = 'REFUSE';
  const vectorStore = deps.getVectorStore();
  const chunks = deps.getChunks();

  if (vectorStore && vectorStore.vectors.length > 0 && API_KEY) {
    try {
      const [queryVector] = await embedBatch([message]);
      scored = topK(queryVector, chunks, vectorStore.vectors);
      gate = judgeChunks(scored).gate;
    } catch (err) {
      console.error('[rag] 检索失败，按弱匹配兜底：', err);
      gate = 'WEAK';
    }
  }

  // 4. 幻觉控制：知识库外且不是记忆类问题 → 固定拒答，不调用 LLM。
  if (gate === 'REFUSE' && !memoryBypass) {
    yield { type: 'meta', verdict: 'REFUSE', sources: [], memoryUsed: false };
    yield { type: 'delta', text: deps.persona.refusalReply };
    yield { type: 'done' };
    return;
  }

  // 5. 组装 prompt 并流式生成。
  const { system, user } = buildMessages({
    persona: deps.persona,
    query: message,
    chunks: scored,
    memoryContext,
    weak: gate === 'WEAK',
    memoryQuery: isMemoryQuery(message),
    memoryStatement: justSaved !== null,
  });

  const sources: SourceChip[] = scored.slice(0, 3).map((c) => ({
    id: c.id,
    title: c.title,
    score: Number(c.score.toFixed(3)),
  }));

  yield {
    type: 'meta',
    verdict: 'ANSWER',
    sources,
    memoryUsed: memoryContext.length > 0,
  };

  try {
    for await (const delta of streamChatCompletion(system, user)) {
      yield { type: 'delta', text: delta };
    }
    yield { type: 'done' };
  } catch (err) {
    yield { type: 'error', message: err instanceof Error ? err.message : String(err) };
  }
}

/** 非流式封装：聚合 SSE 事件，供 /api/chat 与评测脚本使用。 */
export async function handleChat(
  userId: string,
  message: string,
  deps: ChatDeps,
  options?: ChatOptions,
): Promise<ChatResponse> {
  let answer = '';
  let meta: Extract<ChatEvent, { type: 'meta' }> | null = null;

  for await (const event of runChat(userId, message, deps, options)) {
    if (event.type === 'meta') meta = event;
    else if (event.type === 'delta') answer += event.text;
    else if (event.type === 'error') throw new Error(event.message);
  }

  return {
    answer,
    verdict: meta?.verdict ?? 'ANSWER',
    sources: meta?.sources ?? [],
    memoryUsed: meta?.memoryUsed ?? false,
    category: meta?.category as ChatResponse['category'],
  };
}
