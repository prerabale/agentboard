import { Router, Request, Response } from 'express';
import pool from '../db/pool';
import { SSEEmitter } from '../services/sseEmitter';
import { logOperation } from './utils';

const router = Router();

// GET /api/tasks
router.get('/', async (req: Request, res: Response) => {
  try {
    const { boardId, columnId, assigneeId, priority, archived, search } = req.query;

    let query = `
      SELECT t.*,
             u.name as assignee_name, u.id as assignee_id,
             ARRAY_AGG(jsonb_build_object('id', l.id, 'name', l.name, 'color', l.color)) FILTER (WHERE l.id IS NOT NULL) as labels,
             ta.work_status as agent_work_status,
             ag.name as agent_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN task_labels tl ON tl.task_id = t.id
      LEFT JOIN labels l ON l.id = tl.label_id
      LEFT JOIN task_agents ta ON ta.task_id = t.id
      LEFT JOIN agents ag ON ag.id = ta.agent_id
      WHERE 1=1
    `;
    const values: any[] = [];
    let idx = 1;

    if (boardId) { query += ` AND t.board_id = $${idx++}`; values.push(boardId); }
    if (columnId) { query += ` AND t.column_id = $${idx++}`; values.push(columnId); }
    if (assigneeId) { query += ` AND t.assignee_id = $${idx++}`; values.push(assigneeId); }
    if (priority) { query += ` AND t.priority = $${idx++}`; values.push(priority); }
    if (archived === 'true') { query += ` AND t.archived = TRUE`; }
    else if (archived !== 'all') { query += ` AND t.archived = FALSE`; }
    if (search) { query += ` AND (t.title ILIKE $${idx++} OR t.description ILIKE $${idx++})`; values.push(`%${search}%`, `%${search}%`); }

    query += ' GROUP BY t.id, u.name, u.id, ta.work_status, ag.name ORDER BY t.column_id, t.task_order';

    const result = await pool.query(query, values);
    res.json({
      data: result.rows.map(t => ({
        id: t.id, title: t.title, description: t.description,
        priority: t.priority, columnId: t.column_id, boardId: t.board_id,
        taskOrder: t.task_order, archived: t.archived,
        dueDate: t.due_date,
        assignee: t.assignee_id ? { id: t.assignee_id, name: t.assignee_name } : null,
        labels: (t.labels && t.labels[0]) ? t.labels : [],
        agentWorkStatus: t.agent_work_status,
        agentName: t.agent_name,
        createdAt: t.created_at, updatedAt: t.updated_at,
      }))
    });
  } catch (err: any) {
    console.error('[GET /tasks]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// POST /api/tasks
router.post('/', async (req: Request, res: Response) => {
  try {
    const { boardId, columnId, requirementId, title, description, assigneeId, priority, dueDate, labelIds, agentId } = req.body;
    if (!boardId || !columnId || !title) return res.status(400).json({ error: 'boardId, columnId, and title are required' });

    // Get max task_order for this column
    const orderResult = await pool.query('SELECT COALESCE(MAX(task_order), -1) + 1 as next_order FROM tasks WHERE column_id = $1', [columnId]);
    const taskOrder = orderResult.rows[0].next_order;

    const result = await pool.query(
      `INSERT INTO tasks (board_id, column_id, requirement_id, title, description, assignee_id, priority, due_date, task_order, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [boardId, columnId, requirementId || null, title, description || null, assigneeId || null, priority || 'medium', dueDate || null, taskOrder, assigneeId || '00000000-0000-0000-0000-000000000000']
    );

    const task = result.rows[0];

    // If agentId provided, create task_agents record
    if (agentId) {
      await pool.query(
        `INSERT INTO task_agents (task_id, agent_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [task.id, agentId]
      );
    }

    await logOperation(task.id, null, 'create', null, { ...task });

    res.status(201).json({
      data: {
        id: task.id, title: task.title, description: task.description,
        priority: task.priority, columnId: task.column_id, boardId: task.board_id,
        taskOrder: task.task_order, archived: task.archived, dueDate: task.due_date,
        createdAt: task.created_at, updatedAt: task.updated_at,
      }
    });
  } catch (err: any) {
    console.error('[POST /tasks]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// GET /api/tasks/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const taskResult = await pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    if (taskResult.rows.length === 0) return res.status(404).json({ error: 'Task not found' });

    const commentsResult = await pool.query(
      `SELECT c.*, u.name as user_name FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.task_id = $1 ORDER BY c.created_at`,
      [id]
    );

    const logsResult = await pool.query(
      'SELECT * FROM operation_logs WHERE task_id = $1 ORDER BY created_at DESC LIMIT 50',
      [id]
    );

    const labelsResult = await pool.query(
      `SELECT l.* FROM labels l JOIN task_labels tl ON tl.label_id = l.id WHERE tl.task_id = $1`,
      [id]
    );

    const task = taskResult.rows[0];
    res.json({
      data: {
        id: task.id, title: task.title, description: task.description,
        priority: task.priority, columnId: task.column_id, boardId: task.board_id,
        assigneeId: task.assignee_id, dueDate: task.due_date,
        taskOrder: task.task_order, archived: task.archived,
        createdAt: task.created_at, updatedAt: task.updated_at,
        labels: labelsResult.rows,
        comments: commentsResult.rows.map(c => ({ id: c.id, userId: c.user_id, userName: c.user_name, content: c.content, createdAt: c.created_at })),
        operationLogs: logsResult.rows.map(l => ({ id: l.id, action: l.action, before: l.before, after: l.after, createdAt: l.created_at })),
      }
    });
  } catch (err: any) {
    console.error('[GET /tasks/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// PUT /api/tasks/:id
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { title, description, priority, assigneeId, dueDate, labelIds } = req.body;

    const beforeResult = await pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    if (beforeResult.rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    const before = beforeResult.rows[0];

    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (title !== undefined) { fields.push(`title = $${idx++}`); values.push(title); }
    if (description !== undefined) { fields.push(`description = $${idx++}`); values.push(description); }
    if (priority !== undefined) { fields.push(`priority = $${idx++}`); values.push(priority); }
    if (assigneeId !== undefined) { fields.push(`assignee_id = $${idx++}`); values.push(assigneeId); }
    if (dueDate !== undefined) { fields.push(`due_date = $${idx++}`); values.push(dueDate); }

    if (fields.length === 0) return res.status(400).json({ error: 'No fields to update' });

    values.push(id);
    const result = await pool.query(
      `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    // Update labels if provided
    if (labelIds !== undefined) {
      await pool.query('DELETE FROM task_labels WHERE task_id = $1', [id]);
      for (const labelId of labelIds) {
        await pool.query('INSERT INTO task_labels (task_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, labelId]);
      }
    }

    const task = result.rows[0];
    await logOperation(task.id, null, 'update', before, task);

    res.json({
      data: {
        id: task.id, title: task.title, description: task.description,
        priority: task.priority, columnId: task.column_id, boardId: task.board_id,
        assigneeId: task.assignee_id, dueDate: task.due_date,
        taskOrder: task.task_order, archived: task.archived,
        createdAt: task.created_at, updatedAt: task.updated_at,
      }
    });
  } catch (err: any) {
    console.error('[PUT /tasks/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// DELETE /api/tasks/:id
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM tasks WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    res.json({ data: { id: result.rows[0].id } });
  } catch (err: any) {
    console.error('[DELETE /tasks/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// PATCH /api/tasks/:id/move
router.patch('/:id/move', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { columnId, taskOrder } = req.body;
    if (!columnId || taskOrder === undefined) return res.status(400).json({ error: 'columnId and taskOrder are required' });

    const beforeResult = await pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    if (beforeResult.rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    const before = beforeResult.rows[0];

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Update the moved task
      await client.query(
        'UPDATE tasks SET column_id = $1, task_order = $2 WHERE id = $3',
        [columnId, taskOrder, id]
      );

      // Reorder tasks in the target column
      await client.query(
        `UPDATE tasks SET task_order = task_order + 1
         WHERE column_id = $1 AND id != $2 AND task_order >= $3`,
        [columnId, id, taskOrder]
      );

      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }

    const afterResult = await pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    const after = afterResult.rows[0];

    await logOperation(id, null, 'move', before, after);

    // Emit SSE
    SSEEmitter.emit('task_update', {
      taskId: id,
      boardId: after.board_id,
      columnId: after.column_id,
      taskOrder: after.task_order,
    });

    res.json({ data: { id: after.id, columnId: after.column_id, taskOrder: after.task_order } });
  } catch (err: any) {
    console.error('[PATCH /tasks/:id/move]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// POST /api/tasks/:id/dispatch
router.post('/:id/dispatch', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { agentId } = req.body;
    if (!agentId) return res.status(400).json({ error: 'agentId is required' });

    // Create or update task_agents record
    const result = await pool.query(
      `INSERT INTO task_agents (task_id, agent_id, work_status, dispatched_at)
       VALUES ($1, $2, 'dispatching', NOW())
       ON CONFLICT (task_id, agent_id) DO UPDATE
       SET work_status = 'dispatching', dispatched_at = NOW(), current_session = NULL
       RETURNING *`,
      [id, agentId]
    );

    const taskAgent = result.rows[0];

    await logOperation(id, null, 'dispatch', null, { agentId, taskAgentId: taskAgent.id });

    // Emit SSE
    SSEEmitter.emit('task_agent_status', { taskId: id, agentId, workStatus: 'dispatching' });

    res.status(201).json({
      data: {
        taskAgentId: taskAgent.id,
        sessionId: taskAgent.current_session,
        workStatus: taskAgent.work_status,
      }
    });
  } catch (err: any) {
    console.error('[POST /tasks/:id/dispatch]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// POST /api/tasks/:id/archive
router.post('/:id/archive', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('UPDATE tasks SET archived = TRUE WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    await logOperation(id, null, 'archive', { archived: false }, { archived: true });
    SSEEmitter.emit('task_update', { taskId: id, archived: true });
    res.json({ data: { id: result.rows[0].id, archived: true } });
  } catch (err: any) {
    console.error('[POST /tasks/:id/archive]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// POST /api/tasks/:id/restore
router.post('/:id/restore', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('UPDATE tasks SET archived = FALSE WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    await logOperation(id, null, 'archive', { archived: true }, { archived: false });
    SSEEmitter.emit('task_update', { taskId: id, archived: false });
    res.json({ data: { id: result.rows[0].id, archived: false } });
  } catch (err: any) {
    console.error('[POST /tasks/:id/restore]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

export default router;
