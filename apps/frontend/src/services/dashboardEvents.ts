/**
 * Dashboard SSE event bridge
 * Separated from sse.ts to avoid circular dependency.
 * sse.ts imports from here; Dashboard.tsx imports from here.
 */

type AgentStatus = 'available' | 'idle' | 'busy' | 'offline';

interface SessionInfo {
  sessionKey: string;
  sessionId: string;
  updatedAt: number;
  status: 'active' | 'idle' | 'archived';
  lastChannel: string;
  originLabel: string;
  sessionFile: string;
}

let _onAgentUpdate: ((data: { agentId: string; status: AgentStatus; emoji: string; label: string }) => void) | null = null;
let _onSessionNew: ((agentId: string, session: SessionInfo) => void) | null = null;
let _onSessionEnded: ((agentId: string, sessionId: string) => void) | null = null;

export function registerDashboardCallbacks(
  onAgentUpdate: (data: { agentId: string; status: AgentStatus; emoji: string; label: string }) => void,
  onSessionNew: (agentId: string, session: SessionInfo) => void,
  onSessionEnded: (agentId: string, sessionId: string) => void
) {
  _onAgentUpdate = onAgentUpdate;
  _onSessionNew = onSessionNew;
  _onSessionEnded = onSessionEnded;
}

export function triggerAgentUpdate(data: { agentId: string; status: AgentStatus; emoji: string; label: string }) {
  _onAgentUpdate?.(data);
}

export function triggerSessionNew(data: { agentId: string; sessionKey: string; sessionId: string }) {
  _onSessionNew?.(data.agentId, {
    sessionKey: data.sessionKey,
    sessionId: data.sessionId,
    updatedAt: Date.now(),
    status: 'active',
    lastChannel: 'unknown',
    originLabel: 'unknown',
    sessionFile: '',
  });
}

export function triggerSessionEnded(data: { agentId: string; sessionId: string }) {
  _onSessionEnded?.(data.agentId, data.sessionId);
}
