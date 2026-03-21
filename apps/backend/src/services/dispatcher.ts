import { execSync } from 'child_process';
import pool from '../db/pool';
import { SSEEmitter } from './sseEmitter';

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
  const taskPrompt = prompt || await buildTaskPrompt(taskId);

  let sessionId = '';

  try {
    // 3. Try to spawn via openclaw CLI
    const openclawDir = process.env.OPENCLAW_DIR || process.env.HOME;
    const raw = execSync(
      `openclaw sessions spawn --agent ${agentId} --prompt "${taskPrompt.replace(/"/g, '\\"')}" --json`,
      { encoding: 'utf-8', cwd: openclawDir, timeout: 30000 }
    );
    const result = JSON.parse(raw || '{}');
    sessionId = result.sessionId || result.session_id || result.id || '';
  } catch (e: any) {
    // Fallback: just mark as dispatched, session will be tracked when agent picks it up
    console.warn('[Dispatcher] sessions spawn failed, waiting for agent to pick up:', e.message);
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

    // 5. Start polling for session completion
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

async function pollSessionUntilEnd(sessionId: string, agentId: string, taskId: string, taskAgentId: string): Promise<void> {
  const check = async () => {
    try {
      const openclawDir = process.env.OPENCLAW_DIR || process.env.HOME;
      const raw = execSync(
        `openclaw sessions --json --agent ${agentId}`,
        { encoding: 'utf-8', cwd: openclawDir, timeout: 10000 }
      );

      const sessions = JSON.parse(raw || '{}');
      const entries = Array.isArray(sessions) ? sessions : Object.values(sessions).flat();
      const current = (entries as any[]).find((s: any) => s.sessionId === sessionId || s.id === sessionId);

      if (!current || current.status === 'ended') {
        const finalStatus = current?.error ? 'exception' : 'completed';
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
        return; // Stop polling
      }

      // Update status to in_progress
      await pool.query(
        `UPDATE task_agents SET work_status = 'in_progress', started_at = COALESCE(started_at, NOW()) WHERE id = $1 AND work_status = 'dispatching'`,
        [taskAgentId]
      );

      // Continue polling every 10s
      setTimeout(check, 10000);
    } catch {
      // If we can't read sessions, assume it's still running
      setTimeout(check, 10000);
    }
  };

  setTimeout(check, 5000); // First check after 5s
}
