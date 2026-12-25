// EdgeOne Makers 云函数 catch-all 入口。
// 文件名 [[default]].js 表示接管 /api 下全部子路径。
// 平台通过静态分析本文件的 express() 调用与 `export default app` 来识别
// Express 框架函数；完整业务逻辑打包在 ./companion.mjs，这里只做根挂载。
import express from 'express';
import companionModule from './companion.mjs';

const companion =
  companionModule && typeof companionModule === 'object' && 'default' in companionModule
    ? companionModule.default
    : companionModule;

const app = express();
app.use(companion);

export default app;
