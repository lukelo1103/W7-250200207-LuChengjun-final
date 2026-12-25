// PM2 配置：在项目根目录执行 `pm2 start deploy/ecosystem.config.cjs`
// 注意 cwd 是 ./server，因此代码里的 ../data 指向项目根的 data/。
module.exports = {
  apps: [
    {
      name: 'companion-bot',
      script: 'dist/src/index.js',
      cwd: './server',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      // 不开启 watch：data/memory.json 运行时会被写入，watch 会导致服务反复重启。
      watch: false,
      max_restarts: 10,
      min_uptime: '10s',
      restart_delay: 3000,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      error_file: './logs/error.log',
      out_file: './logs/out.log',
      time: true,
    },
  ],
};
