# Knightline Chess Arena 部署指导手册

## 1. 目的

本文档用于说明当前仓库的生产部署方式、必备环境、上线检查项与常见故障排查。内容以当前代码仓库为准，不假设额外的数据库、Redis 或第三方服务。

## 2. 当前部署形态

当前项目是一个基于 Next.js 16 App Router 的 Node 服务，采用 `standalone` 输出。

部署时的关键组成如下：

1. Next.js Node 服务
2. 本地持久化数据目录 `DATA_DIR`
3. 可选反向代理，推荐 Nginx
4. 部署方式可选 Docker/Compose 或 Linux + systemd

当前版本不依赖外部数据库。用户、Session、练习会话、真人对战房间、在线状态和限流桶都保存在本地数据文件中。

## 3. 关键文件

部署前建议重点关注以下文件：

1. [package.json](/E:/2026/chess/package.json)
2. [next.config.js](/E:/2026/chess/next.config.js)
3. [scripts/build-next.cjs](/E:/2026/chess/scripts/build-next.cjs)
4. [Dockerfile](/E:/2026/chess/Dockerfile)
5. [compose.yml](/E:/2026/chess/compose.yml)
6. [middleware.ts](/E:/2026/chess/middleware.ts)
7. [instrumentation.ts](/E:/2026/chess/instrumentation.ts)
8. [src/app/healthz/route.ts](/E:/2026/chess/src/app/healthz/route.ts)
9. [deploy/nginx/knightline-chess.conf](/E:/2026/chess/deploy/nginx/knightline-chess.conf)
10. [deploy/systemd/knightline-chess.service](/E:/2026/chess/deploy/systemd/knightline-chess.service)

## 4. 环境要求

### 4.1 技术要求

1. Node.js 22
2. npm 10 或与 Node 22 配套的版本
3. Linux 服务器或容器运行环境
4. 一个可持久化、可写的 `DATA_DIR`

### 4.2 数据目录

默认数据目录为项目根目录下的 `data/`。如果设置了 `DATA_DIR`，则以该环境变量为准。

当前运行时会自动维护至少两个核心文件：

1. `store.json`
2. `runtime.json`

不要把运行中的数据目录当成源码的一部分提交。部署时应把它视为持久化卷或宿主机目录。

## 5. 环境变量

### 5.1 必填

`AUTH_SECRET`

- 用途：签名登录 Session Cookie
- 生产环境必须配置
- 建议使用长度足够的随机字符串

### 5.2 常用可选项

`DATA_DIR`

- 用途：自定义数据目录
- 默认值：`<项目目录>/data`

`PORT`

- 用途：Node 服务监听端口
- 默认值：`3000`

`HOSTNAME`

- 用途：Node 服务绑定地址
- 常见取值：`127.0.0.1` 或 `0.0.0.0`

### 5.3 关于 IP 与限流

当前仓库的 API 请求会先经过 [middleware.ts](/E:/2026/chess/middleware.ts)，中间件会做两件关键事情：

1. 修正跨代理场景下的 `Origin` / `Referer`
2. 为每个浏览器分配稳定的匿名身份，并把 API 请求统一归一为“真实转发 IP 或浏览器身份”

这意味着：

1. 本地开发时，游客练习和新用户注册不再全部共享 `127.0.0.1`
2. 线上在正确代理转发头存在时，会优先使用真实来源
3. 如果没有真实代理头，则会退化为浏览器级匿名身份，而不是全站共用一个回环地址

标准部署下不需要再额外手动配置 `TRUST_PROXY_HEADERS`。当前代码已经在服务启动和 API 中间件层面启用了与这套逻辑匹配的解析方式。

### 5.4 `.env.example`

可参考 [`.env.example`](/E:/2026/chess/.env.example)：

```env
AUTH_SECRET=replace-with-a-long-random-secret
```

如果你希望显式写出完整生产配置，可以使用：

```env
AUTH_SECRET=replace-with-a-long-random-secret
DATA_DIR=/opt/knightline-chess/data
PORT=3000
HOSTNAME=127.0.0.1
```

## 6. 构建与启动

### 6.1 构建命令

```bash
npm ci
npm run build
```

当前 `build` 实际调用的是 [scripts/build-next.cjs](/E:/2026/chess/scripts/build-next.cjs)。

这个脚本会：

1. 清理 `.next/dev/types`
2. 在 Windows 下启用 worker thread 补丁
3. 最终执行 `next build`

Linux 服务器部署时，直接执行 `npm run build` 即可，不需要额外特殊处理。

### 6.2 启动命令

```bash
npm run start
```

等价于：

```bash
node .next/standalone/server.js
```

## 7. 健康检查

健康检查接口为：

```text
GET /healthz
```

对应实现见 [src/app/healthz/route.ts](/E:/2026/chess/src/app/healthz/route.ts)。

这个接口不是固定返回成功，而是会实际检查：

1. `store.json` 是否可读取
2. `runtime.json` 是否可读取

成功时返回 `200`，并带有当前统计信息；失败时返回 `500`。

## 8. 部署方式一：Docker / Docker Compose

### 8.1 Dockerfile 说明

[Dockerfile](/E:/2026/chess/Dockerfile) 当前采用三阶段构建：

1. `deps`：安装依赖
2. `builder`：执行 `npm run build`
3. `runner`：只保留运行产物

镜像运行特征：

1. 基础镜像为 `node:22-alpine`
2. 默认监听 `3000`
3. 默认数据目录为 `/app/data`
4. 内置健康检查，请求 `http://127.0.0.1:3000/healthz`

### 8.2 Compose 说明

[compose.yml](/E:/2026/chess/compose.yml) 当前用于单机容器化运行，核心行为如下：

