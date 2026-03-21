# API Reference

> Base URL: `http://localhost:3001/api`
> 响应格式：统一 JSON `{ data: T }`
> 错误格式：`{ "error": string, "message": string }`

---

## 统一响应格式

```typescript
// 成功
{ "data": T }
{ "data": T[], "total": number }  // 列表

// 分页（部分接口）
{ "data": T[], "total": number, "page": number, "pageSize": number }

// SSE 事件流
event: <event_type>
data: <JSON>
```

---

## Projects

### GET /projects
获取所有项目列表。

**响应：**
```json
{
  "data": [
    {
      "id": "uuid",
      "name": "string",
      "description": "string|null",
      "status": "active|archived",
      "ownerId": "uuid",
      "ownerName": "string",
      "requirementCount": 3,
      "taskCount": 12,
      "createdAt": "ISO8601",
      "updatedAt": "ISO8601"
    }
  ],
  "total": 5
}
```

---

### POST /projects
创建新项目。

**请求：**
```json
{
  "name": "string",
  "description": "string|null",
  "ownerId": "uuid|null"
}
```

**响应：** `201 Created`
```json
{
  "data": {
    "id": "uuid",
    "name": "string",
    "description": "string|null",
    "status": "active",
    "ownerId": "uuid",
    "createdAt": "ISO8601",
    "updatedAt": "ISO8601"
  }
}
```

---

### GET /projects/:id
获取项目详情（含需求列表）。

**响应：**
```json
{
  "data": {
    "id": "uuid",
    "name": "string",
    "description": "string|null",
    "status": "active",
    "ownerId": "uuid",
    "requirements": [
      {
        "id": "uuid",
        "name": "string",
        "status": "in_progress",
        "priority": "medium",
        "agents": ["frontend", "backend"]
      }
    ],
    "createdAt": "ISO8601",
    "updatedAt": "ISO8601"
  }
}
```

---

### PUT /projects/:id
更新项目。

**请求：**
```json
{
  "name": "string|null",
  "description": "string|null",
  "status": "active|archived|null"
}
```

---

### DELETE /projects/:id
删除项目（级联删除需求、任务）。

**响应：** `200 OK`
```json
{ "data": { "id": "uuid" } }
```

---

## Requirements

### GET /requirements
获取所有需求。

### POST /requirements
创建需求。

**请求：**
```json
{
  "projectId": "uuid",
  "name": "string",
  "description": "string|null",
  "priority": "high|medium|low"
}
```

---

## Tasks

### GET /boards/:boardId/tasks
获取看板下所有任务。

**查询参数：**

| 参数 | 类型 | 说明 |
|------|------|------|
| `boardId` | UUID | 必填，看板 ID |
| `columnId` | UUID | 按列筛选 |
| `assigneeId` | UUID | 按负责人筛选 |
| `priority` | string | high/medium/low |
| `archived` | boolean | 是否包含归档（`true` / `false` / `all`）|
| `search` | string | 关键词搜索（标题/描述）|

**响应：**
```json
{
  "data": [
    {
      "id": "uuid",
      "title": "string",
      "description": "string|null",
      "priority": "high",
      "columnId": "uuid",
      "boardId": "uuid",
      "taskOrder": 0,
      "archived": false,
      "dueDate": "2026-03-25",
      "assignee": { "id": "uuid", "name": "string" },
      "labels": [{ "id": "uuid", "name": "string", "color": "#ff0000" }],
      "agentWorkStatus": "in_progress",
      "agentName": "Frontend",
      "createdAt": "ISO8601",
      "updatedAt": "ISO8601"
    }
  ]
}
```

---

### POST /boards/:boardId/tasks
创建任务。

**请求：**
```json
{
  "boardId": "uuid",
  "columnId": "uuid",
  "title": "string",
  "description": "string|null",
  "assigneeId": "uuid|null",
  "requirementId": "uuid|null",
  "priority": "high|medium|low",
  "dueDate": "YYYY-MM-DD|null",
  "labelIds": ["uuid"],
  "agentId": "string|null"
}
```

**响应：** `201 Created`

---

### GET /tasks/:id
获取任务详情（含评论、操作日志）。

**响应：**
```json
{
  "data": {
    "id": "uuid",
    "title": "string",
    "description": "string|null",
    "priority": "high",
    "columnId": "uuid",
    "boardId": "uuid",
    "assigneeId": "uuid|null",
    "dueDate": "2026-03-25",
    "taskOrder": 0,
    "archived": false,
    "labels": [...],
    "comments": [
      { "id": "uuid", "userId": "uuid", "userName": "string", "content": "string", "createdAt": "ISO8601" }
    ],
    "operationLogs": [
      { "id": "uuid", "action": "move", "before": {}, "after": {}, "createdAt": "ISO8601" }
    ],
    "createdAt": "ISO8601",
    "updatedAt": "ISO8601"
  }
}
```

---

### PUT /tasks/:id
更新任务（任意字段可单独更新）。

**请求：**
```json
{
  "title": "string|null",
  "description": "string|null",
  "priority": "high|medium|low|null",
  "assigneeId": "uuid|null",
  "dueDate": "YYYY-MM-DD|null",
  "labelIds": ["uuid"]
}
```

