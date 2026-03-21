# 可视化任务管理系统 - 后端服务

## 快速启动

### 1. 安装依赖

```bash
cd shared/repos/task-viz-backend
npm install
```

### 2. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env，填写 DATABASE_URL
```

### 3. 启动 PostgreSQL（Docker）

```bash
docker run -d \
  --name agentboard-postgres \
  -e POSTGRES_DB=taskviz \
  -e POSTGRES_USER=taskviz \
  -e POSTGRES_PASSWORD=taskviz \
  -p 5432:5432 \
  postgres:16-alpine
```

### 4. 启动后端（开发模式）

```bash
npm run dev
# 监听 3001 端口
```

### 5. Docker Compose 方式

```bash
docker-compose up --build
# 后端: http://localhost:3001
# PostgreSQL: localhost:5432
```

## API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET/POST | `/api/projects` | 项目列表/创建 |
| GET/PUT/DELETE | `/api/projects/:id` | 项目详情/更新/删除 |
| GET/POST | `/api/requirements` | 需求列表/创建 |
| GET/PUT/DELETE | `/api/requirements/:id` | 需求详情/更新/删除 |
| GET/POST | `/api/tasks` | 任务列表/创建 |
| GET/PUT/DELETE | `/api/tasks/:id` | 任务详情/更新/删除 |
| PATCH | `/api/tasks/:id/move` | 移动任务 |
| POST | `/api/tasks/:id/dispatch` | 派发任务 |
| POST | `/api/tasks/:id/archive` | 归档任务 |
| POST | `/api/tasks/:id/restore` | 恢复任务 |
| GET | `/api/agents/status` | 所有 Agent 状态 |
| GET | `/api/agents/global-monitor` | 全局 Agent 监控 |
| GET | `/api/agents/:id/sessions` | Agent 的 session 列表 |
| GET | `/api/agents/:id/sessions/:sid/timeline` | Session 对话流 |
| GET | `/api/events` | SSE 实时推送 |

## SSE 事件类型

- `agent_status` - Agent 状态变更
- `task_update` - 任务更新（移动/编辑）
- `task_agent_status` - 任务 Agent 工作状态变更
- `notification` - 新通知
- `heartbeat` - 保活心跳（每 30s）

## 技术栈

- Node.js + Express + TypeScript
- PostgreSQL（pg 连接池）
- SSE（Server-Sent Events）实时推送
- fs.watch 文件监听（OpenClaw session 实时）
- OpenClaw CLI 集成（Agent 状态轮询 + 任务派发）
- Docker Compose 部署