1. 直接基于本仓库构建镜像
2. 对外映射端口 `3000:3000`
3. 把宿主机 `./data` 挂载到容器内 `/app/data`
4. 通过环境变量注入 `AUTH_SECRET`

### 8.3 启动步骤

1. 创建环境变量文件：

```bash
cp .env.example .env
```

2. 至少填写：

```env
AUTH_SECRET=replace-with-a-long-random-secret
```

3. 启动：

```bash
docker compose up -d --build
```

4. 查看状态：

```bash
docker compose ps
docker compose logs -f
```

5. 健康检查：

```bash
curl http://127.0.0.1:3000/healthz
```

## 9. 部署方式二：Linux + systemd + Nginx

### 9.1 适用场景

适合单机 Linux 正式部署，Node 服务只监听内网地址，由 Nginx 对外提供访问入口。

### 9.2 准备目录

```bash
sudo mkdir -p /opt/knightline-chess
sudo chown -R $USER:$USER /opt/knightline-chess
```

把仓库内容放到 `/opt/knightline-chess` 后，执行：

```bash
cd /opt/knightline-chess
npm ci
npm run build
mkdir -p data
```

### 9.3 准备环境文件

```bash
sudo nano /etc/knightline-chess.env
```

建议内容：

```env
AUTH_SECRET=replace-with-a-long-random-secret
DATA_DIR=/opt/knightline-chess/data
```

### 9.4 安装 systemd 服务

模板文件见 [deploy/systemd/knightline-chess.service](/E:/2026/chess/deploy/systemd/knightline-chess.service)。

执行：

```bash
sudo cp deploy/systemd/knightline-chess.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable knightline-chess
sudo systemctl start knightline-chess
```

查看状态：

```bash
sudo systemctl status knightline-chess
sudo journalctl -u knightline-chess -f
```

### 9.5 配置 Nginx

模板文件见 [deploy/nginx/knightline-chess.conf](/E:/2026/chess/deploy/nginx/knightline-chess.conf)。

复制模板：

```bash
sudo cp deploy/nginx/knightline-chess.conf /etc/nginx/conf.d/knightline-chess.conf
```

按你的域名与证书修改：

1. `server_name`
2. HTTPS 证书配置

检查并重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 10. 反向代理要求

当前部署建议仍然是“Node 服务位于受控代理后面”。代理至少应继续传递：

1. `Host`
2. `X-Real-IP`
3. `X-Forwarded-For`
4. `X-Forwarded-Proto`

原因是当前 API 中间件依赖这些信息完成：

1. 来源校验兼容
2. 匿名用户身份归一
3. 更稳定的限流键生成

如果你的 Node 进程直接裸露在公网，请额外确认上游访问路径可控，避免把不可信来源伪造的转发头直接暴露给应用层。

## 11. 上线前检查清单

建议按顺序完成：

1. `npm run lint`
2. `npm run typecheck`
3. `npm run test`
4. `npm run build`
5. `/healthz` 返回 `200`
6. 游客首次进入首页能自动开始 AI 对练
7. 新账号可以注册成功
8. 已有账号可以登录成功
9. 登录后可以进入 `/versus`
10. 可以创建与加入房间
11. `data/store.json` 与 `data/runtime.json` 已生成且可持续写入

## 12. 运维建议

### 12.1 备份

至少定期备份整个 `DATA_DIR`，尤其是：

1. `store.json`
2. `runtime.json`
3. `*.corrupt-*.bak`

### 12.2 重启影响

当前版本适合单机或共享同一数据目录的轻量部署。重启时要注意：

1. 正在进行中的真人对战可能中断
2. 运行态数据保存在 `runtime.json`
3. 服务恢复后会从现有数据继续加载，而不是重建空状态

### 12.3 扩容边界

当前版本支持：

1. 单机单实例
2. 单机多进程但共享同一个 `DATA_DIR`
3. 多实例共享同一可写卷

当前版本不适合：

1. 多台机器各自使用独立本地磁盘
2. 没有共享存储的横向扩容

## 13. 常见故障排查

### 13.1 `AUTH_SECRET must be configured in production`

原因：

1. 生产环境未配置 `AUTH_SECRET`

处理：

1. 补充环境变量
2. 重启服务

### 13.2 `/healthz` 返回 500

常见原因：

1. `DATA_DIR` 无写权限
2. `store.json` 或 `runtime.json` 损坏
3. 数据目录不存在或挂载错误

处理：

1. 查看服务日志
2. 检查 `DATA_DIR` 权限
3. 检查是否生成了 `.corrupt-*.bak`

### 13.3 游客开局或注册频繁失败

当前版本会优先使用：

1. 真实转发 IP
2. 浏览器稳定匿名身份

排查建议：

1. 确认请求已经经过 [middleware.ts](/E:/2026/chess/middleware.ts)
2. 确认代理继续传递了 `X-Forwarded-For` 与 `X-Real-IP`
3. 确认浏览器没有阻止站点 Cookie
4. 确认不是把应用直接暴露给了不受控上游

### 13.4 数据文件锁等待超时

原因通常包括：

1. 并发写入过高
2. 锁目录残留
3. 数据目录所在文件系统异常

处理：

1. 查看并发访问情况
2. 检查 `DATA_DIR` 中是否存在残留 `.lock` 目录
3. 检查磁盘和文件系统状态

## 14. 结论

当前仓库最适合的上线方式是：

1. 单机部署
2. 轻量 MVP 或内部正式环境
3. Docker 或 systemd + Nginx

如果后续需要更高并发、跨机房部署或更复杂的实时能力，下一阶段应优先迁移到数据库、缓存和更稳定的实时通信基础设施。
