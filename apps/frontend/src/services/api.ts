import axios from 'axios';
import type { Project, Requirement, Task, Agent, Turn } from '../types';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001',
  timeout: 10000,
});

// Helper to extract data from response wrapper { data: ... }
const extract = <T>(r: { data: { data: T } }): T => r.data.data as T;

// Projects
export const projectApi = {
  list: () => client.get('/api/projects').then(r => extract<Project[]>(r)),
  get: (id: string) => client.get(`/api/projects/${id}`).then(r => extract<Project>(r)),
  create: (data: Partial<Project>) => client.post('/api/projects', data).then(r => extract<Project>(r)),
  update: (id: string, data: Partial<Project>) => client.put(`/api/projects/${id}`, data).then(r => extract<Project>(r)),
  delete: (id: string) => client.delete(`/api/projects/${id}`).then(r => extract<void>(r)),
};

// Requirements
export const requirementApi = {
  list: (projectId: string) => client.get(`/api/requirements?projectId=${projectId}`).then(r => extract<Requirement[]>(r)),
  get: (id: string) => client.get(`/api/requirements/${id}`).then(r => extract<Requirement>(r)),
  create: (data: Partial<Requirement>) => client.post('/api/requirements', data).then(r => extract<Requirement>(r)),
  update: (id: string, data: Partial<Requirement>) => client.put(`/api/requirements/${id}`, data).then(r => extract<Requirement>(r)),
  delete: (id: string) => client.delete(`/api/requirements/${id}`).then(r => extract<void>(r)),
};

// Tasks
export const taskApi = {
  list: (reqId: string) => client.get(`/api/tasks?reqId=${reqId}`).then(r => extract<Task[]>(r)),
  get: (id: string) => client.get(`/api/tasks/${id}`).then(r => extract<Task>(r)),
  create: (data: Partial<Task>) => client.post('/api/tasks', data).then(r => extract<Task>(r)),
  update: (id: string, data: Partial<Task>) => client.put(`/api/tasks/${id}`, data).then(r => extract<Task>(r)),
  delete: (id: string) => client.delete(`/api/tasks/${id}`).then(r => extract<void>(r)),
  move: (id: string, columnId: string, order: number) =>
    client.patch(`/api/tasks/${id}/move`, { columnId, taskOrder: order }).then(r => extract<void>(r)),
  dispatch: (id: string, agentId: string) => client.post(`/api/tasks/${id}/dispatch`, { agentId }).then(r => extract<void>(r)),
};

// Agents
export const agentApi = {
  status: () => client.get('/api/agents/status').then(r => extract<Agent[]>(r)),
  globalMonitor: () => client.get('/api/agents/global-monitor').then(r => extract<Agent[]>(r)),
  sessions: (agentId: string) => client.get(`/api/agents/${agentId}/sessions`).then(r => extract<unknown>(r)),
  timeline: (agentId: string, sessionId: string) =>
    client.get(`/api/agents/${agentId}/sessions/${sessionId}/timeline`).then(r => extract<Turn[]>(r)),
};

// Legacy exports for backward compatibility
export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';
