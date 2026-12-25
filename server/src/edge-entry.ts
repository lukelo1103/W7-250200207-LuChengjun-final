// EdgeOne Cloud Functions 入口：平台要求默认导出 Express 实例（export default app），
// 且不要在函数内 listen。所有路由与中间件都在 ./index 中定义。
import app from './index';

export { app };
export default app;
