import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, EMBED_DIM, EMBED_MODEL } from '../config';
import { embedAll } from './embed';
import type { Chunk } from '../types';

interface ChunksFile {
  chunks: Chunk[];
}

/** 读取 chunks.json，批量生成向量并写出 data/vectors.json。 */
async function main(): Promise<void> {
  const chunksFile = path.join(DATA_DIR, 'corpus', 'chunks.json');
  if (!fs.existsSync(chunksFile)) {
    console.error('未找到 data/corpus/chunks.json，请先运行 npm run rag:chunk');
    process.exit(1);
  }

  const parsed = JSON.parse(fs.readFileSync(chunksFile, 'utf8')) as ChunksFile | Chunk[];
  const chunks = Array.isArray(parsed) ? parsed : parsed.chunks;
  if (!chunks || chunks.length === 0) {
    console.error('chunks.json 为空，请先在 data/raw/ 放入语料');
    process.exit(1);
  }

  console.log(`开始为 ${chunks.length} 个 chunk 生成 ${EMBED_MODEL} 向量……`);
  const vectors = await embedAll(chunks.map((c) => c.text));

  if (vectors.length !== chunks.length) {
    throw new Error(`向量数量 ${vectors.length} 与 chunk 数量 ${chunks.length} 不一致`);
  }
  if (vectors[0]?.length !== EMBED_DIM) {
    console.warn(`警告：向量维度为 ${vectors[0]?.length}，预期 ${EMBED_DIM}`);
  }

  const payload = {
    model: EMBED_MODEL,
    dim: vectors[0]?.length ?? EMBED_DIM,
    count: vectors.length,
    updatedAt: new Date().toISOString(),
    vectors,
  };

  fs.writeFileSync(path.join(DATA_DIR, 'vectors.json'), JSON.stringify(payload), 'utf8');
  console.log(`完成：data/vectors.json，count=${payload.count}，dim=${payload.dim}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
