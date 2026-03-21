import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import pool from '../db/pool';

const router = Router();

// GET /api/projects
router.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT p.*,
             u.name as owner_name,
             COUNT(DISTINCT r.id) as requirement_count,
             COUNT(DISTINCT t.id) as task_count
      FROM projects p
      LEFT JOIN users u ON u.id = p.owner_id
      LEFT JOIN requirements r ON r.project_id = p.id
      LEFT JOIN tasks t ON t.requirement_id = r.id AND t.archived = FALSE
      GROUP BY p.id, u.name
      ORDER BY p.created_at DESC
    `);

    const projects = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      status: row.status,
      ownerId: row.owner_id,
      ownerName: row.owner_name,
      requirementCount: parseInt(row.requirement_count),
      taskCount: parseInt(row.task_count),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    res.json({ data: projects, total: projects.length });
  } catch (err: any) {
    console.error('[GET /projects]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// POST /api/projects
router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, description, ownerId } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const result = await pool.query(
      `INSERT INTO projects (name, description, owner_id)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, description || null, ownerId || '00000000-0000-0000-0000-000000000000']
    );

    const project = result.rows[0];
    res.status(201).json({
      data: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        ownerId: project.owner_id,
        createdAt: project.created_at,
        updatedAt: project.updated_at,
      }
    });
  } catch (err: any) {
    console.error('[POST /projects]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// GET /api/projects/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const projectResult = await pool.query('SELECT * FROM projects WHERE id = $1', [id]);
    if (projectResult.rows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const reqResult = await pool.query(
      `SELECT r.*,
              ARRAY_AGG(DISTINCT ta.agent_id) FILTER (WHERE ta.agent_id IS NOT NULL) as agents
       FROM requirements r
       LEFT JOIN task_agents ta ON ta.task_id IN (
         SELECT id FROM tasks WHERE requirement_id = r.id
       )
       WHERE r.project_id = $1
       GROUP BY r.id`,
      [id]
    );

    const project = projectResult.rows[0];
    res.json({
      data: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        ownerId: project.owner_id,
        requirements: reqResult.rows.map(r => ({
          id: r.id,
          name: r.name,
          status: r.status,
          priority: r.priority,
          agents: r.agents || [],
        })),
        createdAt: project.created_at,
        updatedAt: project.updated_at,
      }
    });
  } catch (err: any) {
    console.error('[GET /projects/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// PUT /api/projects/:id
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, status } = req.body;

    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (name !== undefined) { fields.push(`name = $${idx++}`); values.push(name); }
    if (description !== undefined) { fields.push(`description = $${idx++}`); values.push(description); }
    if (status !== undefined) { fields.push(`status = $${idx++}`); values.push(status); }

    if (fields.length === 0) return res.status(400).json({ error: 'No fields to update' });

    values.push(id);
    const result = await pool.query(
      `UPDATE projects SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Project not found' });

    const project = result.rows[0];
    res.json({ data: {
      id: project.id, name: project.name, description: project.description,
      status: project.status, ownerId: project.owner_id,
      createdAt: project.created_at, updatedAt: project.updated_at,
    }});
  } catch (err: any) {
    console.error('[PUT /projects/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

// DELETE /api/projects/:id
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM projects WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    res.json({ data: { id: result.rows[0].id } });
  } catch (err: any) {
    console.error('[DELETE /projects/:id]', err.message);
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

export default router;
