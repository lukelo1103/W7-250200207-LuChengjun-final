import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, DATA_RESOLVE_DEBUG, PORT } from './config';
import { MemoryStore } from './memory/store';
import { buildChunks } from './rag/chunk';
import type { VectorStore } from './rag/search';
import { handleChat, runChat, type ChatDeps } from './chat';
import type { Chunk, Persona } from './types';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// EdgeOne Cloud Functions 以 /api 作为函数挂载前缀，部分运行时会剥离该前缀。
// 若进入 Express 的路径缺少 /api（如 /chat/stream），统一补回，保证两种转发行为都能命中路由。
app.use((req, _res, next) => {
  if (/^\/(health|chat(?:\/stream)?|admin\/reload)(?:\?|$)/.test(req.url)) {
    req.url = `/api${req.url}`;
  }
  next();
});

const webDir = path.resolve(process.cwd(), '../web');
app.use(express.static(webDir));

const FALLBACK_PERSONA = {
  botName: '心晴陪伴',
  welcome: '你好，我是心晴陪伴。',
} as unknown as Persona;

function loadPersona(): Persona {
  try {
    const file = path.join(DATA_DIR, 'persona.json');
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Persona;
  } catch (err) {
    // Serverless 数据目录异常时也不能让整个函数冷启动崩溃（否则全路由 502）。
    console.error(
      '[persona] 加载失败，使用内置默认人设：',
      err instanceof Error ? err.message : String(err),
    );
    return FALLBACK_PERSONA;
  }
}

const persona = loadPersona();
const store = new MemoryStore();

let chunks: Chunk[] = [];
let vectorStore: VectorStore | null = null;

function loadKnowledge(): void {
  chunks = buildChunks();
  const vectorFile = path.join(DATA_DIR, 'vectors.json');
  if (fs.existsSync(vectorFile)) {
    vectorStore = JSON.parse(fs.readFileSync(vectorFile, 'utf8')) as VectorStore;
    console.log(`[knowledge] chunks=${chunks.length}, vectors=${vectorStore?.count ?? 0}`);
  } else {
    vectorStore = null;
    console.warn('[knowledge] 未找到 data/vectors.json，请先运行 npm run rag:embed');
  }
}

try {
  loadKnowledge();
} catch (err) {
  console.error(
    '[knowledge] 初始化失败，降级为空知识库：',
    err instanceof Error ? err.message : String(err),
  );
  chunks = [];
  vectorStore = null;
}

const deps: ChatDeps = {
  store,
  persona,
  getChunks: () => chunks,
  getVectorStore: () => vectorStore,
};

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    bot: persona.botName,
    chunks: chunks.length,
    vectors: vectorStore?.count ?? 0,
    dataHit: DATA_RESOLVE_DEBUG.hit,
    dataDir: DATA_DIR,
    cwd: DATA_RESOLVE_DEBUG.cwd,
    rawDirExists: fs.existsSync(path.join(DATA_DIR, 'raw')),
    time: new Date().toISOString(),
  });
});

// 非流式接口：评测脚本 tools/eval.mjs 使用。
app.post('/api/chat', async (req, res) => {
  try {
    const userId = String(req.body?.userId || 'anonymous');
    const message = String(req.body?.message || '').trim();
    const memoryEnabled = req.body?.memoryEnabled !== false;
    if (!message) {
      res.status(400).json({ error: 'message 不能为空' });
      return;
    }
    const result = await handleChat(userId, message, deps, { memoryEnabled });
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// SSE 流式接口：前端打字机使用。
app.post('/api/chat/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (payload: unknown) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const userId = String(req.body?.userId || 'anonymous');
    const message = String(req.body?.message || '').trim();
    const memoryEnabled = req.body?.memoryEnabled !== false;

    if (!message) {
      send({ type: 'error', message: 'message 不能为空' });
      res.end();
      return;
    }

    for await (const event of runChat(userId, message, deps, { memoryEnabled })) {
      send(event);
    }
  } catch (err) {
    send({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  } finally {
    res.end();
  }
});

// 重新加载语料（重新 embed 后无需重启即可生效）。
app.post('/api/admin/reload', (_req, res) => {
  loadKnowledge();
  res.json({ ok: true, chunks: chunks.length, vectors: vectorStore?.count ?? 0 });
});

export { app };
export default app;

// 仅在被 Node 直接作为入口运行（本地 tsx / node dist、PM2）时监听端口。
// EdgeOne Cloud Functions 以 ESM import 方式加载默认导出，此处不能引用 require.main/module。
// __EO_BUNDLE__ 由打包 banner 在文件最前面注入，确保函数形态下绝不 listen。
function isDirectEntry(): boolean {
  if ((globalThis as { __EO_BUNDLE__?: boolean }).__EO_BUNDLE__ === true) return false;
  const invoked = process.argv[1];
  if (!invoked) return false;
  return /^index\.(ts|js|cjs|mjs)$/.test(path.basename(invoked));
}

if (isDirectEntry()) {
  app.listen(PORT, () => {
    console.log(`[server] ${persona.botName} 运行在 http://localhost:${PORT}`);
  });
}
