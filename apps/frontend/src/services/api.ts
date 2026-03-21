import axios from 'axios';
import type { Project, Requirement, Task, Agent, Turn } from '../types';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
});

// Helper to extract data from response wrapper { data: ... }
const extract = <T>(r: { data: { data: T } }): T => r.data.data as T;

// Projects
export const projectApi = {
  list: () => client.get('/projects').then(r => extract<Project[]>(r)),
  get: (id: string) => client.get(`/projects/${id}`).then(r => extract<Project>(r)),
  create: (data: Partial<Project>) => client.post('/projects', data).then(r => extract<Project>(r)),
  update: (id: string, data: Partial<Project>) => client.put(`/projects/${id}`, data).then(r => extract<Project>(r)),
  delete: (id: string) => client.delete(`/projects/${id}`).then(r => extract<void>(r)),
};

// Requirements
export const requirementApi = {
  list: (projectId: string) => client.get(`/requirements?projectId=${projectId}`).then(r => extract<Requirement[]>(r)),
  get: (id: string) => client.get(`/requirements/${id}`).then(r => extract<Requirement>(r)),
  create: (data: Partial<Requirement>) => client.post('/requirements', data).then(r => extract<Requirement>(r)),
  update: (id: string, data: Partial<Requirement>) => client.put(`/requirements/${id}`, data).then(r => extract<Requirement>(r)),
  delete: (id: string) => client.delete(`/requirements/${id}`).then(r => extract<void>(r)),
};

// Tasks
export const taskApi = {
  list: (reqId: string) => client.get(`/tasks?reqId=${reqId}`).then(r => extract<Task[]>(r)),
  get: (id: string) => client.get(`/tasks/${id}`).then(r => extract<Task>(r)),
  create: (data: Partial<Task>) => client.post('/tasks', data).then(r => extract<Task>(r)),
  update: (id: string, data: Partial<Task>) => client.put(`/tasks/${id}`, data).then(r => extract<Task>(r)),
  delete: (id: string) => client.delete(`/tasks/${id}`).then(r => extract<void>(r)),
  move: (id: string, columnId: string, order: number) =>
    client.patch(`/tasks/${id}/move`, { columnId, taskOrder: order }).then(r => extract<void>(r)),
  dispatch: (id: string, agentId: string) => client.post(`/tasks/${id}/dispatch`, { agentId }).then(r => extract<void>(r)),
};

// Agents
export const agentApi = {
  status: () => client.get('/agents/status').then(r => extract<Agent[]>(r)),
  globalMonitor: () => client.get('/agents/global-monitor').then(r => extract<Agent[]>(r)),
  sessions: (agentId: string) => client.get(`/agents/${agentId}/sessions`).then(r => extract<unknown>(r)),
  timeline: (agentId: string, sessionId: string) =>
    client.get(`/agents/${agentId}/sessions/${sessionId}/timeline`).then(r => extract<Turn[]>(r)),
};

// Legacy exports for backward compatibility
export const API_BASE = import.meta.env.VITE_API_URL || '/api';
