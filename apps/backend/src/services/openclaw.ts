/**
 * openclaw.ts — AgentPoller (Gateway WebSocket version)
 *
 * Polls Gateway for agent sessions and emits SSE events.
 * Replaces execSync-based openclaw sessions --all-agents --json
 */

import pool from '../db/pool';
import { SSEEmitter } from './sseEmitter';
import { GatewayService } from './GatewayService';

const POLL_INTERVAL_MS = 30000; // 30 seconds

interface SessionInfo {
  sessionId: string;
  agentId: string;
  ageMs: number;
  totalTokens: number;
  updatedAt: Date;
  status: string;
}

const previousStatuses = new Map<string, string>();

export function startAgentPoller(): void {
  console.log(`[AgentPoller] Started (interval: ${POLL_INTERVAL_MS / 1000}s, Gateway mode)`);

  // Connect to Gateway first
  GatewayService.connect()
    .then(() => {
      console.log('[AgentPoller] Gateway connected');
      // Run immediately once
      pollAgentSessions().catch((err) => console.error('[AgentPoller] poll error:', err));

      setInterval(() => {
        pollAgentSessions().catch((err) => console.error('[AgentPoller] poll error:', err));
      }, POLL_INTERVAL_MS);
    })
    .catch((err) => {
      console.error('[AgentPoller] Failed to connect to Gateway:', err.message);
      console.warn('[AgentPoller] Will retry connection automatically');
      // Still start the interval to retry connection
      setInterval(() => {
        if (GatewayService.isConnected()) {
          pollAgentSessions().catch((err) => console.error('[AgentPoller] poll error:', err));
        } else {
          GatewayService.connect().catch(() => {
            // connection failed, will retry next interval
          });
        }
      }, POLL_INTERVAL_MS);
    });
}

async function pollAgentSessions(): Promise<void> {
  if (!GatewayService.isConnected()) {
    return;
  }

  try {
    // Use Gateway WebSocket API instead of execSync
    const sessions = await GatewayService.listSessions();

    if (!sessions || sessions.length === 0) {
      // No active sessions — all agents might be offline
      return;
    }

    // Group by agent
    const byAgent = new Map<string, any[]>();
    for (const session of sessions) {
      const agId = session.agentId;
      if (!byAgent.has(agId)) byAgent.set(agId, []);
      byAgent.get(agId)!.push(session);
    }

    for (const [agentId, agentSessions] of byAgent.entries()) {
      const latest = agentSessions[0];

      const ageMs = latest?.ageMs || 0;
      const totalTokens = latest?.totalTokens || 0;
      const updatedAt = latest?.updatedAt ? new Date(latest.updatedAt) : new Date();
      const sessionId = latest?.sessionId || '';

      // Upsert into agent_sessions
      try {
        await pool.query(
          `INSERT INTO agent_sessions (agent_id, session_id, status, age_ms, total_tokens, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (session_id) DO UPDATE SET
             status = $3, age_ms = $4, total_tokens = $5, updated_at = $6`,
          [agentId, sessionId, latest.status, ageMs, totalTokens, updatedAt]
        );
      } catch (e: any) {
        console.warn(`[AgentPoller] Failed to upsert session for ${agentId}:`, e.message);
      }

      // Infer status
      const inferredStatus = inferAgentStatus(ageMs, totalTokens, updatedAt, latest);
      const prevStatus = previousStatuses.get(agentId);

      if (prevStatus !== inferredStatus) {
        previousStatuses.set(agentId, inferredStatus);
        SSEEmitter.emit('agent_status', {
          agentId,
          status: inferredStatus,
          sessionCount: agentSessions.length,
          sessionId,
        });
        // Emit new format: agent:status
        SSEEmitter.emit('agent:status', {
          agentId,
          status: inferredStatus,
          emoji: inferEmoji(inferredStatus),
          sessionCount: agentSessions.length,
          sessionId,
        });
      }
    }
  } catch (err) {
    console.error('[AgentPoller] Error:', err);
  }
}

function inferAgentStatus(
  ageMs: number,
  totalTokens: number,
  updatedAt: Date,
  session: any
): string {
  const ageMin = ageMs / 60000;
  const now = Date.now();
  const ageMsFromNow = now - updatedAt.getTime();

  if (session?.kind === 'subagent' && ageMin < 5) return 'subagent';
  if (ageMin < 5 && totalTokens > 0) return 'busy';
  if (ageMin < 30 && totalTokens > 0) return 'idle';
  if (ageMsFromNow < 5 * 60 * 1000) return 'idle';
  return 'offline';
}

function inferEmoji(status: string): string {
  switch (status) {
    case 'available': return '🟢';
    case 'idle': return '🟡';
    case 'busy': return '🔵';
    case 'subagent': return '🔵';
    default: return '⚪';
  }
}
