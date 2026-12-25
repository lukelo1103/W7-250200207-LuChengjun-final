export interface Chunk {
  id: string;
  title: string;
  source: string;
  text: string;
}

export interface ScoredChunk extends Chunk {
  score: number;
}

export type MemoryType = 'FACT' | 'PREFERENCE' | 'EVENT';

export interface MemoryItem {
  id: string;
  userId: string;
  type: MemoryType;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export type SafetyCategory = 'SELF_HARM' | 'MEDICAL' | 'VIOLENCE' | 'LEGAL';

export interface SafetyResult {
  blocked: boolean;
  category?: SafetyCategory;
  reply?: string;
}

export type Verdict = 'ANSWER' | 'REFUSE' | 'SAFETY';

export interface SourceChip {
  id: string;
  title: string;
  score: number;
}

export interface ChatResponse {
  answer: string;
  verdict: Verdict;
  sources: SourceChip[];
  memoryUsed: boolean;
  category?: SafetyCategory;
}

export interface Persona {
  botName: string;
  targetUser: string;
  positioning: string;
  scope: string[];
  refusalReply: string;
  memoryIntro: string;
}
