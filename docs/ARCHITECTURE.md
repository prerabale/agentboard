# 架构设计文档

本文档详细介绍 AgentBoard 的系统架构、核心模块设计、数据流和 API 规范。

---

## 系统架构

```
┌──────────────────────────────────────────────────────────┐
│                     用户浏览器                            │
│     React 19 + Ant Design 6 + Zustand + SSE Client      │
└──────────────────────────┬───────────────────────────────┘
                           │ HTTP / SSE
                           ▼
┌──────────────────────────────────────────────────────────┐
│                    Nginx (反向代理)                        │
│              :80 → frontend (/) / api/*                  │
└──────┬───────────────────────────┬──────────────────────┘
       │ 静态资源 (前端构建产物)       │ /api/*
       ▼                           ▼
┌──────────────────┐   ┌──────────────────────────────────┐
│   React Frontend  │   │     Node.js Backend :3001        │
│   (Vite 产物)     │   │  Express + SSE + pg               │
└──────────────────┘   │                                   │
                       │  Routes:                           │
                       │  ├─ agents        (Agent 注册/状态)  │
                       │  ├─ tasks         (CRUD/派发/移动)  │
                       │  ├─ projects       (项目/看板)       │
                       │  ├─ requirements  (需求管理)        │
                       │  ├─ events        (SSE 事件流)      │
                       │                                   │
                       │  Services:                         │
                       │  ├─ SSEEmitter    (发布/订阅总线)    │
                       │  ├─ Dispatcher    (任务派发)        │
                       │  ├─ Watcher       (Session 监听)   │
                       │  └─ OpenClaw      (CLI 封装)       │
                       └───────────────────┬────────────────┘
                                           │ pg / fs
                       ┌───────────────────┴────────────────┐
                       ▼                                    ▼
              ┌─────────────────┐              ┌────────────────────┐
              │  PostgreSQL 16  │              │ ~/.openclaw (只读)  │
              │  (taskviz DB)   │              │ agents/...sessions/ │
              └─────────────────┘              └────────────────────┘
```

---

## 核心模块

### 1. 前端（apps/frontend）

#### 状态管理（Zustand Stores）

| Store | 职责 |
|-------|------|
| `projectStore` | 项目列表、当前项目、看板数据 |
| `taskStore` | 任务列表、任务详情、拖拽状态 |
| `agentStore` | Agent 列表、状态、会话数据 |

#### 路由

| 路径 | 组件 | 说明 |
|------|------|------|
| `/` | Home | 首页 |
| `/projects` | ProjectList | 项目列表 |
| `/projects/:id` | ProjectDetail | 项目详情（看板） |
| `/agents` | AgentMonitor | Agent 全局监控 |
| `/agents/:id` | AgentSessionDetail | Agent 会话详情+时间线 |

#### SSE 订阅

前端通过 `services/sse.ts` 中的 `createSSEConnection()` 建立 SSE 长连接，订阅以下事件：

- `task_update` — 任务移动/归档
- `task_agent_status` — Agent 工作状态变更
- `dispatch_result` — 派发结果

---

### 2. 后端（apps/backend）

#### Routes

| 路由文件 | 路径前缀 | 说明 |
|---------|---------|------|
| `agents.ts` | `/api/agents` | Agent 注册、状态、会话列表、时间线 |
| `tasks.ts` | `/api/tasks` | 任务 CRUD、移动、派发、归档 |
| `projects.ts` | `/api/projects` | 项目/看板/列/标签管理 |
| `requirements.ts` | `/api/requirements` | 需求管理 |
| `events.ts` | `/api/events` | SSE 事件流端点 |

#### Services

**SSEEmitter** (`services/sseEmitter.ts`)

发布/订阅模式的 SSE 总线，所有模块通过它向所有连接的前端推送事件。

```typescript
// 发布事件
SSEEmitter.emit('task_update', { taskId, columnId, taskOrder })

// SSE 端点 (events.ts)
router.get('/', (req, res) => {
  SSEEmitter.subscribe(req, res)
})
```

**Dispatcher** (`services/dispatcher.ts`)

负责将任务派发给 Agent：
1. 更新 DB 状态为 `dispatching`
2. 构建任务 Prompt（含任务描述、所属项目/需求）
3. 调用 `openclaw sessions spawn --agent <id> --prompt "<prompt>" --json`
4. 轮询 Session 状态，状态变更后更新 DB 并推送 SSE
5. Session 结束后更新 `work_status` 为 `completed` 或 `exception`

**Watcher** (`services/watcher.ts`)

fs.watch 监控 `~/.openclaw/agents/<agent-id>/sessions/` 目录，新文件写入时解析 JSONL 并更新 `agent_sessions` 表。

**OpenClaw** (`services/openclaw.ts`)

封装 `openclaw` CLI 调用：
- `listAgents()` — 读取 agents.json
- `startAgentPoller()` — 每 30s 轮询所有 Agent 的 Session 状态

