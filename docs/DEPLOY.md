# 部署文档

本文档涵盖 Docker Compose 部署和手动生产部署两种方式。

---

## Docker Compose 部署（推荐）

### 前置条件

- Docker ≥ 24
- Docker Compose ≥ 2.20
- 域名/子域名（可选，用于生产域名访问）
- OpenClaw 已安装并配置（用于任务派发）

### 步骤 1：准备生产环境

```bash
# 在服务器上克隆项目
git clone <repo-url> /opt/task-viz
cd /opt/task-viz
```

### 步骤 2：构建并启动

```bash
# 构建镜像（首次或代码更新后）
docker compose build

# 启动所有服务
docker compose up -d

# 查看状态
docker compose ps
```

### 步骤 3：验证

```bash
# 后端健康检查
curl http://localhost/health

# 查看日志
docker compose logs -f backend
```

### 步骤 4：数据持久化

数据通过 Docker volume 自动持久化：

```
volumes:
  pgdata:  # PostgreSQL 数据
```

如需备份数据库：

```bash
# 导出
docker exec agentboard-db pg_dump -U taskviz taskviz > backup_$(date +%Y%m%d).sql

# 导入
cat backup_xxx.sql | docker exec -i agentboard-db psql -U taskviz taskviz
```

---

## 生产级 Nginx 配置

如果使用自定义域名，编辑 `nginx/nginx.conf`（或挂载到宿主机的配置路径）：

```nginx
upstream backend {
    server 127.0.0.1:3001;
}

upstream frontend {
    server 127.0.0.1:5173;  # 或静态构建产物由 nginx 直接托管
}

server {
    listen 80;
    server_name taskviz.yourdomain.com;

    # 前端静态资源（如果使用前端构建产物）
    location / {
        root /var/www/taskviz/dist;
        try_files $uri $uri/ /index.html;
    }

    # API 反向代理
    location /api/ {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;

        # SSE 支持
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
    }

    # SSE 事件流
    location /api/events {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
    }
}
```

### HTTPS（使用 Let's Encrypt）

```bash
# 安装 certbot
apt install certbot python3-certbot-nginx

# 获取证书
certbot --nginx -d taskviz.yourdomain.com

# 自动续期测试
certbot renew --dry-run
```

---

## 手动部署（不使用 Docker）

适用于已有 Node.js + PostgreSQL 环境的服务器。

### 1. 安装依赖

```bash
# Node.js 环境（使用 nvm 或直接安装）
node -v  # 确认 ≥ 18

# PostgreSQL
psql --version  # 确认 ≥ 14

# PM2（进程管理器）
npm install -g pm2
```

### 2. 配置 PostgreSQL

```bash
# 创建数据库和用户
psql -U postgres

# 在 psql 里执行：
CREATE USER taskviz WITH PASSWORD 'taskviz';
CREATE DATABASE taskviz OWNER taskviz;
\q

# 初始化 Schema
psql -U postgres taskviz -f /opt/task-viz/apps/backend/src/db/schema.sql
```

### 3. 部署后端

```bash
cd /opt/task-viz/apps/backend

# 安装依赖
npm install --production

# 构建
npm run build

# 使用 PM2 启动
pm2 start dist/index.js --name agentboard-backend

# 开机自启
pm2 save
pm2 startup
```

后端环境变量（通过 `.env` 或 systemd 环境变量注入）：

```env
DATABASE_URL=postgres://taskviz:taskviz@localhost:5432/taskviz
PORT=3001
NODE_ENV=production
OPENCLAW_DIR=/root/.openclaw
```

### 4. 部署前端构建产物

```bash
cd /opt/task-viz/apps/frontend
pnpm install
pnpm build

# 将构建产物复制到 Nginx 目录
cp -r dist/* /var/www/taskviz/
```

### 5. 配置 Nginx（静态托管）

```nginx
server {
    listen 80;
    server_name taskviz.yourdomain.com;
    root /var/www/taskviz;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location /api/events {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
    }
}
```

```bash
# 重载 Nginx
nginx -t && nginx -s reload
```

---

## OpenClaw 集成配置

AgentBoard 的任务派发功能依赖 OpenClaw CLI。

### 1. 安装 OpenClaw

参考 OpenClaw 官方文档安装。

### 2. 配置 Agent

将 OpenClaw 的 Agent 注册到 AgentBoard：

```bash
curl -X POST http://localhost:3001/api/agents \
  -H "Content-Type: application/json" \
  -d '{
    "id": "frontend",
    "name": "前端代理",
    "role": "前端开发",
    "avatar": "👨‍💻",
    "color": "#3b82f6",
    "description": "负责前端 React 组件开发"
  }'
```

### 3. 目录权限

backend 服务进程需要读取 `~/.openclaw` 目录：

```bash
ls -la ~/.openclaw
# drwx------ ... .openclaw

# 如果 backend 以不同用户运行，需授予读权限
chmod -R o+r ~/.openclaw
```

Docker 部署时，`~/.openclaw` 以只读方式挂载到 backend 容器。

---

## 更新部署

### Docker 部署

```bash
cd /opt/task-viz
git pull
docker compose build
docker compose up -d
```

### 手动部署

```bash
# 后端
cd /opt/task-viz/apps/backend
git pull
npm install --production
npm run build
pm2 restart agentboard-backend

# 前端
cd /opt/task-viz/apps/frontend
git pull
pnpm install
pnpm build
cp -r dist/* /var/www/taskviz/
```

---

## 监控与日志

### Docker 部署

```bash
# 查看所有服务日志
docker compose logs -f

# 查看特定服务
docker compose logs -f backend
docker compose logs -f nginx

# 查看资源使用
docker stats
```

### 手动部署

```bash
# 查看 PM2 日志
pm2 logs agentboard-backend

# 查看 PM2 状态
pm2 status
```

---

## 回滚

### Docker 部署

```bash
# 停止并删除当前容器
docker compose down

# 用 git 回退到上一个版本
git checkout <previous-tag>

# 重新构建并启动
docker compose build
docker compose up -d
```

### 数据库回滚

```bash
# 导入备份
cat backup_xxx.sql | docker exec -i agentboard-db psql -U taskviz taskviz
# 或（非 Docker）
psql -U taskviz taskviz -f backup_xxx.sql
```

---

## 环境变量参考

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| `DATABASE_URL` | `postgres://taskviz:taskviz@db:5432/taskviz` | 数据库连接字符串 |
| `PORT` | `3001` | 后端 HTTP 端口 |
| `NODE_ENV` | `production` | 运行环境 |
| `OPENCLAW_DIR` | `~/.openclaw` | OpenClaw 配置目录（容器内） |
