// 项目
export interface Project {
  id: string;
  name: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

// 需求
export interface Requirement {
  id: string;
  name: string;
  projectId: string;
  status: 'in_progress' | 'done';
  agents: string[];
}

// 任务
export interface Task {
  id: string;
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  assignee: string;
  agentId: string;
  agentWorkStatus: 'not_started' | 'dispatching' | 'in_progress' | 'completed' | 'exception';
  reqId: string;
  column?: string; // 前端看板列 id（todo/in_progress/done）
}

// Agent
export interface AgentSession {
  sessionId: string;
  key?: string;
  label?: string;
  ageMs: number;
  totalTokens: number;
  updatedAt: string;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  avatar: string;
  color: string;
  status: 'busy' | 'idle' | 'subagent' | 'offline';
  sessions: AgentSession[];
  currentTask?: string;
}

// Turn（Agent 执行过程）
export interface TurnTool {
  name: string;
  args: string;
  result: string;
}

export interface Turn {
  num: number;
  label: string;
  thinking: string;
  tools: TurnTool[];
  timestamp: string;
}

// SSE 事件类型
export interface SSEEvent {
  type: 'agent_status_changed' | 'timeline_entry' | 'dispatch_result' | 'task_updated';
  payload: unknown;
}

// API 响应通用类型
export interface ApiResponse<T> {
  code: number;
  data: T;
  message?: string;
}

// 看板列
export interface KanbanColumn {
  id: string;
  title: string;
  tasks: Task[];
}
