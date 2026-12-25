import type { MemoryType } from '../types';

export interface ExtractedMemory {
  type: MemoryType;
  content: string;
}

interface ExtractRule {
  type: MemoryType;
  regex: RegExp;
}

/**
 * 规则抽取：FACT 姓名/称呼、PREFERENCE 持续偏好、EVENT 近期事件。
 * 顺序即优先级，避免一句话被多条规则重复命中。
 */
const RULES: ExtractRule[] = [
  {
    type: 'FACT',
    regex: /我(?:叫|姓|的名字(?:叫|是))([\u4e00-\u9fa5A-Za-z]{1,8})/,
  },
  {
    type: 'PREFERENCE',
    regex: /我(?:最喜欢|最爱|喜欢)([\u4e00-\u9fa5A-Za-z0-9]{1,16})/,
  },
  {
    type: 'EVENT',
    regex: /我最近([\u4e00-\u9fa5A-Za-z0-9]{2,24})/,
  },
];

/** 整句是疑问句时不抽取，防止“我叫什么名字”污染记忆。 */
const QUESTION_HINT = /[吗呢]|怎么|为什么|什么|哪[个里些]?|谁|多少|几|是不是|有没有|\?|？/;

/** 抽到的值本身是疑问词时丢弃，例如“什么学校好”里的“什么学校”。 */
const BAD_VALUE = /^(什么|哪个|哪里|哪些|谁|多少|怎么|为什么|咋样|如何)/;

export function extractMemory(text: string): ExtractedMemory | null {
  const trimmed = text.trim();
  if (!trimmed || QUESTION_HINT.test(trimmed)) return null;

  for (const rule of RULES) {
    const match = trimmed.match(rule.regex);
    const value = match?.[1]?.trim();
    if (value && value.length >= 1 && !BAD_VALUE.test(value)) {
      return { type: rule.type, content: value };
    }
  }
  return null;
}