---

### DELETE /tasks/:id
删除任务。

---

### PATCH /tasks/:id/move
移动任务（跨列移动或列内排序）。

**请求：**
```json
{
  "columnId": "uuid",
  "taskOrder": 2
}
```

**副作用：**
- 重排目标列所有任务的 `task_order`
- 记录 `operation_logs`（action: `move`）
- 推送 SSE `task_update` 事件

---

### POST /tasks/:id/dispatch
派发任务给 Agent。

**请求：**
```json
{
  "agentId": "frontend"
}
```

**响应：** `201 Created`
```json
{
  "data": {
    "taskAgentId": "uuid",
    "sessionId": "string|null",
    "workStatus": "dispatching"
  }
}
```

---

### POST /tasks/:id/archive
归档任务。

**响应：**
```json
{ "data": { "id": "uuid", "archived": true } }
```

---

### POST /tasks/:id/restore
从归档恢复任务。

---

## Agents

### GET /agents
获取所有 Agent 注册信息。

**响应：**
```json
{
  "data": [
    {
      "id": "frontend",
      "name": "Frontend",
      "role": "前端开发",
      "avatar": "F",
      "color": "#8b5cf6",
      "description": "...",
      "isActive": true,
      "createdAt": "ISO8601"
    }
  ]
}
```

---

### GET /agents/status
获取所有 Agent 实时状态（从 DB 聚合）。

**响应：**
```json
{
  "data": [
    {
      "id": "frontend",
      "name": "Frontend",
      "role": "前端开发",
      "avatar": "F",
      "color": "#8b5cf6",
      "status": "online-busy|online-idle|online-subagent|offline",
      "sessions": [
        {
          "sessionId": "agent:frontend:main",
          "ageMs": 484549903,
          "totalTokens": 128400,
          "updatedAt": "ISO8601"
        }
      ],
      "currentTask": "TASK-003",
      "currentTaskId": "uuid"
    }
  ]
}
```

**状态推断规则：**

| 状态 | 条件 |
|------|------|
| `online-busy` | ageMs < 5min 且 totalTokens > 0 |
| `online-idle` | ageMs 5-30min 且 totalTokens > 0 |
| `online-subagent` | ageMs < 5min 且为 subagent session |
| `offline` | 其他情况 |

---

### GET /agents/global-monitor
全局 Agent 监控视图。

**响应：**
```json
{
  "data": [
    {
      "id": "frontend",
      "name": "Frontend",
      "role": "前端开发",
      "color": "#8b5cf6",
      "avatar": "F",
      "isActive": true,
      "status": "online-busy",
      "sessionCount": 2,
      "sessions": [...],
      "currentTask": "开发状态面板"
    }
  ]
}
```

---

### GET /agents/:id/sessions
获取指定 Agent 的 session 历史（最多 50 条）。

**响应：**
```json
{
  "data": [
    {
      "id": "uuid",
      "agentId": "frontend",
      "sessionId": "string",
      "key": "channel:peer",
      "status": "active|ended",
      "ageMs": 484549903,
      "totalTokens": 128400,
      "updatedAt": "ISO8601",
      "endedAt": "ISO8601|null"
    }
  ]
}
```

---

### GET /agents/:id/sessions/:sid/timeline
获取某个 session 的完整对话流（Turn by Turn）。

**响应：**
```json
{
  "data": {
    "sessionId": "string",
    "agentId": "frontend",
    "status": "active|ended",
    "turns": [
      {
        "turnNumber": 1,
        "label": "需求分析",
        "thinking": "正在读取任务描述...",
        "toolCalls": [
          {
            "name": "read",
            "args": { "path": "src/App.tsx" },
            "result": "export default function App()...",
            "durationMs": 12
          }
        ],
        "finalResponse": "已理解任务，开始编写代码。",
        "timestamp": "ISO8601"
      }
    ]
  }
}
```

---

## SSE Events

**端点：** `GET /api/events`

> 前端通过 `new EventSource('/api/events')` 连接。后端推送以下事件类型：

### event: agent_status
Agent 状态变更。
```json
{ "agentId": "frontend", "status": "online-busy", "sessionCount": 2 }
```

### event: task_update
任务移动或编辑。
```json
{ "taskId": "uuid", "boardId": "uuid", "columnId": "uuid", "taskOrder": 2 }
```

### event: task_agent_status
任务 Agent 工作状态变更。
```json
{ "taskId": "uuid", "agentId": "frontend", "workStatus": "in_progress" }
```

### event: notification
新通知。
```json
{ "id": "uuid", "type": "assigned", "content": "任务已分配给你" }
```

### event: heartbeat
保活心跳，每 30 秒一次。
```json
{ "ts": "ISO8601" }
```

**连接示例：**
```
event: agent_status
data: {"agentId":"frontend","status":"busy","sessionCount":2}

event: heartbeat
data: {"ts":"2026-03-21T10:35:00Z"}
```

---

## Health Check

### GET /health
服务健康检查，无需认证。

**响应：**
```json
{ "status": "ok", "timestamp": "ISO8601" }
```
