-- ============================================================
-- 可视化任务管理系统 - 数据库 Schema
-- PostgreSQL 15+
-- ============================================================

-- ============================================================
-- 1. users（用户）
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  avatar_url    VARCHAR(500),
  role          VARCHAR(20) NOT NULL DEFAULT 'member'
                  CHECK (role IN ('admin', 'member', 'viewer')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ============================================================
-- 2. projects（项目）
-- ============================================================
CREATE TABLE IF NOT EXISTS projects (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(200) NOT NULL,
  description TEXT,
  status      VARCHAR(20) NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'archived')),
  owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);

-- ============================================================
-- 3. requirements（需求）
-- ============================================================
CREATE TABLE IF NOT EXISTS requirements (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name        VARCHAR(200) NOT NULL,
  description TEXT,
  status      VARCHAR(20) NOT NULL DEFAULT 'in_progress'
                CHECK (status IN ('in_progress', 'done', 'archived')),
  priority    VARCHAR(10) NOT NULL DEFAULT 'medium'
                CHECK (priority IN ('high', 'medium', 'low')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_requirements_project ON requirements(project_id);
CREATE INDEX IF NOT EXISTS idx_requirements_status  ON requirements(status);

-- ============================================================
-- 4. agents（Agent 注册表）
-- ============================================================
CREATE TABLE IF NOT EXISTS agents (
  id          VARCHAR(50) PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  role        VARCHAR(100),
  avatar      VARCHAR(10) NOT NULL,
  color       VARCHAR(7) NOT NULL,
  description TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 5. boards（看板）
-- ============================================================
CREATE TABLE IF NOT EXISTS boards (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID REFERENCES projects(id) ON DELETE CASCADE,
  name        VARCHAR(200) NOT NULL,
  description TEXT,
  owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_boards_project  ON boards(project_id);
CREATE INDEX IF NOT EXISTS idx_boards_owner    ON boards(owner_id);

-- ============================================================
-- 6. columns（看板列）
-- ============================================================
CREATE TABLE IF NOT EXISTS columns (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id     UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name         VARCHAR(100) NOT NULL,
  column_order INT NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(board_id, column_order)
);

CREATE INDEX IF NOT EXISTS idx_columns_board ON columns(board_id);

-- ============================================================
-- 7. labels（标签）
-- ============================================================
CREATE TABLE IF NOT EXISTS labels (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id   UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name       VARCHAR(50) NOT NULL,
  color      VARCHAR(7) NOT NULL DEFAULT '#718096',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(board_id, name)
);

CREATE INDEX IF NOT EXISTS idx_labels_board ON labels(board_id);

-- ============================================================
-- 8. tasks（任务）
-- ============================================================
CREATE TABLE IF NOT EXISTS tasks (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id       UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  column_id      UUID NOT NULL REFERENCES columns(id) ON DELETE RESTRICT,
  requirement_id UUID REFERENCES requirements(id) ON DELETE SET NULL,
  title          VARCHAR(500) NOT NULL,
  description    TEXT,
  assignee_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  priority       VARCHAR(10) NOT NULL DEFAULT 'medium'
                   CHECK (priority IN ('high', 'medium', 'low')),
  due_date       DATE,
  task_order     INT NOT NULL DEFAULT 0,
  archived       BOOLEAN NOT NULL DEFAULT FALSE,
  created_by     UUID NOT NULL REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_board     ON tasks(board_id);
CREATE INDEX IF NOT EXISTS idx_tasks_column    ON tasks(column_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee  ON tasks(assignee_id);
CREATE INDEX IF NOT EXISTS idx_tasks_archived  ON tasks(archived);
CREATE INDEX IF NOT EXISTS idx_tasks_priority  ON tasks(priority);
CREATE INDEX IF NOT EXISTS idx_tasks_column_order ON tasks(column_id, task_order);

-- ============================================================
-- 9. task_labels（任务-标签关联）
-- ============================================================
CREATE TABLE IF NOT EXISTS task_labels (
  task_id  UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  label_id UUID NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

-- ============================================================
-- 10. task_agents（任务- Agent 关联，含工作状态）
-- ============================================================
CREATE TABLE IF NOT EXISTS task_agents (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id          UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  agent_id         VARCHAR(50) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  work_status      VARCHAR(20) NOT NULL DEFAULT 'not_started'
                     CHECK (work_status IN (
                       'not_started', 'dispatching',
                       'in_progress', 'completed', 'exception'
                     )),
  current_session  VARCHAR(255),
  dispatched_at    TIMESTAMPTZ,
  started_at       TIMESTAMPTZ,
  completed_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(task_id, agent_id)
);

CREATE INDEX IF NOT EXISTS idx_task_agents_task  ON task_agents(task_id);
CREATE INDEX IF NOT EXISTS idx_task_agents_agent ON task_agents(agent_id);
CREATE INDEX IF NOT EXISTS idx_task_agents_status ON task_agents(work_status);

-- ============================================================
-- 11. agent_sessions（Agent session 记录）
-- ============================================================
CREATE TABLE IF NOT EXISTS agent_sessions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id     VARCHAR(50) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  session_id   VARCHAR(255) NOT NULL UNIQUE,
  key          VARCHAR(500),
  status       VARCHAR(20) NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'ended')),
  age_ms       BIGINT,
  total_tokens INTEGER DEFAULT 0,
  updated_at   TIMESTAMPTZ,
  ended_at     TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_agent   ON agent_sessions(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_sessions_status  ON agent_sessions(status);
CREATE INDEX IF NOT EXISTS idx_agent_sessions_updated ON agent_sessions(updated_at);

-- ============================================================
-- 12. comments（评论）
-- ============================================================
CREATE TABLE IF NOT EXISTS comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id),
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comments_task ON comments(task_id);
CREATE INDEX IF NOT EXISTS idx_comments_user ON comments(user_id);

-- ============================================================
-- 13. notifications（通知）
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id    UUID REFERENCES tasks(id) ON DELETE CASCADE,
  type       VARCHAR(30) NOT NULL
               CHECK (type IN (
                 'assigned', 'status_changed',
                 'commented', 'due_soon'
               )),
  content    VARCHAR(500) NOT NULL,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user  ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read  ON notifications(user_id, is_read);

-- ============================================================
-- 14. operation_logs（操作日志）
-- ============================================================
CREATE TABLE IF NOT EXISTS operation_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    UUID REFERENCES tasks(id) ON DELETE CASCADE,
  user_id    UUID REFERENCES users(id),
  action     VARCHAR(50) NOT NULL
               CHECK (action IN (
                 'create', 'update', 'delete',
                 'move', 'comment', 'dispatch', 'archive'
               )),
  before     JSONB,
  after      JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operation_logs_task    ON operation_logs(task_id);
CREATE INDEX IF NOT EXISTS idx_operation_logs_created  ON operation_logs(created_at);

-- ============================================================
-- 触发器：自动更新 updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 为所有含 updated_at 的表创建触发器
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_projects_updated_at ON projects;
CREATE TRIGGER trg_projects_updated_at BEFORE UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_requirements_updated_at ON requirements;
CREATE TRIGGER trg_requirements_updated_at BEFORE UPDATE ON requirements FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_columns_updated_at ON columns;
CREATE TRIGGER trg_columns_updated_at BEFORE UPDATE ON columns FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_tasks_updated_at ON tasks;
CREATE TRIGGER trg_tasks_updated_at BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_task_agents_updated_at ON task_agents;
CREATE TRIGGER trg_task_agents_updated_at BEFORE UPDATE ON task_agents FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_comments_updated_at ON comments;
CREATE TRIGGER trg_comments_updated_at BEFORE UPDATE ON comments FOR EACH ROW EXECUTE FUNCTION update_updated_at();
