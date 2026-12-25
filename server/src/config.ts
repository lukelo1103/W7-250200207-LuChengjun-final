import path from 'node:path';

/** 所有可调参数集中在这里，答辩时老师问阈值可以直接指这个文件。 */
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.cwd(), process.env.DATA_DIR)
  : path.resolve(process.cwd(), '../data');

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
