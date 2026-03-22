# ============================================================
# Stage 1: Build Stage
# 作用：拉取依赖、编译 TypeScript
# ============================================================
FROM node:22-alpine AS builder

# 设置工作目录
WORKDIR /app

# ----------------------------------------
# 依赖安装（利用 Docker 缓存层）
# 仅复制 package 文件，安装完依赖后再复制源码
# 这样改源码不需重新 npm install
# ----------------------------------------
COPY package*.json ./
RUN npm install --legacy-peer-deps

# 复制所有源码
COPY . .

# 编译 TypeScript → JavaScript（输出到 dist/）
RUN npm run build

# ============================================================
# Stage 2: Production Stage
# 作用：运行编译后的 dist/，不包含 node_modules（用 --production）
# ============================================================
FROM node:22-alpine

WORKDIR /app

# ----------------------------------------
# 只复制编译产物和运行时必要文件
# ----------------------------------------
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/db/schema.sql ./dist/db/schema.sql

# ----------------------------------------
# 生产依赖（只装运行时需要的包，不含 devDependencies）
# ----------------------------------------
COPY package*.json ./
RUN npm install --production --legacy-peer-deps

# ----------------------------------------
# 端口声明（可被 docker-compose PORT 覆盖）
# ----------------------------------------
EXPOSE 3001

# ----------------------------------------
# 启动命令
# 注意：必须确保 dist/index.js 是编译入口
# ----------------------------------------
CMD ["node", "dist/index.js"]
