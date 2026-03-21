import { create } from 'zustand';
import { agentApi } from '../services/api';
import type { Agent, Turn } from '../types';

interface AgentState {
  agents: Agent[];
  currentSessionTurns: Turn[];
  currentSessionAgentId: string | null;
  loading: boolean;
  updateAgentStatus: (agentId: string, status: Agent['status']) => void;
  setCurrentSession: (agentId: string | null) => void;
  addTurn: (turn: Turn) => void;
  fetchAgentStatus: () => Promise<void>;
  fetchSessions: (agentId: string) => Promise<void>;
  fetchTimeline: (agentId: string, _sessionId: string) => Promise<void>;
}

export const useAgentStore = create<AgentState>((set) => ({
  agents: [],
  currentSessionTurns: [],
  currentSessionAgentId: null,
  loading: false,
  
  updateAgentStatus: (agentId, status) =>
    set((state) => ({
      agents: state.agents.map((a) =>
        a.id === agentId ? { ...a, status } : a
      ),
    })),
  
  setCurrentSession: (agentId) => {
    set({ 
      currentSessionAgentId: agentId, 
      currentSessionTurns: [] 
    });
    if (agentId) {
      // 可以在这里添加加载 timeline 的逻辑
    }
  },
  
  addTurn: (turn) => {
    set((state) => ({
      currentSessionTurns: [...state.currentSessionTurns, turn],
    }));
  },
  
  fetchAgentStatus: async () => {
    set({ loading: true });
    try {
      const agents = await agentApi.status();
      set({ agents, loading: false });
    } catch (error) {
      console.error('Failed to fetch agent status:', error);
      set({ loading: false });
    }
  },
  
  fetchSessions: async (agentId) => {
    try {
      const sessions = await agentApi.sessions(agentId);
      console.log('Fetched sessions:', sessions);
    } catch (error) {
      console.error('Failed to fetch sessions:', error);
    }
  },
  
  fetchTimeline: async (agentId, sessionId) => {
    set({ loading: true });
    try {
      const timeline = await agentApi.timeline(agentId, sessionId);
      set({ currentSessionTurns: timeline, loading: false });
    } catch (error) {
      console.error('Failed to fetch timeline:', error);
      set({ loading: false });
    }
  },
}));
