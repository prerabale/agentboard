import { useAgentStore } from '../stores/agentStore';
import { useTaskStore } from '../stores/taskStore';
import { triggerAgentUpdate, triggerSessionNew, triggerSessionEnded } from './dashboardEvents';
import type { Agent, Turn, Task } from '../types';

/**
 * SSE 连接管理器
 * - 同域部署时使用相对路径 /api/events
 * - 跨域时使用 VITE_API_URL 配置的完整地址
 */
function getSSEUrl(): string {
  const apiUrl = import.meta.env.VITE_API_URL as string | undefined;

  if (!apiUrl) {
    // 同域：相对路径，浏览器自动用当前页面的 origin
    return '/api/events';
  }

  // 跨域：拼接 /events 路径
  const base = apiUrl.replace(/\/$/, '');
  return `${base}/events`;
}

let eventSource: EventSource | null = null;

export function createSSEConnection(): EventSource {
  // 关闭已有连接
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }

  const sseUrl = getSSEUrl();
  console.log('[SSE] Connecting to:', sseUrl);
  const es = new EventSource(sseUrl);

  es.addEventListener('agent_status_changed', (e) => {
    try {
      const data = JSON.parse(e.data) as {
        agentId: string;
        status: Agent['status'];
      };
      useAgentStore.getState().updateAgentStatus(data.agentId, data.status);
      console.log('[SSE] agent_status_changed', data);
    } catch {
      console.warn('[SSE] Failed to parse agent_status_changed:', e.data);
    }
  });

  es.addEventListener('task_updated', (e) => {
    try {
      const data = JSON.parse(e.data) as Task;
      useTaskStore.getState().updateTask(data.id, data);
      console.log('[SSE] task_updated', data);
    } catch {
      console.warn('[SSE] Failed to parse task_updated:', e.data);
    }
  });

  es.addEventListener('timeline_entry', (e) => {
    try {
      const data = JSON.parse(e.data) as {
        agentId: string;
        sessionId: string;
        turn: Turn;
      };
      useAgentStore.getState().addTurn(data.turn);
      console.log('[SSE] timeline_entry', data);
    } catch {
      console.warn('[SSE] Failed to parse timeline_entry:', e.data);
    }
  });

  es.addEventListener('dispatch_result', (e) => {
    try {
      const data = JSON.parse(e.data) as {
        taskId: string;
        status: Task['agentWorkStatus'];
      };
      useTaskStore.getState().updateTaskStatus(data.taskId, data.status);
      console.log('[SSE] dispatch_result', data);
    } catch {
      console.warn('[SSE] Failed to parse dispatch_result:', e.data);
    }
  });

  // 心脏跳动（连接保活）
  es.addEventListener('heartbeat', () => {
    console.debug('[SSE] heartbeat');
  });

  // Dashboard SSE events
  es.addEventListener('agent:status', (e) => {
    try {
      const data = JSON.parse(e.data) as {
        agentId: string;
        status: 'available' | 'idle' | 'busy' | 'offline';
        emoji: string;
        label: string;
      };
      triggerAgentUpdate(data);
      console.log('[SSE] agent:status', data);
    } catch {
      console.warn('[SSE] Failed to parse agent:status:', e.data);
    }
  });

  es.addEventListener('session:new', (e) => {
    try {
      const data = JSON.parse(e.data) as {
        agentId: string;
        sessionKey: string;
        sessionId: string;
      };
      triggerSessionNew(data);
      console.log('[SSE] session:new', data);
    } catch {
      console.warn('[SSE] Failed to parse session:new:', e.data);
    }
  });

  es.addEventListener('session:ended', (e) => {
    try {
      const data = JSON.parse(e.data) as {
        agentId: string;
        sessionId: string;
      };
      triggerSessionEnded(data);
      console.log('[SSE] session:ended', data);
    } catch {
      console.warn('[SSE] Failed to parse session:ended:', e.data);
    }
  });

  es.onopen = () => {
    console.log('[SSE] Connected to', sseUrl);
  };

  es.onerror = (err) => {
    console.error('[SSE] Error, will reconnect automatically:', err);
  };

  eventSource = es;
  return es;
}

export function disconnectSSE() {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
    console.log('[SSE] Disconnected');
  }
}

// Legacy exports
export const connectSSE = createSSEConnection;
export const API_BASE = import.meta.env.VITE_API_URL || '';
