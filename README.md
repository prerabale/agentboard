# 🦐 AgentBoard — 可视化任务管理系统

```
 ██████╗ ███████╗███╗   ██╗ ██████╗ ██╗   ██╗███████╗███████╗
 ██╔══██╗██╔════╝████╗  ██║██╔════╝ ██║   ██║██╔════╝██╔════╝
 ██████╔╝█████╗  ██╔██╗ ██║██║  ███╗██║   ██║███████╗███████╗
 ██╔══██╗██╔══╝  ██║╚██╗██║██║   ██║██║   ██║╚════██║╚════██║
 ██║  ██║███████╗██║ ╚████║╚██████╔╝╚██████╔╝███████║███████║
 ╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝ ╚═════╝  ╚═════╝ ╚══════╝╚══════╝
```

> 一个面向 AI Agent 团队的可视化任务管理平台，支持任务派发、实时状态监控与 SSE 推送。

**一句话介绍**：让 Agent 的工作像 Kanban 一样直观可见。

---

## ⚠️ 测试版声明

> **当前版本为测试版（v0.x），不建议在生产环境中使用。** 功能和 API 可能在后续版本中发生变化。

---

## ⚠️ 重要说明

- **针对 OpenClaw**：本项目专为 [OpenClaw](https://github.com/openclaw/openclaw) 设计，需要配合 OpenClaw Gateway 使用
- **本地运行**：由于直接读取 OpenClaw 的 Session 文件，不支持远程部署
- **依赖 OpenClaw CLI**：后端通过 `openclaw` 命令行工具实现任务派发和 Agent 状态查询

---

## ✨ 核心功能

| 功能 | 说明 |
|------|------|
| �看板视图 | 支持拖拽的任务看板（To Do / In Progress / Done 等列） |
| 🤖 Agent 可视化管理 | 注册、监控 Agent 状态、查看活跃 Session |
| 📡 任务派发 | 一键将任务派发给指定 Agent，自动跟踪执行状态 |
| 🔔 SSE 实时推送 | 所有任务/Agent 状态变更实时推送到前端，无需轮询 |
| 📋 需求→任务拆解 | 支持从需求池创建任务，建立需求-任务层级关系 |
| 📱 响应式设计 | 桌面/平板/手机自适应布局 |
| 🕐 Agent 会话时间线 | 解析 Agent Session JSONL 文件，呈现完整思考/工具调用链路 |
| 📊 操作日志 | 完整记录任务的所有变更，支持历史回溯 |

---

## 🏗 技术架构

```
┌─────────────────────────────────────────────────────────────────┐
│                           用户浏览器                              │
│                    React 19 + Ant Design 6                       │
│                      (SSE 长连接订阅实时事件)                      │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTP / SSE (nginx 反向代理)
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Nginx (端口 80)                           │
│              反向代理 → frontend / api/* → backend                │
└──────┬──────────────────────────┬───────────────────────────────┘
       │ 静态资源                    │ /api/*
       ▼                           ▼
┌──────────────────┐    ┌──────────────────────────────────────────┐
│   React Frontend  │    │          Node.js Backend (端口 3001)     │
│  (Vite 构建产物)   │    │  Express + SSE + PostgreSQL              │
└──────────────────┘    │                                           │
                        │  ┌─────────┐ ┌─────────┐ ┌─────────────┐  │
                        │  │ Agents  │ │ Tasks   │ │ Projects/   │  │
                        │  │ Router  │ │ Router  │ │ Requirements │  │
                        │  └────┬────┘ └────┬────┘ └──────┬──────┘  │
                        │       │           │              │         │
                        │  ┌────▼───────────▼───────────────▼──────┐ │
                        │  │         SSE Emitter (发布/订阅)       │ │
                        │  └───────────────────────────────────────┘ │
                        │                                           │
                        │  ┌──────────────┐ ┌────────────────────┐  │
                        │  │   Watcher    │ │     Dispatcher      │  │
                        │  │ (监控 Session │ │ (openclaw sessions  │  │
                        │  │   JSONL 文件) │ │    spawn 任务派发)  │  │
                        │  └──────────────┘ └────────────────────┘  │
                        └───────────────────────┬───────────────────┘
                                                │ pg 驱动
                                                ▼
                        ┌──────────────────────────────────────────┐
                        │           PostgreSQL 16                  │
                        │  agents / tasks / projects / boards /     │
                        │  requirements / task_agents / sessions   │
                        └──────────────────────────────────────────┘
```

---

## 🚀 快速启动

### 前置条件

- Docker & Docker Compose
- OpenClaw 已安装并配置（用于任务派发功能）

### 启动命令

```bash
# 克隆项目
git clone <repo-url>
cd task-viz

# 一键启动（所有服务）
docker compose up -d

# 查看日志
docker compose logs -f
```

启动后访问 **http://localhost:3000** 即可使用。

### ⚠️ 重要：OpenClaw 目录挂载

**必须配置**：后端容器需要读取本机的 OpenClaw 实例目录才能获取 Agent 会话信息。

在 `docker-compose.yml` 中找到以下配置，**将 `/Users/clawd/.openclaw` 改为你本机 OpenClaw 的实际安装路径**：

```yaml
backend:
  volumes:
    - /你的/openclaw/路径:/root/.openclaw:ro   # 改为你的 OpenClaw 实例目录
```

如果路径不正确，Agent 状态监控和会话时间线功能将无法使用。

### ⚠️ 数据库持久化

数据库数据挂载到 `~/.agentboard/data`（宿主机用户目录），删除容器后数据不会丢失。首次启动会自动创建目录。如需迁移数据，直接拷贝该目录即可。

---

## 📷 界面预览（文字描述）

- **看板视图**：左侧 Project 列表 → 点击进入 Board，列支持拖拽排序，任务卡片显示优先级、负责人、标签
- **Agent 监控页**：卡片网格展示各 Agent 状态（在线忙碌 / 在线空闲 / 离线），点击进入详情
- **会话时间线**：以折叠卡片形式展示每一轮 Agent 的思考过程、工具调用及最终回复
- **任务派发**：在任务详情页点击"派发"按钮，选择目标 Agent，实时显示派发进度

---

## 🎯 适用场景

- **AI Agent 团队协作**：多个 Agent（如 frontend/backend/qa 等）协同开发时，统一管理任务分配与进度
- **任务可视化追踪**：将 OpenClaw Agent 的工作纳入 Kanban 流程管理
- **Agent 行为审计**：通过 Session 时间线回放 Agent 的完整思考和工具调用过程
- **项目需求拆解**：从需求 → 任务二级拆解，建立完整的需求-任务追踪链

---

## 🛠 技术栈

| 层级 | 技术选型 |
|------|---------|
| 前端框架 | React 19 + TypeScript |
| UI 组件库 | Ant Design 6 |
| 状态管理 | Zustand |
| 路由 | React Router 7 |
| 前端构建 | Vite 8 |
| 后端框架 | Express 4 + Node.js |
| 数据库 | PostgreSQL 16 |
| 实时推送 | Server-Sent Events (SSE) |
| 任务派发 | OpenClaw CLI (`sessions spawn`) |
| 反向代理 | Nginx (Alpine) |
| 容器化 | Docker + Docker Compose |
| 会话文件解析 | Node.js fs + readline (JSONL) |

---

## 📁 项目结构

```
task-viz/
├── docker-compose.yml          # 全量服务编排
├── nginx/
│   └── nginx.conf              # Nginx 反向代理配置
├── apps/
│   ├── frontend/               # React 前端
│   │   ├── src/
│   │   │   ├── components/     # 公共组件（Sidebar、KanbanBoard…）
│   │   │   ├── pages/          # 页面（ProjectList、AgentMonitor…）
│   │   │   ├── services/       # API 调用与 SSE 连接
│   │   │   ├── stores/         # Zustand 状态管理
│   │   │   └── types/          # TypeScript 类型定义
│   │   └── Dockerfile
│   └── backend/               # Express 后端
│       ├── src/
│       │   ├── routes/         # API 路由（agents、tasks、projects…）
│       │   ├── services/      # 核心服务（SSEEmitter、Dispatcher、Watcher）
│       │   └── db/            # 数据库连接与 Schema 初始化
│       └── Dockerfile
└── docs/                      # 详细文档
    ├── INSTALL.md
    ├── ARCHITECTURE.md
    └── DEPLOY.md
```

---

## 📄 许可证

MIT License

---

🦐 **AgentBoard** — 让 AI Agent 的工作一目了然。
