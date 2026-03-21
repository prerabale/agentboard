# 安装文档

本文档详细介绍 AgentBoard 的安装步骤，涵盖 Docker 部署和手动部署两种方式。

---

## 环境要求

| 组件 | 最低版本 | 推荐版本 |
|------|---------|---------|
| Node.js | 18 | 20 LTS |
| pnpm | 8 | 9 |
| PostgreSQL | 14 | 16 |
| Docker | 24 | Latest |
| Docker Compose | 2.20 | Latest |
| OpenClaw | 最新版 | 最新版 |

---

## Docker 部署（推荐）

### 快速启动

```bash
git clone <repo-url>
cd task-viz
docker compose up -d
```

访问 **http://localhost** 即可。

### 验证服务状态

```bash
docker compose ps
```

所有服务状态应为 `Up`：

```
NAME                STATUS
agentboard-backend     Up
agentboard-db          Up (healthy)
agentboard-frontend    Up
agentboard-nginx       Up
```

### 健康检查

- 后端：`curl http://localhost/api/health` → `{"status":"ok",...}`
- 前端：浏览器打开 http://localhost 应看到主界面

---

## 手动部署

### 1. 克隆项目

```bash
git clone <repo-url>
cd task-viz
```

### 2. 配置并启动 PostgreSQL

```bash
# 使用 Docker 启动 PostgreSQL（不依赖项目 docker-compose）
docker run -d \
  --name agentboard-db \
  -e POSTGRES_DB=taskviz \
  -e POSTGRES_USER=taskviz \
  -e POSTGRES_PASSWORD=taskviz \
  -p 5432:5432 \
  -v pgdata:/var/lib/postgresql/data \
  postgres:16-alpine
```

等待数据库就绪：

```bash
docker exec agentboard-db pg_isready -U taskviz
```

### 3. 初始化数据库 Schema

```bash
cd task-viz/apps/backend
psql postgres://taskviz:taskviz@localhost:5432/taskviz -f src/db/schema.sql
```

### 4. 配置后端

```bash
cd task-viz/apps/backend
cp .env.example .env   # 如有 .env.example
# 编辑 .env
```

`.env` 示例内容：

```env
DATABASE_URL=postgres://taskviz:taskviz@localhost:5432/taskviz
PORT=3001
NODE_ENV=development
OPENCLAW_DIR=/Users/<your-user>/.openclaw
```

### 5. 安装并启动后端

```bash
cd task-viz/apps/backend
npm install
npm run build
npm start
# 或开发模式：
npm run dev
```

### 6. 安装并启动前端

```bash
cd task-viz/apps/frontend
pnpm install
pnpm build
```

构建产物在 `dist/`，可使用任意静态文件服务器托管，或：

```bash
pnpm dev   # 开发模式 http://localhost:5173
```

### 7. 配置 Nginx（生产环境）

```bash
# 复制 nginx 配置
cp task-viz/nginx/nginx.conf /etc/nginx/conf.d/taskviz.conf

# 测试配置
nginx -t

# 重载 Nginx
nginx -s reload
```

> 如果不通过 Nginx，可让前端直接请求 `http://localhost:3001/api`（后端 CORS 已开放 `*`）

---

## 初始化 Agent 数据

AgentBoard 启动后不会自动注册 Agent。需要通过 API 手动注册（或通过 OpenClaw 自动注册流程）：

```bash
curl -X POST http://localhost:3001/api/agents \
  -H "Content-Type: application/json" \
  -d '{
    "id": "frontend",
    "name": "前端代理",
    "role": "frontend",
    "avatar": "👨‍💻",
    "color": "#3b82f6",
    "description": "负责前端开发任务"
  }'
```

---

## 验证安装

### 1. 健康检查

```bash
curl http://localhost:3001/health
# {"status":"ok","timestamp":"..."}
```

### 2. 查看 Agent 列表

```bash
curl http://localhost:3001/api/agents
# {"data":[...]}
```

### 3. 浏览器访问

- 前端：http://localhost（或前端 dev server 地址）
- 后端 API：http://localhost:3001

---

## 常见问题

### 数据库连接被拒绝

- 确认 PostgreSQL 正在运行：`docker ps | grep postgres`
- 确认端口未被占用：`lsof -i :5432`
- 确认 `DATABASE_URL` 格式正确：`postgres://user:password@host:port/dbname`

### 前端构建失败

- 确认 Node.js 版本 ≥ 18：`node -v`
- 确认 pnpm 版本 ≥ 8：`pnpm -v`
- 删除 `node_modules` 和 `pnpm-lock.yaml`，重新 `pnpm install`

### 任务派发无反应

- 确认 OpenClaw 已安装：`openclaw --version`
- 确认 `openclaw sessions spawn` 可用
- 检查 backend 日志中的错误输出

### 端口冲突

| 服务 | 默认端口 |
|------|---------|
| Nginx | 80 |
| Backend | 3001 |
| Frontend (dev) | 5173 |
| PostgreSQL | 5432 |

修改端口请编辑 `docker-compose.yml` 或对应的 `.env` 文件。

---

## 目录权限

backend 容器需要读取 `~/.openclaw` 目录（只读挂载）。确保目录存在且有权限：

```bash
ls -la ~/.openclaw
```
