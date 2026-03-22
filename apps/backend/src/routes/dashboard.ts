import { Router, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import pool from '../db/pool';
import GatewayService from '../services/GatewayService';

const router = Router();

const openclawDir: string = (process.env.OPENCLAW_DIR || (process.env.HOME ? require('path').join(process.env.HOME, '.openclaw') : '/Users/clawd/.openclaw')) as string;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface SessionEntry {
  sessionKey: string;
  sessionId: string;
  updatedAt: number;
  status: 'active' | 'idle' | 'archived';
  lastChannel: string;
  originLabel: string;
  sessionFile: string;
  systemSent?: boolean;
}

/** Read sessions.json for a given agent */
function readAgentSessions(agentId: string): Record<string, any> {
  const sessionsPath = path.join(openclawDir, 'agents', agentId, 'sessions', 'sessions.json');
  if (!fs.existsSync(sessionsPath)) return {};

  try {
    const raw = fs.readFileSync(sessionsPath, 'utf-8');
    const data = JSON.parse(raw);
    const result: Record<string, any> = {};

    for (const [key, val] of Object.entries<any>(data)) {
      // Determine status by file existence (active = jsonl exists without .reset./.deleted.)
      const sessionFile: string = val.sessionFile || '';
      let resolvedPath = sessionFile;
      if (sessionFile && sessionFile.startsWith('/Users/')) {
        // Translate host paths to container/openclaw dir paths
        resolvedPath = sessionFile.replace('/Users/clawd/.openclaw', openclawDir);
      }
      let status: 'active' | 'idle' | 'archived' = 'idle';
      if (resolvedPath) {
        const baseFile = resolvedPath.split('/').pop() || '';
        if (baseFile.includes('.reset.') || baseFile.includes('.deleted.')) {
          status = 'archived';
        } else if (fs.existsSync(resolvedPath)) {
          // Check if there's a reset/deleted version
          const sessionsDir = path.dirname(resolvedPath);
          const sid = baseFile.replace('.jsonl', '');
          const hasActive = fs.readdirSync(sessionsDir).some(
            f => f.startsWith(sid) && !f.includes('.reset.') && !f.includes('.deleted.')
          );
          status = hasActive ? 'active' : 'archived';
        } else {
          status = 'archived';
        }
      }

      result[key] = {
        sessionKey: key,
        sessionId: val.sessionId,
        updatedAt: val.updatedAt,
        status,
        lastChannel: val.lastChannel || 'unknown',
        originLabel: val.origin?.label || val.lastChannel || 'unknown',
        sessionFile: val.sessionFile || '',
        systemSent: val.systemSent || false,
      };
    }
    return result;
  } catch (err) {
    console.warn(`[Dashboard] Failed to read sessions for ${agentId}:`, err);
    return {};
  }
}

/** Read all agent IDs from openclaw directory */
function getAllAgentIds(): string[] {
  const agentsDir = path.join(openclawDir, 'agents');
  if (!fs.existsSync(agentsDir)) return [];
  return fs.readdirSync(agentsDir).filter(d => {
    const sessionsDir = path.join(agentsDir, d, 'sessions');
    return fs.statSync(sessionsDir).isDirectory();
  });
}

/** Infer 4-color agent status */
function inferAgentStatus(sessionInfo: any, gatewayOk: boolean): { status: string; emoji: string; label: string } {
  if (!gatewayOk) {
    return { status: 'offline', emoji: '⚪', label: '离线' };
  }

  if (!sessionInfo) {
    // Gateway reachable but no session — available
    return { status: 'available', emoji: '🟢', label: '可用' };
  }

  const isActive = sessionInfo.status === 'active';
  const updatedAt = sessionInfo.updatedAt || 0;
  const ageMin = (Date.now() - updatedAt) / 60000;

  if (isActive && ageMin < 30) {
    return { status: 'busy', emoji: '🔵', label: '忙碌' };
  }

  if (ageMin < 5) {
    return { status: 'available', emoji: '🟢', label: '可用' };
  }

  return { status: 'idle', emoji: '🟡', label: '空闲' };
}

// ---------------------------------------------------------------------------
// GET /api/dashboard/overview
// ---------------------------------------------------------------------------

router.get('/overview', async (_req: Request, res: Response) => {
  try {
    const health = GatewayService.getLastHealth();
    const gatewayOk = !!(health && health.ok);

    // Get all agent IDs
    const agentIds = getAllAgentIds();

    // Collect all sessions across all agents
    let totalSessions = 0;
    const channelCount = new Set<string>();
    const agentSummaries: any[] = [];
    const topChannels: Record<string, number> = {};
    const topAgents: Record<string, number> = {};

    for (const agentId of agentIds) {
      const sessions = readAgentSessions(agentId);
      const sessionList = Object.values(sessions) as SessionEntry[];
      const activeSessions = sessionList.filter(s => s.status === 'active');
      const allSessions = sessionList;

      totalSessions += allSessions.length;

      // Channel distribution
      for (const s of allSessions) {
        if (s.lastChannel) {
          channelCount.add(s.lastChannel);
          topChannels[s.lastChannel] = (topChannels[s.lastChannel] || 0) + 1;
        }
      }

      // Find latest active or most recent session for status
      const latestSession = [...activeSessions, ...allSessions.filter(s => s.status !== 'archived')]
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];

      const { status, emoji, label } = inferAgentStatus(latestSession, gatewayOk);

      // Get agent name from DB if available
      let agentName = agentId;
      let agentRole = '';
      let agentAvatar = '🤖';
      try {
        const dbResult = await pool.query('SELECT name, role, avatar FROM agents WHERE id = $1', [agentId]);
        if (dbResult.rows.length > 0) {
          agentName = dbResult.rows[0].name;
          agentRole = dbResult.rows[0].role || '';
          agentAvatar = dbResult.rows[0].avatar || '🤖';
        }
      } catch {}

      agentSummaries.push({
        id: agentId,
        name: agentName,
        role: agentRole,
        avatar: agentAvatar,
        status,
        emoji,
        label,
        sessionCount: allSessions.length,
        activeSessionCount: activeSessions.length,
        lastChannel: latestSession?.lastChannel || null,
        updatedAt: latestSession?.updatedAt || null,
        sessionKey: latestSession?.sessionKey || null,
      });

      topAgents[agentId] = allSessions.length;
    }

    // Sort top agents by session count
    const sortedTopAgents = Object.entries(topAgents)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => ({ id, sessionCount: count }));

    // Sort top channels
    const sortedTopChannels = Object.entries(topChannels)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    res.json({
      gateway: {
        ok: gatewayOk,
        uptime: health?.uptime || null,
        connectedClients: health?.connectedClients || null,
        channels: health?.channels || null,
      },
      agents: agentSummaries,
      stats: {
        totalSessions,
        totalAgents: agentIds.length,
        activeSessions: agentSummaries.reduce((sum, a) => sum + a.activeSessionCount, 0),
        activeChannels: channelCount.size,
        topChannels: sortedTopChannels,
        topAgents: sortedTopAgents,
      },
      lastUpdated: Date.now(),
    });
  } catch (err: any) {
    console.error('[GET /dashboard/overview]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

export default router;
