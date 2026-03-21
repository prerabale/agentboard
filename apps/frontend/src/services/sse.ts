import { useAgentStore } from '../stores/agentStore';
import { useTaskStore } from '../stores/taskStore';
import type { Agent, Turn, Task } from '../types';

const SSE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

let eventSource: EventSource | null = null;

export function createSSEConnection() {
  const es = new EventSource(`${SSE_URL}/api/events`);
  
  es.addEventListener('agent_status_changed', (e) => {
    const data = JSON.parse(e.data) as { agentId: string; status: Agent['status'] };
    useAgentStore.getState().updateAgentStatus(data.agentId, data.status);
    console.log('[SSE] agent_status_changed', data);
  });
  
  es.addEventListener('task_updated', (e) => {
    const data = JSON.parse(e.data) as Task;
    useTaskStore.getState().updateTask(data.id, data);
    console.log('[SSE] task_updated', data);
  });
  
  es.addEventListener('timeline_entry', (e) => {
    const data = JSON.parse(e.data) as { agentId: string; sessionId: string; turn: Turn };
    useAgentStore.getState().addTurn(data.turn);
    console.log('[SSE] timeline_entry', data);
  });
  
  es.addEventListener('dispatch_result', (e) => {
    const data = JSON.parse(e.data) as { taskId: string; status: Task['agentWorkStatus'] };
    useTaskStore.getState().updateTaskStatus(data.taskId, data.status);
    console.log('[SSE] dispatch_result', data);
  });

  es.onopen = () => {
    console.log('[SSE] Connected to', SSE_URL);
  };

  es.onerror = (err) => {
    console.error('[SSE] Error', err);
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

// Legacy exports for backward compatibility
export const connectSSE = createSSEConnection;
export const API_BASE = SSE_URL;
