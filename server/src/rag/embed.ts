import { API_KEY, EMBED_BATCH, EMBED_MODEL, EMBED_URL } from '../config';
import { fetchWithRetry } from '../http';

interface EmbeddingItem {
  index: number;
  embedding: number[];
}

/** 调用 SiliconFlow 的 BAAI/bge-m3 接口，把一批文本转成 1024 维向量。 */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  if (!API_KEY || API_KEY.includes('替换成你自己的key')) {
    throw new Error('缺少 SILICONFLOW_API_KEY，请复制 server/.env.example 为 server/.env 并填入真实 Key');
  }
  if (texts.length === 0) return [];

  const res = await fetchWithRetry(
    EMBED_URL,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: EMBED_MODEL,
        input: texts,
        encoding_format: 'float',
      }),
    },
    { retries: 2, timeoutMs: 90_000 },
  );

  const json = (await res.json()) as { data?: EmbeddingItem[] };
  const data = json.data ?? [];
  return data
    .slice()
    .sort((x, y) => x.index - y.index)
    .map((item) => item.embedding);
}

/** 按接口上限分批，默认每批 25 条。 */
export async function embedAll(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    const part = texts.slice(i, i + EMBED_BATCH);
    const vectors = await embedBatch(part);
    out.push(...vectors);
    console.log(`  已向量化 ${Math.min(i + EMBED_BATCH, texts.length)}/${texts.length}`);
  }
  return out;
}
