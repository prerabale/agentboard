import pool from '../db/pool';
import { SSEEmitter } from './sseEmitter';
import { GatewayService } from './GatewayService';

interface DispatchOptions {
  taskId: string;
  agentId: string;
  prompt?: string;
}

export async function dispatchTask(options: DispatchOptions): Promise<{ sessionId: string; taskAgentId: string }> {
  const { taskId, agentId, prompt } = options;

  // 1. Update DB status to dispatching
  const taskAgentResult = await pool.query(
    `INSERT INTO task_agents (task_id, agent_id, work_status, dispatched_at)
     VALUES ($1, $2, 'dispatching', NOW())
     ON CONFLICT (task_id, agent_id) DO UPDATE
     SET work_status = 'dispatching', dispatched_at = NOW(), current_session = NULL
     RETURNING id`,
    [taskId, agentId]
  );
  const taskAgentId = taskAgentResult.rows[0].id;

  // 2. Build prompt from task context
  const taskPrompt = prompt || (await buildTaskPrompt(taskId));

  let sessionId = '';

  try {
    // 3. Spawn session via Gateway WebSocket (2.0 way)
    if (GatewayService.isConnected()) {
      const result = await GatewayService.spawnSession(agentId, taskPrompt, `task:${taskId}`);
      if (result) {
        sessionId = result.sessionId;
      }
    } else {
      console.warn('[Dispatcher] Gateway not connected, skipping spawn');
    }
  } catch (e: any) {
    console.warn('[Dispatcher] sessions.spawn failed, waiting for agent to pick up:', e.message);
  }

  // 4. Update session ID if we got one
  if (sessionId) {
    await pool.query(
      `UPDATE task_agents SET current_session = $1 WHERE id = $2`,
      [sessionId, taskAgentId]
    );

    await pool.query(
      `INSERT INTO agent_sessions (agent_id, session_id, status, updated_at)
       VALUES ($1, $2, 'active', NOW())
       ON CONFLICT (session_id) DO NOTHING`,
      [agentId, sessionId]
    );

    // 5. Start polling for session completion via GatewayService
    pollSessionUntilEnd(sessionId, agentId, taskId, taskAgentId);
  }

  SSEEmitter.emit('dispatch_result', { taskId, agentId, sessionId, taskAgentId });

  return { sessionId, taskAgentId };
}

async function buildTaskPrompt(taskId: string): Promise<string> {
  const result = await pool.query(
    `SELECT t.*, p.name as project_name, r.name as requirement_name, b.name as board_name
     FROM tasks t
     LEFT JOIN boards b ON b.id = t.board_id
     LEFT JOIN requirements r ON r.id = t.requirement_id
     LEFT JOIN projects p ON p.id = b.project_id
     WHERE t.id = $1`,
    [taskId]
  );

  if (result.rows.length === 0) return `Task ${taskId}`;

  const t = result.rows[0];
  return [
    `Task: ${t.title}`,
    t.description ? `Description: ${t.description}` : '',
    t.project_name ? `Project: ${t.project_name}` : '',
    t.requirement_name ? `Requirement: ${t.requirement_name}` : '',
    `Priority: ${t.priority}`,
    `Board: ${t.board_name || 'N/A'}`,
  ].filter(Boolean).join('\n');
}

async function pollSessionUntilEnd(
  sessionId: string,
  agentId: string,
  taskId: string,
  taskAgentId: string
): Promise<void> {
  // Use GatewayService session polling (no more execSync)
  GatewayService.startSessionPolling(
    sessionId,
    agentId,
    {
      onStatusChange: async (status: string) => {
        if (status === 'in_progress') {
          await pool.query(
            `UPDATE task_agents SET work_status = 'in_progress', started_at = COALESCE(started_at, NOW())
             WHERE id = $1 AND work_status = 'dispatching'`,
            [taskAgentId]
          );
        }
      },
      onComplete: async (finalStatus: 'completed' | 'exception') => {
        await pool.query(
          `UPDATE task_agents SET work_status = $1, completed_at = NOW() WHERE id = $2`,
          [finalStatus, taskAgentId]
        );
        await pool.query(
          `UPDATE agent_sessions SET status = 'ended', ended_at = NOW() WHERE session_id = $1`,
          [sessionId]
        );

        SSEEmitter.emit('task_agent_status', { taskId, agentId, workStatus: finalStatus });
        SSEEmitter.emit('dispatch_result', { taskId, agentId, sessionId, workStatus: finalStatus });
      },
      onError: (err: Error) => {
        console.warn(`[Dispatcher] Session poll error for ${sessionId}:`, err.message);
      },
    },
    10000 // poll every 10s
  );
}
