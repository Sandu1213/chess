# Knightline Chess Arena

一个现代化国际象棋网站，支持：

- 与机器人对练，提供 `入门 / 进阶 / 大师` 三档难度
- 悔棋、重开、胜利动效
- `木纹色 / 黑白色 / 彩色` 三套棋盘主题切换
- 用户注册 / 登录，固定昵称累计积分
- 每次胜利 `+1` 分，达到 `10` 分后进入排行榜
- 排行榜展示 `昵称 + IP 地址 + 分数`，最多显示前 `30` 名

## 本地运行

```bash
npm install
npm run dev
```

默认访问地址：

```bash
http://127.0.0.1:3000
```

## 数据持久化

- 用户与积分数据保存在 `data/store.json`
- Session 使用签名 Cookie 保存
- 生产环境必须配置 `AUTH_SECRET`
- 当前方案适合 **单机 / 单实例** 部署

## 生产部署

已提供两套方案：

- Docker 部署
- Linux 原生部署（`systemd + Nginx`）

详见：`docs/production-deployment.md:1`

## 目录结构

- `public`：前端页面、样式与浏览器端逻辑
- `server.mjs`：单进程 Node 服务端
- `data`：本地持久化数据目录
- `deploy/systemd/knightline-chess.service`：原生部署服务文件
- `deploy/nginx/knightline-chess.conf`：Nginx 反向代理示例
- `Dockerfile`：Docker 镜像构建文件
- `compose.yml`：Docker Compose 运行配置
