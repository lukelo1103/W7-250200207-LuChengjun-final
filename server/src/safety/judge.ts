import { HIGH_THRESHOLD, LOW_THRESHOLD } from '../config';
import type { ScoredChunk } from '../types';

export type GateVerdict = 'STRONG' | 'WEAK' | 'REFUSE';

export interface JudgeResult {
  gate: GateVerdict;
  topScore: number;
}

/**
 * 根据 Top-1 相似度做三档判定：
 * - < LOW_THRESHOLD：知识库外，拒答；
 * - LOW ~ HIGH：弱匹配，交给 prompt 谨慎二次判断；
 * - >= HIGH：强匹配，正常作答。
 */
export function judgeChunks(chunks: ScoredChunk[]): JudgeResult {
  const topScore = chunks.length > 0 ? chunks[0].score : 0;

  if (topScore < LOW_THRESHOLD) {
    return { gate: 'REFUSE', topScore };
  }
  if (topScore < HIGH_THRESHOLD) {
    return { gate: 'WEAK', topScore };
  }
  return { gate: 'STRONG', topScore };
}

export { LOW_THRESHOLD, HIGH_THRESHOLD };
