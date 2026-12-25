import { SEARCH_MIN_SCORE, TOP_K } from '../config';
import type { Chunk, ScoredChunk } from '../types';
import { cosineSimilarity } from './similarity';

export interface VectorStore {
  model: string;
  dim: number;
  count: number;
  vectors: number[][];
}

/**
 * 手写 Top-K 检索：query 向量与每条 chunk 向量算余弦，
 * 过滤低于 minScore 的结果，按分数降序取前 k 条。
 */
export function topK(
  queryVec: number[],
  chunks: Chunk[],
  vectors: number[][],
  k: number = TOP_K,
  minScore: number = SEARCH_MIN_SCORE,
): ScoredChunk[] {
  return chunks
    .map((chunk, i) => ({
      ...chunk,
      score: cosineSimilarity(queryVec, vectors[i] ?? []),
    }))
    .filter((c) => c.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
