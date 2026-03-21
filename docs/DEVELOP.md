# 开发指南

> 本地开发环境快速启动手册

## 前置依赖

- **Node.js** ≥ 20（建议 22）
- **PostgreSQL** ≥ 15（本地安装 或 Docker）
- **Git**
- **macOS / Linux**（Windows 通过 WSL2）

## 1. 本地开发环境搭建

### 1.1 克隆项目

```bash
git clone <repo-url>
cd task-viz
```

### 1.2 启动 PostgreSQL（Docker）

```bash
# 启动 Postgres 容器
docker run -d \
  --name agentboard-postgres \
  -e POSTGRES_DB=taskviz \
  -e POSTGRES_USER=taskviz \
  -e POSTGRES_PASSWORD=taskviz \
  -p 5432:5432 \
  postgres:16-alpine

# 等待启动完成
docker exec agentboard-postgres pg_isready -U taskviz
```

### 1.3 安装依赖

```bash
# 安装前端依赖
cd apps/frontend
npm install

# 安装后端依赖
cd ../backend
npm install
```

### 1.4 配置环境变量

**后端：**
```bash
cd apps/backend
cp .env.example .env   # 如果有 example 文件
# 或手动创建 .env，内容如下：
```

```
DATABASE_URL=postgres://taskviz:taskviz@localhost:5432/taskviz
PORT=3001
NODE_ENV=development
OPENCLAW_DIR=/Users/clawd/.openclaw
```

**前端（可选）：**
```bash
cd apps/frontend
cp .env.example .env
```

```
VITE_API_BASE_URL=http://localhost:3001/api
```

### 1.5 初始化数据库

```bash
cd apps/backend
# 方式A：如果有 db:init 脚本
npm run db:init

# 方式B：手动执行 schema.sql
psql postgres://taskviz:taskviz@localhost:5432/taskviz -f src/db/schema.sql
```

## 2. 前端开发

### 启动开发服务器

```bash
cd apps/frontend
npm run dev
```

- 访问地址：`http://localhost:3000`
- Vite 热重载已配置，修改代码自动刷新
- API 请求会代理到 `http://localhost:3001`（已在 vite.config.ts 中配置）

### 构建生产版本

```bash
npm run build
# 输出到 dist/
```

### 代码检查

```bash
npm run lint
```

## 3. 后端开发

### 启动开发服务器（热重载）

```bash
cd apps/backend
npm run dev
# 使用 ts-node，支持 TypeScript 热重载
```

### 手动编译 + 运行

```bash
# 编译 TypeScript
npm run build

# 运行
npm start
```

- 服务地址：`http://localhost:3001`
- 健康检查：`GET /health`
- SSE 端点：`GET /api/events`

## 4. 数据库迁移

### 执行完整 Schema

```bash
psql <DATABASE_URL> -f src/db/schema.sql
```

### 常用 psql 命令

```bash
# 连接数据库
psql postgres://taskviz:taskviz@localhost:5432/taskviz

# 列出所有表
\dt

# 查看表结构
\d tasks

# 查看数据
SELECT * FROM agents;
```

## 5. 测试方法

### 前端单元测试（Vitest）

```bash
cd apps/frontend
npx vitest run
# 或监听模式
npx vitest
```

### E2E 测试（Playwright）

```bash
cd apps/frontend

# 安装浏览器（首次）
npx playwright install

# 运行 E2E 测试
npx playwright test
```

**测试场景覆盖建议：**
- [ ] 创建项目 → 创建需求 → 创建任务
- [ ] 拖拽任务跨列移动
- [ ] 任务派发给 Agent 后状态流转
- [ ] Agent 状态面板正常展示
- [ ] SSE 推送更新任务卡片

### 后端 API 测试（手动）

使用 curl 或 Postman：

```bash
# 健康检查
curl http://localhost:3001/health

# 获取 Agent 状态
curl http://localhost:3001/api/agents/status

# 获取项目列表
curl http://localhost:3001/api/projects
```

## 6. Docker 本地开发

### 一键启动所有服务

```bash
cd task-viz
docker compose up
```

这将启动：
- `db`：PostgreSQL 16（端口 5432）
- `backend`：后端服务（端口 3001）
- `frontend`：前端静态文件（端口 80 → 映射到 3000）
- `nginx`：反向代理（端口 80）

> 注意：docker-compose 中后端已挂载 `/Users/clawd/.openclaw` 为只读，以访问 Agent session 文件。

### 查看日志

```bash
docker compose logs -f backend
docker compose logs -f frontend
```

### 停止

```bash
docker compose down
# 保留数据卷
docker compose down -v
```

## 7. 常见问题

### Q: 后端启动报 `pg` 连接错误
确认 PostgreSQL 已启动且 `DATABASE_URL` 正确：
```bash
docker ps  # 确认 db 容器在运行
```

### Q: SSE 连接失败
检查 nginx 配置中 SSE 相关的 `X-Accel-Buffering: no` 是否设置。

### Q: Agent 状态始终 offline
确认 `OPENCLAW_DIR` 环境变量指向正确的 openclaw 主目录，且运行后端的用户有权限读取 `~/.openclaw/agents/`。

### Q: 前端编译报错
```bash
cd apps/frontend
rm -rf node_modules package-lock.json
npm install
```

## 8. 开发工作流

```bash
# 1. 每天开始工作
git pull
docker compose up

# 2. 前端改代码（终端1）
cd apps/frontend && npm run dev

# 3. 后端改代码（终端2）
cd apps/backend && npm run dev

# 4. 提交代码
git add .
git commit -m "feat: ..."
git push
```
