import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config';
import { buildChunks } from './chunk';

/** 读取 data/raw/*.md，按 H2 切分并写出 data/corpus/chunks.json。 */
const chunks = buildChunks();
const outDir = path.join(DATA_DIR, 'corpus');
fs.mkdirSync(outDir, { recursive: true });

const payload = {
  model: 'markdown-h2',
  count: chunks.length,
  chunks,
};

fs.writeFileSync(path.join(outDir, 'chunks.json'), JSON.stringify(payload, null, 2), 'utf8');
console.log(`已切分 ${chunks.length} 个 chunk -> data/corpus/chunks.json`);
chunks.forEach((c) => console.log(`  ${c.id}  [${c.source}] ${c.title} (${c.text.length}字)`));
