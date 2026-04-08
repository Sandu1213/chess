# Knightline Chess Arena

一个基于 Next.js 16 App Router 的国际象棋项目，当前包含三条主流程：

1. AI 陪练：游客可直接开始，支持难度切换与悔棋
2. 真人对战：登录后进入 `/versus` 创建或加入房间
3. 排行榜：登录后累计 10 场有效胜局即可解锁查看

## 技术栈

1. Next.js 16
2. React 19
3. TypeScript
4. `chess.js`
5. 文件持久化存储：`data/store.json` 与 `data/runtime.json`

## 本地开发

```bash
npm install
npm run dev
```

默认访问地址：

```text
http://127.0.0.1:3000
```

## 常用命令

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run typecheck
npm run test
```

说明：

1. `npm run build` 通过 [scripts/build-next.cjs](/E:/2026/chess/scripts/build-next.cjs) 执行生产构建
2. `npm run start` 会启动 `.next/standalone/server.js`

## 数据与运行时

默认数据目录为项目根目录下的 `data/`，也可以通过 `DATA_DIR` 覆盖。

核心数据文件：

1. `store.json`：用户与服务端 Session
2. `runtime.json`：练习会话、真人对战房间、在线状态与限流桶

当前实现通过文件锁保证同一份 `DATA_DIR` 的写入串行化。适合单机部署或多实例共享同一可写卷的场景。

## 运行时说明

1. 所有写接口都做了来源校验
2. 登录、注册、练习会话、领奖、真人对战相关写操作都有限流保护
3. `/healthz` 会实际检查 `store.json` 与 `runtime.json` 是否可读取
4. 数据文件损坏时会先备份为 `.corrupt-时间戳.bak`，再返回失败
5. `NODE_ENV=production` 时必须配置 `AUTH_SECRET`
6. API 请求会先经过 [middleware.ts](/E:/2026/chess/middleware.ts)，用于匿名身份归一与代理来源兼容

## 环境变量

1. `AUTH_SECRET`
   生产环境必填，用于签名 Session Cookie
2. `DATA_DIR`
   可选，自定义数据目录
3. `PORT`
   可选，默认 `3000`
4. `HOSTNAME`
   可选，standalone 服务绑定地址

## 部署建议

当前版本更适合：

1. 单机部署
2. Docker 部署
3. Linux + systemd + Nginx

详细部署说明见：
[deploy_guide.md](/E:/2026/chess/deploy_guide.md)
