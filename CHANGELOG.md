# Changelog

所有重要版本更新都会记录在此文件中。格式遵循 [Keep a Changelog](https://keepachangelog.com/) 规范。

---

## [1.0.0] - 2026-03-22

### Added

- **README.md 及完整文档体系**：包含 INSTALL.md、ARCHITECTURE.md、DEPLOY.md
- **看板视图**：支持多列拖拽排序，任务可按优先级、负责人、标签筛选
- **Agent 可视化管理**：
  - Agent 注册与信息管理（名称、角色、Avatar Emoji、颜色）
  - Agent 状态实时推断（online-busy / online-idle / online-subagent / offline）
  - 全局 Agent 监控面板（Global Monitor）
- **任务派发（Dispatcher）**：
  - 将任务一键派发给指定 Agent
  - 通过 `openclaw sessions spawn` 触发 Agent 启动
  - 自动跟踪 Session 生命周期（dispatching → in_progress → completed / exception）
- **SSE 实时推送**：
  - 任务创建/移动/归档实时推送到前端
  - Agent 状态变更实时通知
  - 派发结果事件推送
- **Agent 会话时间线（Timeline）**：
  - 解析 OpenClaw Session JSONL 文件
  - 展示每轮思考（thinking）、工具调用（tool_use）、最终回复（final response）
- **需求（Requirements）管理**：支持需求 → 任务二级拆解
- **操作日志（Operation Logs）**：记录任务所有变更（create / update / move / dispatch / archive）
- **PostgreSQL 数据库**：14 张表，完整的关系模型，含触发器自动更新 `updated_at`

### Architecture

- **前后端分离**：React (Vite) + Express (Node.js)
- **Nginx 反向代理**：端口 80 统一入口，静态资源与 API 分离
- **Docker Compose 全量编排**：frontend / backend / nginx / postgres 四个容器
- **Session 文件监听器（Watcher）**：fs.watch 监控 OpenClaw agents 目录变更，实时入库

### Documentation

- README.md：项目介绍、架构图、快速启动、技术栈
- CHANGELOG.md：本文件
- CONTRIBUTING.md：开发规范、PR 流程
- docs/INSTALL.md：详细安装步骤
- docs/ARCHITECTURE.md：模块设计、数据流、API 列表
- docs/DEPLOY.md：Docker 部署与手动部署指南
