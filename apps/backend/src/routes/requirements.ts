import { Router, Request, Response } from 'express';
import pool from '../db/pool';

const router = Router();

// GET /api/requirements (all or by projectId)
router.get('/', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.query;
    let query = `
      SELECT r.*,
             COUNT(DISTINCT t.id) as task_count,
             ARRAY_AGG(DISTINCT ta.agent_id) FILTER (WHERE ta.agent_id IS NOT NULL) as agents
      FROM requirements r
      LEFT JOIN tasks t ON t.requirement_id = r.id
      LEFT JOIN task_agents ta ON ta.task_id = t.id
    `;
    const values: any[] = [];

    if (projectId) {
      query += ' WHERE r.project_id = $1';
      values.push(projectId);
    }

    query += ' GROUP BY r.id ORDER BY r.created_at DESC';

    const result = await pool.query(query, values);
    res.json({
      data: result.rows.map(r => ({
        id: r.id,
        projectId: r.project_id,
        name: r.name,
        description: r.description,
        status: r.status,
        priority: r.priority,
        taskCount: parseInt(r.task_count),
        agents: r.agents || [],
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }))
    });
  } catch (err: any) {
    console.error('[GET /requirements]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// POST /api/requirements
router.post('/', async (req: Request, res: Response) => {
  try {
    const { projectId, name, description, priority, agentIds } = req.body;
    if (!projectId || !name) return res.status(400).json({ error: 'projectId and name are required' });

    const result = await pool.query(
      `INSERT INTO requirements (project_id, name, description, priority)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [projectId, name, description || null, priority || 'medium']
    );

    const req2 = result.rows[0];
    res.status(201).json({
      data: {
        id: req2.id, projectId: req2.project_id, name: req2.name,
        description: req2.description, status: req2.status, priority: req2.priority,
        createdAt: req2.created_at, updatedAt: req2.updated_at,
      }
    });
  } catch (err: any) {
    console.error('[POST /requirements]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// GET /api/requirements/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const reqResult = await pool.query('SELECT * FROM requirements WHERE id = $1', [id]);
    if (reqResult.rows.length === 0) return res.status(404).json({ error: 'Requirement not found' });

    const tasksResult = await pool.query(
      `SELECT t.*, ta.work_status as agent_work_status, ta.agent_id,
              a.name as assignee_name
       FROM tasks t
       LEFT JOIN task_agents ta ON ta.task_id = t.id
       LEFT JOIN agents a ON a.id = ta.agent_id
       WHERE t.requirement_id = $1
       ORDER BY t.created_at`,
      [id]
    );

    const agentsResult = await pool.query(
      `SELECT DISTINCT ag.*, ta.work_status, ta.task_id
       FROM agents ag
       JOIN task_agents ta ON ta.agent_id = ag.id
       JOIN tasks t ON t.id = ta.task_id
       WHERE t.requirement_id = $1`,
      [id]
    );

    const req2 = reqResult.rows[0];
    res.json({
      data: {
        id: req2.id, name: req2.name, description: req2.description,
        status: req2.status, priority: req2.priority,
        projectId: req2.project_id, createdAt: req2.created_at, updatedAt: req2.updated_at,
        tasks: tasksResult.rows.map(t => ({
          id: t.id, title: t.title, priority: t.priority,
          agentWorkStatus: t.agent_work_status, assignee: t.assignee_name,
          columnId: t.column_id, taskOrder: t.task_order,
        })),
        agents: agentsResult.rows.map(a => ({
          id: a.id, name: a.name, role: a.role, color: a.color,
          workStatus: a.work_status, currentTask: a.task_id,
        })),
      }
    });
  } catch (err: any) {
    console.error('[GET /requirements/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// PUT /api/requirements/:id
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, status, priority } = req.body;

    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (name !== undefined) { fields.push(`name = $${idx++}`); values.push(name); }
    if (description !== undefined) { fields.push(`description = $${idx++}`); values.push(description); }
    if (status !== undefined) { fields.push(`status = $${idx++}`); values.push(status); }
    if (priority !== undefined) { fields.push(`priority = $${idx++}`); values.push(priority); }

    if (fields.length === 0) return res.status(400).json({ error: 'No fields to update' });

    values.push(id);
    const result = await pool.query(
      `UPDATE requirements SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Requirement not found' });

    const r = result.rows[0];
    res.json({ data: { id: r.id, name: r.name, description: r.description, status: r.status, priority: r.priority, projectId: r.project_id, createdAt: r.created_at, updatedAt: r.updated_at } });
  } catch (err: any) {
    console.error('[PUT /requirements/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// DELETE /api/requirements/:id
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM requirements WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Requirement not found' });
    res.json({ data: { id: result.rows[0].id } });
  } catch (err: any) {
    console.error('[DELETE /requirements/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

export default router;
