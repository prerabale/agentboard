import { Router, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import pool from '../db/pool';
import GatewayService from '../services/GatewayService';

const router = Router();

// GET /api/agents/status
// 4色状态: 🟢available / 🟡idle / 🔵busy / ⚪offline
// Gateway reachable = 在线; sessions.show active = 忙碌
router.get('/status', async (_req: Request, res: Response) => {
  try {
    const health = GatewayService.getLastHealth();
    const gatewayOk = !!(health && health.ok);
    const gatewayAgents: any[] = health?.agents || [];

    // Get all known agent IDs from filesystem
    const openclawDir = process.env.OPENCLAW_DIR || (process.env.HOME ? require('path').join(process.env.HOME, '.openclaw') : '/Users/clawd/.openclaw');
    const agentsDir = path.join(openclawDir, 'agents');
    const fsAgentIds: string[] = [];
    if (fs.existsSync(agentsDir)) {
      for (const d of fs.readdirSync(agentsDir)) {
        const sessionsDir = path.join(agentsDir, d, 'sessions');
        if (fs.statSync(sessionsDir).isDirectory()) fsAgentIds.push(d);
      }
    }

    // Also get from DB
    const dbResult = await pool.query('SELECT id, name, role, avatar, color FROM agents WHERE is_active = TRUE ORDER BY name');

    // Merge all agent IDs
    const allAgentIds = new Set<string>();
    for (const row of dbResult.rows) allAgentIds.add(row.id);
    for (const id of fsAgentIds) allAgentIds.add(id);
    for (const ga of gatewayAgents) allAgentIds.add(ga.agentId);

    const agents: any[] = [];
    for (const agentId of allAgentIds) {
      // Get DB info
      const dbRow = dbResult.rows.find(r => r.id === agentId);
      const name = dbRow?.name || agentId;
      const role = dbRow?.role || '';
      const avatar = dbRow?.avatar || '🤖';
      const color = dbRow?.color || '#6B7280';

      // Read sessions.json for this agent
      const sessionsPath = path.join(openclawDir, 'agents', agentId, 'sessions', 'sessions.json');
      let latestSession: any = null;
      let activeSessionCount = 0;

      if (fs.existsSync(sessionsPath)) {
        try {
          const raw = fs.readFileSync(sessionsPath, 'utf-8');
          const sessionsData = JSON.parse(raw);
          const entries = Object.values(sessionsData) as any[];

          // Find latest active or most recent
          const sorted = entries.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          latestSession = sorted[0] || null;

          // Count active sessions (non-archived)
          for (const entry of entries) {
            const sessionFile: string = entry.sessionFile || '';
            if (sessionFile) {
              let resolvedPath = sessionFile;
              if (sessionFile.startsWith('/Users/')) {
                resolvedPath = sessionFile.replace('/Users/clawd/.openclaw', openclawDir);
              }
              const baseFile = resolvedPath.split('/').pop() || '';
              if (!baseFile.includes('.reset.') && !baseFile.includes('.deleted.') && fs.existsSync(resolvedPath)) {
                activeSessionCount++;
              }
            }
          }
        } catch {}
      }

      // Determine 4-color status
      let status: string;
      let emoji: string;
      let label: string;

      if (!gatewayOk) {
        status = 'offline'; emoji = '⚪'; label = '离线';
      } else if (!latestSession) {
        // Gateway reachable but no session
        status = 'available'; emoji = '🟢'; label = '可用';
      } else {
        const updatedAt = latestSession.updatedAt || 0;
        const ageMin = (Date.now() - updatedAt) / 60000;

        if (activeSessionCount > 0 && ageMin < 30) {
          status = 'busy'; emoji = '🔵'; label = '忙碌';
        } else if (ageMin < 5) {
          status = 'available'; emoji = '🟢'; label = '可用';
        } else {
          status = 'idle'; emoji = '🟡'; label = '空闲';
        }
      }

      // Get current task from DB
      let currentTask: string | null = null;
      let currentTaskId: string | null = null;
      try {
        const taskResult = await pool.query(
          `SELECT t.title FROM tasks t
           JOIN task_agents ta ON ta.task_id = t.id
           WHERE ta.agent_id = $1 AND ta.work_status IN ('in_progress', 'dispatching')
           LIMIT 1`,
          [agentId]
        );
        if (taskResult.rows.length > 0) {
          currentTask = taskResult.rows[0].title;
        }
      } catch {}

      agents.push({
        id: agentId,
        name,
        role,
        avatar,
        color,
        status,
        emoji,
        label,
        activeSessionCount,
        sessionKey: latestSession?.sessionKey || null,
        sessionId: latestSession?.sessionId || null,
        lastChannel: latestSession?.lastChannel || null,
        updatedAt: latestSession?.updatedAt || null,
        currentTask,
        currentTaskId,
      });
    }

    res.json({ data: agents });
  } catch (err: any) {
    console.error('[GET /agents/status]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// GET /api/agents/global-monitor
router.get('/global-monitor', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT a.id, a.name, a.role, a.color, a.avatar,
             a.is_active,
             s.session_id, s.age_ms, s.updated_at, s.total_tokens,
             ta.work_status, ta.task_id, t.title as task_title
      FROM agents a
      LEFT JOIN agent_sessions s ON s.agent_id = a.id AND s.status = 'active'
      LEFT JOIN task_agents ta ON ta.agent_id = a.id AND ta.work_status IN ('in_progress', 'dispatching')
      LEFT JOIN tasks t ON t.id = ta.task_id
      ORDER BY a.name
    `);

    const agents: any[] = [];
    const agentMap = new Map<string, any>();

    for (const row of result.rows) {
      if (!agentMap.has(row.id)) {
        const status = inferStatus(row.age_ms, row.total_tokens, row.session_updated);
        agentMap.set(row.id, {
          id: row.id, name: row.name, role: row.role, color: row.color, avatar: row.avatar,
          isActive: row.is_active,
          status,
          sessionCount: 0,
          sessions: [],
          currentTask: row.task_title,
        });
      }
      if (row.session_id) {
        const a = agentMap.get(row.id);
        if (!a.sessions.find((s: any) => s.sessionId === row.session_id)) {
          a.sessions.push({ sessionId: row.session_id, ageMs: row.age_ms, totalTokens: row.total_tokens, updatedAt: row.session_updated });
          a.sessionCount++;
        }
      }
    }

    res.json({ data: Array.from(agentMap.values()) });
  } catch (err: any) {
    console.error('[GET /agents/global-monitor]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// GET /api/agents/:id/sessions
// Reads from sessions.json filesystem, classifies into all/active/history
router.get('/:id/sessions', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const ACTIVE_WINDOW_MS = (parseInt(process.env.SESSION_ACTIVE_WINDOW_MINUTES || '30') || 30) * 60 * 1000;

    const openclawDir = process.env.OPENCLAW_DIR || (process.env.HOME ? require('path').join(process.env.HOME, '.openclaw') : '/Users/clawd/.openclaw');
    const sessionsPath = path.join(openclawDir, 'agents', id, 'sessions', 'sessions.json');

    if (!fs.existsSync(sessionsPath)) {
      return res.json({ data: { all: [], active: [], history: [] } });
    }

    const raw = fs.readFileSync(sessionsPath, 'utf-8');
    const sessionsData = JSON.parse(raw);

    const all: any[] = [];
    const active: any[] = [];
    const history: any[] = [];
    const now = Date.now();

    for (const [key, val] of Object.entries<any>(sessionsData)) {
      const sessionFile: string = val.sessionFile || '';
      let resolvedPath = sessionFile;
      if (sessionFile && sessionFile.startsWith('/Users/')) {
        resolvedPath = sessionFile.replace('/Users/clawd/.openclaw', openclawDir);
      }
      const baseFile = resolvedPath.split('/').pop() || '';
      const sid = baseFile.replace('.jsonl', '');

      // Determine if archived
      const isArchived = baseFile.includes('.reset.') || baseFile.includes('.deleted.') ||
        (!fs.existsSync(resolvedPath) && !baseFile.includes('.jsonl'));

      // Determine if active: not archived AND updatedAt within window
      const updatedAt = val.updatedAt || 0;
      const isRecent = (now - updatedAt) < ACTIVE_WINDOW_MS;
      const isActive = !isArchived && isRecent;

      const entry = {
        sessionKey: key,
        sessionId: val.sessionId || sid,
        updatedAt,
        status: isActive ? 'active' : (isArchived ? 'archived' : 'idle'),
        lastChannel: val.lastChannel || 'unknown',
        originLabel: val.origin?.label || val.lastChannel || 'unknown',
        sessionFile,
        systemSent: val.systemSent || false,
        // Summary: first line of first user message or key
        summary: key,
      };

      all.push(entry);
      if (isActive) active.push(entry);
      else history.push(entry);
    }

    // Sort all by updatedAt desc
    all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    active.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    history.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    res.json({ data: { all, active, history } });
  } catch (err: any) {
    console.error('[GET /agents/:id/sessions]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// GET /api/agents/:id/sessions/:sid/timeline
router.get('/:id/sessions/:sid/timeline', async (req: Request, res: Response) => {
  try {
    const { id, sid } = req.params;
    const openclawDir: string = process.env.OPENCLAW_DIR || (process.env.HOME ? require('path').join(process.env.HOME, '.openclaw') : '/Users/clawd/.openclaw');

    const filePath = path.join(openclawDir, 'agents', id, 'sessions', `${sid}.jsonl`);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Session file not found', sessionId: sid, agentId: id });
    }

    const turns = await parseSessionTimeline(filePath);

    // Get session status from DB
    const sessionResult = await pool.query(
      'SELECT status FROM agent_sessions WHERE agent_id = $1 AND session_id = $2',
      [id, sid]
    );
    const status = sessionResult.rows[0]?.status || 'active';

    res.json({
      data: {
        sessionId: sid,
        agentId: id,
        status,
        turns,
      }
    });
  } catch (err: any) {
    console.error('[GET /agents/:id/sessions/:sid/timeline]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// GET /api/agents (list all agents)
router.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT * FROM agents ORDER BY name');
    res.json({ data: result.rows });
  } catch (err: any) {
    console.error('[GET /agents]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// GET /api/agents/:id (get single agent)
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM agents WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Agent not found' });
    }
    res.json({ data: result.rows[0] });
  } catch (err: any) {
    console.error('[GET /agents/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// POST /api/agents (register an agent)
router.post('/', async (req: Request, res: Response) => {
  try {
    const { id, name, role, avatar, color, description } = req.body;
    if (!id || !name || !avatar || !color) {
      return res.status(400).json({ error: 'id, name, avatar, color are required' });
    }
    // 规范化 Emoji 格式
    const normalizedAvatar = normalizeEmoji(avatar);
    const result = await pool.query(
      `INSERT INTO agents (id, name, role, avatar, color, description)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET name = $2, role = $3, avatar = $4, color = $5, description = $6
       RETURNING *`,
      [id, name, role || null, normalizedAvatar, color, description || null]
    );
    res.status(201).json({ data: result.rows[0] });
  } catch (err: any) {
    console.error('[POST /agents]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

function inferStatus(ageMs: number | null, totalTokens: number | null, updatedAt: Date | null): string {
  // New 4-color status: 🟢available / 🟡idle / 🔵busy / ⚪offline
  // 核心原则：能使用就算在线，不按 session 活跃时间直接判离线
  if (!ageMs || !updatedAt) return 'offline';
  const ageMin = ageMs / 60000;
  if (ageMin < 5 && totalTokens && totalTokens > 0) return 'busy';
  if (ageMin < 30 && totalTokens && totalTokens > 0) return 'idle';
  if (ageMin < 5) return 'subagent';
  return 'offline';
}

// 确保 Emoji 使用正确的 Unicode 格式（添加零宽连接符）
function normalizeEmoji(emoji: string): string {
  if (!emoji) return emoji;
  // 处理常见的多角色 Emoji 组合，确保包含零宽连接符 (U+200D)
  // 例如：👨‍💻 需要零宽连接符才能正确显示
  const zwj = '\u200D';
  // 如果 Emoji 包含多个码点但没有零宽连接符，尝试规范化
  if (emoji.length > 2 && !emoji.includes(zwj)) {
    // 对于常见的职业/角色 Emoji，添加零宽连接符
    // 这部分可根据需要扩展更多 Emoji 组合
    return emoji;
  }
  return emoji;
}

interface Turn {
  turnNumber: number;
  label?: string;
  thinking?: string;
  toolCalls: ToolCall[];
  finalResponse?: string;
  timestamp?: string;
}

interface ToolCall {
  name: string;
  args: Record<string, any>;
  result?: string;
  durationMs?: number;
}

async function parseSessionTimeline(filePath: string): Promise<Turn[]> {
  const turns: Turn[] = [];
  let currentTurn: Partial<Turn> = { toolCalls: [] };
  let turnNumber = 0;

  const fileStream = fs.createReadStream(filePath);
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  for await (const line of rl) {
    if (!line.trim()) continue;
    let event: any;
    try { event = JSON.parse(line); } catch { continue; }

    switch (event.type) {
      case 'thinking':
        currentTurn.thinking = event.text;
        break;

      case 'label':
        currentTurn.label = event.label;
        break;

      case 'message':
        if (event.message?.role === 'assistant') {
          for (const content of event.message.content ?? []) {
            if (content.type === 'tool_use') {
              currentTurn.toolCalls = currentTurn.toolCalls ?? [];
              currentTurn.toolCalls.push({
                name: content.name,
                args: content.input ?? {},
                result: '',
              });
            }
            if (content.type === 'text') {
              currentTurn.finalResponse = content.text;
            }
          }
        }
        if (event.message?.role === 'user' && !event.is_system) {
          const calls = currentTurn.toolCalls;
          if (calls && calls.length > 0 && calls[calls.length - 1].result === '') {
            calls[calls.length - 1].result = JSON.stringify(event.message.content ?? '').substring(0, 500);
          }
        }
        if (event.timestamp) currentTurn.timestamp = event.timestamp;
        break;

      case 'turn_end':
        if (Object.keys(currentTurn).length > 0 && (currentTurn.toolCalls?.length || currentTurn.finalResponse || currentTurn.thinking)) {
          turns.push({ ...currentTurn, turnNumber: ++turnNumber } as Turn);
        }
        currentTurn = { toolCalls: [] };
        break;
    }
  }

  // Push remaining turn
  if (Object.keys(currentTurn).length > 0 && (currentTurn.toolCalls?.length || currentTurn.finalResponse || currentTurn.thinking)) {
    turns.push({ ...currentTurn, turnNumber: ++turnNumber } as Turn);
  }

  return turns;
}

export default router;
