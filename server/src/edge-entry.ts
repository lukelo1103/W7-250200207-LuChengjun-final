import app from './index';

// EdgeOne Cloud Functions 入口：平台要求直接导出 Express 实例（export default app）。
// 这里同时覆盖 CommonJS 的 module.exports 与 ESM default 互操作两种加载方式。
const exported = app as typeof app & { default?: unknown };
module.exports = exported;
exported.default = app;
