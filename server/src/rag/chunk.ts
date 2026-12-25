import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config';
import type { Chunk } from '../types';

/**
 * 按 Markdown 的二级标题（## ）切分，保证每个 chunk 是一个完整主题。
 * H1 作为文档标题；第一个 H2 之前的引言归到 H1 标题下。
 */
export function chunkMarkdown(fileName: string, content: string): Chunk[] {
  const fallbackTitle = path.basename(fileName, '.md');
  let docTitle = fallbackTitle;
  let currentTitle = fallbackTitle;
  let buffer: string[] = [];
  const chunks: Chunk[] = [];

  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text) {
      chunks.push({ id: '', title: currentTitle, source: fileName, text });
    }
    buffer = [];
  };

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trimEnd();

    if (/^#\s+/.test(line)) {
      docTitle = line.replace(/^#+\s*/, '').trim() || fallbackTitle;
      if (currentTitle === fallbackTitle) currentTitle = docTitle;
      continue;
    }

    if (/^##\s+/.test(line)) {
      flush();
      currentTitle = line.replace(/^##\s*/, '').trim() || docTitle;
      continue;
    }

    buffer.push(line);
  }

  flush();
  return chunks;
}

/** 读取 data/raw 下全部 .md，顺序切分并分配 c001、c002…… */
export function buildChunks(rawDir: string = path.join(DATA_DIR, 'raw')): Chunk[] {
  if (!fs.existsSync(rawDir)) return [];

  const files = fs
    .readdirSync(rawDir)
    .filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md')
    .sort();

  const all: Chunk[] = [];
  for (const file of files) {
    const content = fs.readFileSync(path.join(rawDir, file), 'utf8');
    const pieces = chunkMarkdown(file, content);
    for (const piece of pieces) {
      piece.id = `c${String(all.length + 1).padStart(3, '0')}`;
      all.push(piece);
    }
  }
  return all;
}
