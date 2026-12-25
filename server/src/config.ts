import fs from 'node:fs';
import path from 'node:path';

function hasData(dir: string): boolean {
  try {
    return fs.existsSync(path.join(dir, 'persona.json'));
  } catch {
    return false;
  }
}

function up(base: string, levels: number): string {
  let p = base;
  for (let i = 0; i < levels; i += 1) p = path.resolve(p, '..');
  return p;
}

/**
 * 数据目录解析：
 * - 显式 DATA_DIR 优先；
 * - 本地 / PM2：默认 <server>/../data；
 * - EdgeOne Cloud Functions：data/** 经 includeFiles 复制为函数产物下的
 *   included_files/data，不同构建器版本的代码目录层级 / cwd 可能不同，
 *   因此在 cwd、__dirname 及其上溯目录的 data 与 included_files/data 中探测。
 */
function resolveDataDir(): { dataDir: string; cwd: string; here: string; candidates: string[] } {
  const cwd = process.cwd();
  const here = typeof __dirname !== 'undefined' ? __dirname : cwd;
  const explicit = process.env.DATA_DIR ? path.resolve(cwd, process.env.DATA_DIR) : null;

  const candidates: string[] = [];
  const push = (d: string | null) => {
    if (d && !candidates.includes(d)) candidates.push(d);
  };

  push(explicit);
  for (let n = 0; n <= 5; n += 1) {
    const c = up(cwd, n);
    const h = up(here, n);
    push(path.join(c, 'data'));
    push(path.join(c, 'included_files', 'data'));
    push(path.join(h, 'data'));
    push(path.join(h, 'included_files', 'data'));
  }

  // 优先返回真正包含 persona.json 的目录；都不存在时回退到显式配置或本地默认路径。
  const picked =
    candidates.find((d) => hasData(d)) ?? explicit ?? path.resolve(cwd, '../data');
  return { dataDir: picked, cwd, here, candidates };
}

const resolved = resolveDataDir();

/** 所有可调参数集中在这里，答辩时老师问阈值可以直接指这个文件。 */
export const DATA_DIR = resolved.dataDir;

/** 仅用于线上健康检查定位数据目录（不含任何密钥）。 */
export const DATA_RESOLVE_DEBUG = {
  cwd: resolved.cwd,
  here: resolved.here,
  dataDir: resolved.dataDir,
  hit: hasData(resolved.dataDir),
  candidates: resolved.candidates.slice(0, 24),
};

export const PORT = Number(process.env.PORT || 3000);

export const API_KEY = process.env.SILICONFLOW_API_KEY || '';

export const EMBED_URL = 'https://api.siliconflow.cn/v1/embeddings';
export const CHAT_URL = 'https://api.siliconflow.cn/v1/chat/completions';
export const EMBED_MODEL = 'BAAI/bge-m3';
export const EMBED_DIM = 1024;
export const EMBED_BATCH = 25;
export const CHAT_MODEL = process.env.CHAT_MODEL || 'Qwen/Qwen2.5-7B-Instruct';

/** 检索：向量库召回条数与最低相似度（search 层粗筛）。 */
export const TOP_K = 5;
export const SEARCH_MIN_SCORE = 0.3;

/** 判定层：低于 LOW 直接拒答；LOW~HIGH 为弱匹配，提示 LLM 谨慎；高于 HIGH 正常作答。 */
export const LOW_THRESHOLD = 0.35;
export const HIGH_THRESHOLD = 0.5;

/** 记忆每类上限，超过后按 updatedAt 挤掉最旧的一条。 */
export const MEMORY_CAPS = {
  FACT: 20,
  PREFERENCE: 10,
  EVENT: 30,
} as const;
