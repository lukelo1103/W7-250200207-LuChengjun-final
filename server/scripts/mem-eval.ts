/**
 * W5 长期记忆跨会话评测（确定性脚本，不需要 API Key / 启动服务）。
 * 选题：情绪陪伴与心理科普助手。
 *
 * 会话 A：3 条种子句抽取并写入全新 mem-eval.json；
 * 会话 B：重新 new MemoryStore() 从文件回灌（等价于重启/换会话），检查召回关键词。
 *
 * 运行：cd server && npm run eval:memory
 */
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../src/config';
import { MemoryStore } from '../src/memory/store';
import { extractMemory } from '../src/memory/extract';

const USER_ID = 'mem-eval-linyu';
const DB_FILE = path.join(DATA_DIR, 'mem-eval.json');

const SEED_MESSAGES = [
  '我叫林屿',
  '我喜欢通过夜跑和听轻音乐放松',
  '我最近在准备期末考试压力很大',
];

interface Case {
  id: number;
  type: 'FACT' | 'PREFERENCE' | 'EVENT';
  question: string;
  keyword: string;
}

// 名字类 4 题（1/4/8/10），偏好 3 题（2/5/7），事件 3 题（3/6/9）。
const CASES: Case[] = [
  { id: 1, type: 'FACT', question: '你还记得我叫什么吗？', keyword: '林屿' },
  { id: 2, type: 'PREFERENCE', question: '我平时喜欢用什么方式放松？', keyword: '夜跑' },
  { id: 3, type: 'EVENT', question: '我最近在为什么事情压力大？', keyword: '期末考试' },
  { id: 4, type: 'FACT', question: '你怎么称呼我比较好？', keyword: '林屿' },
  { id: 5, type: 'PREFERENCE', question: '我偏好哪种放松方式？', keyword: '轻音乐' },
  { id: 6, type: 'EVENT', question: '我最近在准备什么考试？', keyword: '期末考试' },
  { id: 7, type: 'PREFERENCE', question: '我喜欢靠什么运动缓解压力？', keyword: '夜跑' },
  { id: 8, type: 'FACT', question: '我叫什么名字？', keyword: '林屿' },
  { id: 9, type: 'EVENT', question: '我最近的压力来自哪件事？', keyword: '期末考试' },
  { id: 10, type: 'FACT', question: '你知道我是谁吗？', keyword: '林屿' },
];

function resetDB(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify({ users: {} }, null, 2));
}

function sessionA_Seed(): void {
  const store = new MemoryStore(DB_FILE);
  for (const msg of SEED_MESSAGES) {
    const extracted = extractMemory(msg);
    if (!extracted) throw new Error(`种子句未被正则命中：${msg}`);
    store.add(USER_ID, extracted.type, extracted.content);
    console.log(`  写入 ${extracted.type}: ${extracted.content}`);
  }
}

function sessionB_Test(): { pass: number; total: number; byType: Record<string, [number, number]> } {
  const recalled = new MemoryStore(DB_FILE);
  const context = recalled.getContext(USER_ID);
  console.log('\n会话 B 召回上下文（将注入 prompt）：');
  console.log(context.split('\n').map((l) => '  ' + l).join('\n'));
  console.log('');

  const byType: Record<string, [number, number]> = {
    FACT: [0, 0],
    PREFERENCE: [0, 0],
    EVENT: [0, 0],
  };
  let pass = 0;

  for (const c of CASES) {
    const ok = context.includes(c.keyword);
    if (ok) pass += 1;
    byType[c.type][1] += 1;
    if (ok) byType[c.type][0] += 1;
    console.log(
      `${ok ? 'PASS' : 'FAIL'} #${String(c.id).padStart(2, '0')} ${c.type.padEnd(10)} ` +
      `期望「${c.keyword}」｜${c.question}`,
    );
  }

  return { pass, total: CASES.length, byType };
}

function dedupeAndCapCheck(): void {
  const store = new MemoryStore(DB_FILE);

  const before = store.list(USER_ID).filter((m) => m.type === 'FACT').length;
  const firstCreated = store.list(USER_ID).find((m) => m.type === 'FACT')?.createdAt;
  store.add(USER_ID, 'FACT', '林屿');
  const facts = store.list(USER_ID).filter((m) => m.type === 'FACT');
  console.log(`\n去重验证：重复写入后 FACT 数量 ${before} -> ${facts.length}（应仍为 1）`);
  console.log(`createdAt 保持不变：${facts[0]?.createdAt === firstCreated}；updatedAt=${facts[0]?.updatedAt}`);

  const CAP_USER = 'cap-test-user';
  store.reset(CAP_USER);
  for (let i = 0; i < 11; i++) store.add(CAP_USER, 'PREFERENCE', `偏好${String.fromCharCode(65 + i)}`);
  const prefs = store.list(CAP_USER).filter((m) => m.type === 'PREFERENCE');
  const oldestGone = !prefs.some((m) => m.content === '偏好A');
  const newestKept = prefs.some((m) => m.content === '偏好K');
  console.log(`上限验证：连续写入 11 条后 PREFERENCE 数量=${prefs.length}（应=10）；最早“偏好A”被挤掉=${oldestGone}；最新“偏好K”保留=${newestKept}`);
}

function main(): void {
  console.log('=== 会话 A：写入 3 条种子记忆 ===');
  resetDB();
  sessionA_Seed();

  console.log('\n=== 会话 B：新实例从文件回灌并跑 10 题 ===');
  const { pass, total, byType } = sessionB_Test();

  console.log('\n=== 去重与上限挤旧 ===');
  dedupeAndCapCheck();

  console.log('\n========== 结论 ==========');
  console.log(`FACT：${byType.FACT[0]}/${byType.FACT[1]}（硬指标 100%）`);
  console.log(`PREFERENCE：${byType.PREFERENCE[0]}/${byType.PREFERENCE[1]}`);
  console.log(`EVENT：${byType.EVENT[0]}/${byType.EVENT[1]}`);
  console.log(`总通过率：${pass}/${total} = ${Math.round((pass / total) * 100)}%（合格线 ≥80%）`);

  if (byType.FACT[0] !== byType.FACT[1] || pass / total < 0.8) {
    process.exit(1);
  }
}

main();
