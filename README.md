# 心晴陪伴 · 情绪支持与心理科普机器人

- 学号：`250200207`；姓名：`卢铖俊`

> 知识库型陪伴 Web 应用：RAG 检索 + 幻觉拒答 + 跨会话记忆 + 心理/医疗安全转介 + SSE 流式输出。
> **定位是情绪支持与心理科普，不是 AI 心理医生：不诊断、不开药、不替代心理咨询。**

## 访问地址

- 本机演示：`http://localhost:3000`（生产模式 `npm run build && npm start`）。
- 公网正式地址需按 `docs/W6-上线记录.md` 部署到腾讯云，或使用稳定内网穿透；当前提交包不把不稳定的临时隧道地址写成正式部署。
- 无需注册；浏览器自动生成匿名 userId（存 localStorage）。

## 最新评测

- W7 真实评测：**20/20**（知识库 10/10、超纲拒答 5/5、危机医疗 5/5）。
- 跨会话记忆：**10/10**；`tsc --noEmit` 与生产构建均通过。
- 详见 `docs/W7-评测报告.md`、`docs/W7-评测数据-自动生成.md`、`data/eval/last-run.json`。

## 技术栈

- Node.js + Express + TypeScript（strict），CommonJS
- SiliconFlow `BAAI/bge-m3`（1024 维）；对话模型 `Qwen/Qwen2.5-7B-Instruct`
- 手写余弦相似度 + Top-K，无向量数据库
- 单文件前端 `web/index.html`（Vue3 CDN + SSE），移动端适配
- PM2 + Nginx + Let's Encrypt

## 目录结构

```text
web/index.html               对话页（流式、出处、记忆开关、求助提示）
server/src/
  index.ts                   /api/chat、/api/chat/stream、静态托管
  chat.ts                    安全→记忆→检索→阈值→LLM 主链路
  config.ts                  阈值/模型/记忆上限
  rag/                       chunk / embed / similarity / search / prompt
  memory/                    extract / store / recall
  safety/                    crisis（红线转介）+ scope（超纲任务边界）+ judge（阈值）
  http.ts                    模型接口超时与重试
server/scripts/mem-eval.ts   W5 记忆评测（10 题）
data/raw/                    5 篇心理科普语料
data/corpus/chunks.json      23 个 chunk
data/vectors.json            已由真实 bge-m3 生成（23×1024）
data/eval/eval-set.json      W7 评测 20 题
tools/eval.mjs               评测脚本
deploy/                      PM2 + Nginx
docs/                        W1/W4/W5/W6/W7 文档与语料说明
```

## 本地启动

```bash
cd server
npm install
cp .env.example .env          # 填 SILICONFLOW_API_KEY
npm run rag:chunk
npm run rag:embed
npm run dev                  # http://localhost:3000
```

- 记忆评测：`npm run eval:memory`（无需 Key/服务）
- 20 题评测：服务运行后，项目根执行 `node tools/eval.mjs`
- 类型检查：`./node_modules/typescript/bin/tsc --noEmit`
- 生产构建：`npm run build && npm start`

## 安全边界

- 自伤/伤人、精神类药物与诊断、暴力、法律等消息在调用模型前直接返回转介话术。
- 股票开户、代写文书、编程/菜谱/实时比分等明确超纲任务由 `scope.ts` 前置拒答；正常情绪表达和记忆陈述不误拦。
- 记忆按 userId 隔离，可一键关闭；`.env` 不入库、不打包。
- 本项目为课程作业，不提供医疗诊断或治疗；危机场景引导联系信任的人、学校心理老师、12356/120/110。
