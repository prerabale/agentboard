import { execSync } from 'child_process';
import pool from '../db/pool';
import { SSEEmitter } from './sseEmitter';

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
  console.log(`⏰ Agent poller started (interval: ${POLL_INTERVAL_MS / 1000}s)`);

  // Run immediately once
  pollAgentSessions().catch(err => console.error('[AgentPoller] poll error:', err));

  setInterval(() => {
    pollAgentSessions().catch(err => console.error('[AgentPoller] poll error:', err));
  }, POLL_INTERVAL_MS);
}

async function pollAgentSessions(): Promise<void> {
  try {
    const openclawDir = process.env.OPENCLAW_DIR || process.env.HOME;
    let sessionsData: any = {};

    try {
      const raw = execSync('openclaw sessions --all-agents --json', {
        encoding: 'utf-8',
        cwd: openclawDir,
        timeout: 10000,
      });
      sessionsData = JSON.parse(raw || '{}');
    } catch (e: any) {
      // If command fails, try alternative
      console.warn('[AgentPoller] openclaw sessions --all-agents --json failed, trying alternative...');
      try {
        const rawAlt = execSync('openclaw sessions --json', {
          encoding: 'utf-8',
          cwd: openclawDir,
          timeout: 10000,
        });
        sessionsData = JSON.parse(rawAlt || '{}');
      } catch {
        // No active sessions or command not available
      }
    }

    const byAgent = sessionsData?.sessions?.byAgent || sessionsData?.sessions || {};
    const entries = Array.isArray(byAgent) ? byAgent : Object.entries(byAgent);

    for (const [agentId, info] of entries as [string, any][]) {
      const sessions = info?.recent || info?.sessions || [];
      const latest = sessions[0];

      if (!latest) continue;

      const ageMs = latest.ageMs || latest.age_ms || 0;
      const totalTokens = latest.totalTokens || latest.total_tokens || 0;
      const updatedAt = latest.updatedAt || latest.updated_at ? new Date(latest.updatedAt || latest.updated_at) : new Date();
      const sessionId = latest.sessionId || latest.id || '';
      const status = latest.status === 'ended' ? 'ended' : 'active';

      // Upsert into agent_sessions
      try {
        await pool.query(
          `INSERT INTO agent_sessions (agent_id, session_id, status, age_ms, total_tokens, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (session_id) DO UPDATE SET
             status = $3, age_ms = $4, total_tokens = $5, updated_at = $6`,
          [agentId, sessionId, status, ageMs, totalTokens, updatedAt]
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
          sessionCount: sessions.length,
          sessionId,
        });
      }
    }
  } catch (err) {
    console.error('[AgentPoller] Error:', err);
  }
}

function inferAgentStatus(ageMs: number, totalTokens: number, updatedAt: Date, session: any): string {
  const ageMin = ageMs / 60000;
  const now = Date.now();
  const ageMsFromNow = now - updatedAt.getTime();

  if (session?.kind === 'subagent' && ageMin < 5) return 'online-subagent';
  if (ageMin < 5 && totalTokens > 0) return 'online-busy';
  if (ageMin < 30 && totalTokens > 0) return 'online-idle';
  if (ageMsFromNow < 5 * 60 * 1000) return 'online-idle';
  return 'offline';
}