---

### 3. 数据库设计

#### ER 关系图（简化）

```
users ──┬── projects ── boards ── columns ── tasks
        │                            │
        │                            └── labels (board_id)
        │
        ├── tasks.assignee_id (FK users)
        │    └── task_labels ── labels
        │    └── task_agents ── agents (work_status)
        │    └── operation_logs
        │    └── comments
        │
        └── notifications (FK users, tasks)

agents ── task_agents ── tasks
     └─ agent_sessions
```

#### 关键表说明

| 表名 | 说明 |
|------|------|
| `agents` | Agent 注册表（手动注册或 OpenClaw 同步） |
| `tasks` | 任务主表，含 `column_id`（所在列）、`task_order`（列内排序） |
| `task_agents` | 任务-Agent 关联，含 `work_status`（not_started/dispatching/in_progress/completed/exception） |
| `agent_sessions` | Agent Session 记录，从 JSONL 解析入库 |
| `operation_logs` | 任务操作日志，用于历史回溯 |

#### 状态机

**Agent 状态推断**（`inferStatus`）：

```
age < 5min && tokens > 0 → online-busy
age < 30min && tokens > 0 → online-idle
age < 5min → online-subagent
else → offline
```

**Task-Agent 工作流**：

```
not_started → dispatching → in_progress → completed
                             ↓
                         exception (出错)
```

---

## API 列表

### Agents

| Method | Path | 说明 |
|--------|------|------|
| GET | `/api/agents` | 列出所有 Agent |
| GET | `/api/agents/:id` | 获取单个 Agent |
| POST | `/api/agents` | 注册/更新 Agent |
| GET | `/api/agents/status` | 获取所有 Agent 实时状态 |
| GET | `/api/agents/global-monitor` | 全局监控视图 |
| GET | `/api/agents/:id/sessions` | Agent 的 Session 列表 |
| GET | `/api/agents/:id/sessions/:sid/timeline` | Session 时间线（JSONL 解析） |

### Tasks

| Method | Path | 说明 |
|--------|------|------|
| GET | `/api/tasks` | 列出任务（支持 boardId/assigneeId/priority 筛选） |
| POST | `/api/tasks` | 创建任务 |
| GET | `/api/tasks/:id` | 获取任务详情（含评论、日志） |
| PUT | `/api/tasks/:id` | 更新任务 |
| DELETE | `/api/tasks/:id` | 删除任务 |
| PATCH | `/api/tasks/:id/move` | 移动任务（换列/排序） |
| POST | `/api/tasks/:id/dispatch` | 派发任务给 Agent |
| POST | `/api/tasks/:id/archive` | 归档任务 |
| POST | `/api/tasks/:id/restore` | 恢复任务 |

### Projects

| Method | Path | 说明 |
|--------|------|------|
| GET/POST | `/api/projects` | 列出/创建项目 |
| GET/PUT/DELETE | `/api/projects/:id` | 项目 CRUD |
| GET/POST | `/api/projects/:id/boards` | 项目的看板 |
| GET/POST | `/api/boards/:id/columns` | 看板的列 |
| GET/POST | `/api/boards/:id/labels` | 看板的标签 |

### Requirements

| Method | Path | 说明 |
|--------|------|------|
| GET/POST | `/api/requirements` | 列出/创建需求 |
| GET/PUT/DELETE | `/api/requirements/:id` | 需求 CRUD |

### SSE

| Path | 说明 |
|------|------|
| `GET /api/events` | SSE 事件流（需保持连接） |

---

## 数据流向

### 任务创建

```
用户点击创建 → Frontend POST /api/tasks → Backend 写入 DB → 
SSEEmitter.emit('task_update') → 所有订阅的前端更新 UI
```

### 任务派发

```
用户点击派发 → Frontend POST /api/tasks/:id/dispatch → 
Backend 调用 openclaw sessions spawn → 
轮询 Session 状态 → 更新 task_agents.work_status → 
SSEEmitter.emit → 前端显示派发进度
```

### Agent 状态更新

```
Watcher/OpenClaw poller → 检测 Session 变更 → 
更新 agent_sessions 表 → SSEEmitter.emit → 
AgentMonitor 页面实时刷新状态
```

---

## 技术选型理由

| 组件 | 选型 | 理由 |
|------|------|------|
| 前端状态 | Zustand | 轻量、无 boilerplate、TypeScript 友好 |
| 实时推送 | SSE | 相比 WebSocket 更简单、单向推送场景匹配、无需持久化 |
| DB | PostgreSQL | 关系型数据、JSONB 支持（operation_logs）、触发器 |
| 任务派发 | openclaw CLI | 与 OpenClaw 生态深度集成 |
| 反向代理 | Nginx | 生产级稳定性、静态资源缓存、反向代理 |
