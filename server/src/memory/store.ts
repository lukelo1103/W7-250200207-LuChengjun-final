import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, MEMORY_CAPS } from '../config';
import type { MemoryItem, MemoryType } from '../types';

interface MemoryDB {
  users: Record<string, MemoryItem[]>;
}

const TYPE_LABEL: Record<MemoryType, string> = {
  FACT: '姓名/称呼',
  PREFERENCE: '偏好',
  EVENT: '近况',
};

function normalize(content: string): string {
  return content.replace(/[\s，。！？、,.!?]+$/g, '').trim().toLowerCase();
}

/**
 * 文件持久化记忆库：
 * - 启动时从 data/memory.json 回灌内存；
 * - 同一 userId + type + 归一化内容去重，重复写入只刷新 updatedAt；
 * - 每类有上限（FACT 20 / PREFERENCE 10 / EVENT 30），超出挤掉最旧条目。
 */
export class MemoryStore {
  private db: MemoryDB = { users: {} };
  private readonly file: string;

  constructor(file?: string) {
    this.file = file ?? path.join(DATA_DIR, 'memory.json');
    this.load();
  }

  load(): void {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw) as MemoryDB;
      this.db = parsed && parsed.users ? parsed : { users: {} };
    } catch {
      this.db = { users: {} };
    }
  }

  save(): void {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.db, null, 2), 'utf8');
    } catch (err) {
      // Serverless / 只读文件系统：当前实例内存中的记忆仍可服务，仅无法跨实例或冷启动持久化。
      console.warn(
        '[memory] 写入 memory.json 失败，已降级为实例内存：',
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  list(userId: string): MemoryItem[] {
    return this.db.users[userId] ?? [];
  }

  add(userId: string, type: MemoryType, content: string): MemoryItem {
    const now = new Date().toISOString();
    const items = this.db.users[userId] ?? [];
    const key = normalize(content);

    const existing = items.find((it) => it.type === type && normalize(it.content) === key);
    if (existing) {
      existing.updatedAt = now;
      this.db.users[userId] = this.evict(type, items);
      this.save();
      return existing;
    }

    const item: MemoryItem = {
      id: `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      userId,
      type,
      content: content.trim(),
      createdAt: now,
      updatedAt: now,
    };

    items.push(item);
    this.db.users[userId] = this.evict(type, items);
    this.save();
    return item;
  }

  private evict(type: MemoryType, items: MemoryItem[]): MemoryItem[] {
    const cap = MEMORY_CAPS[type];
    const sameType = items.filter((it) => it.type === type);
    if (sameType.length <= cap) return items;

    const sorted = sameType.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const keepIds = new Set(sorted.slice(0, cap).map((it) => it.id));
    return items.filter((it) => it.type !== type || keepIds.has(it.id));
  }

  /** 生成注入 prompt 的文本摘要；FACT 排在最前。 */
  getContext(userId: string): string {
    const items = this.list(userId);
    if (items.length === 0) return '';

    const lines: string[] = [];
    (Object.keys(TYPE_LABEL) as MemoryType[]).forEach((type) => {
      const values = items
        .filter((it) => it.type === type)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((it) => it.content);
      if (values.length > 0) {
        lines.push(`- ${TYPE_LABEL[type]}：${values.join('；')}`);
      }
    });
    return lines.join('\n');
  }

  /** 测试用：清空某个用户（或全部）记忆。 */
  reset(userId?: string): void {
    if (userId) delete this.db.users[userId];
    else this.db = { users: {} };
    this.save();
  }
}
