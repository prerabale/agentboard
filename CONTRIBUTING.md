# 贡献指南

感谢您对 AgentBoard 的关注！我们欢迎各种形式的贡献，包括但不限于 Bug 修复、功能开发、文档完善等。

---

## 开发环境搭建

### 必要条件

- **Node.js** ≥ 18（推荐 Node 20）
- **pnpm** ≥ 8（前端包管理器）
- **PostgreSQL** ≥ 16（本地开发用）
- **Docker & Docker Compose**（用于启动数据库和 nginx）
- **OpenClaw**（用于任务派发功能，本地开发建议配置好 `~/.openclaw`）

### 1. 克隆项目

```bash
git clone <repo-url>
cd task-viz
```

### 2. 启动基础设施（数据库 + Nginx）

```bash
# 仅启动数据库和 nginx（不启动 frontend/backend dev server）
docker compose up -d db nginx
```

### 3. 配置数据库

PostgreSQL 启动后会自动创建 `taskviz` 数据库（用户/密码均为 `taskviz`）。

如需手动初始化，运行：

```bash
cd apps/backend
psql postgres://taskviz:taskviz@localhost:5432/taskviz -f src/db/schema.sql
```

### 4. 启动后端（开发模式）

```bash
cd apps/backend

# 安装依赖
npm install

# 启动开发服务器（热重载）
npm run dev
```

后端默认监听 `http://localhost:3001`。

### 5. 启动前端（开发模式）

```bash
cd apps/frontend

# 安装依赖
pnpm install

# 启动 Vite 开发服务器（热重载）
pnpm dev
```

前端默认监听 `http://localhost:5173`。

> **注意**：开发模式下前端直接请求 `http://localhost:3001/api`（后端 CORS 已开放）。Nginx 仅在生产构建时使用。

### 6. 环境变量

前端可创建 `.env.local` 覆盖默认配置：

```env
VITE_API_BASE=http://localhost:3001
```

后端使用 `apps/backend/.env`（参考 `.env.example`）：

```env
DATABASE_URL=postgres://taskviz:taskviz@localhost:5432/taskviz
PORT=3001
OPENCLAW_DIR=/Users/<your-user>/.openclaw
```

---

## 代码规范

### TypeScript

- 严格模式（`"strict": true`）
- 禁止 `any`，优先使用 `unknown` + 类型守卫
- 接口命名：`I` 前缀仅用于与后端 JSON 混用时的特殊场景

### 前端（React）

- 使用 **函数组件** + **Hooks**，禁止 class 组件
- 组件文件用 `.tsx`，纯工具函数用 `.ts`
- 样式：优先使用 Ant Design 组件和 token，其次用 CSS Modules，避免内联 `style`（除非动态值）
- 每个组件独立文件，不在同一文件声明多个组件

### 后端（Express）

- 路由文件放在 `routes/`，每个资源一个文件（如 `tasks.ts`）
- 业务逻辑放在 `services/`
- 数据库操作集中在 `db/` 目录
- 所有 async handler 用 `try/catch` 包裹，错误统一通过 `app.use((err, req, res, next) => {...})` 处理

### 数据库

- 使用 **kebab-case** 表名和列名（如 `task_agents`、`created_at`）
- 所有表必须有 `created_at` 和 `updated_at`（`TIMESTAMPTZ NOT NULL DEFAULT NOW()`）
- 外键必须显式命名
- 敏感数据（密码等）必须哈希存储

### Git Commit 规范

使用 [Conventional Commits](https://www.conventionalcommits.org/)：

```
<type>(<scope>): <subject>

# 示例
feat(tasks): add dispatch endpoint
fix(agents): correct status inference for idle agents
docs(readme): add architecture diagram
```

**type 列表**：`feat` / `fix` / `docs` / `style` / `refactor` / `test` / `chore`

---

## Pull Request 流程

### 1. Fork & Clone

```bash
# Fork 后克隆你自己的 fork
git clone https://github.com/<your-username>/task-viz.git
cd task-viz
```

### 2. 创建分支

```bash
git checkout -b feat/<feature-name>
# 或修复
git checkout -b fix/<bug-description>
```

### 3. 开发 & 提交

```bash
git add .
git commit -m "feat(tasks): add priority filter to task list"
```

### 4. 推送

```bash
git push origin feat/<feature-name>
```

### 5. 打开 PR

在 GitHub 上打开 Pull Request，描述：

- **做了什么**（What）
- **为什么做**（Why）
- **如何测试**（How to test）

### 6. Code Review

- 所有 PR 必须通过 CI（lint + type check + build）
- 至少 1 人 Review 通过后方可合并
- 如有冲突，先 rebase 再合并

---

## 常见问题

**Q: 数据库连接失败？**
确认 PostgreSQL 已启动且 `DATABASE_URL` 正确。开发环境建议用 Docker 启动：`docker compose up -d db`

**Q: 任务派发不生效？**
确认 OpenClaw 已安装且 `openclaw sessions spawn` 命令可用。检查 backend 日志中的错误信息。

**Q: SSE 不推送？**
确认前端 `createSSEConnection()` 已调用，且网络没有被阻断（SSE 走 HTTP 长连接）。

---

再次感谢您的贡献！🦐
