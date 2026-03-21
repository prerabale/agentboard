import pool from '../db/pool';

export async function logOperation(
  taskId: string,
  userId: string | null,
  action: string,
  before: any,
  after: any
): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO operation_logs (task_id, user_id, action, before, after)
       VALUES ($1, $2, $3, $4, $5)`,
      [taskId, userId || null, action, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]
    );
  } catch (err) {
    console.error('[logOperation] Failed to log operation:', err);
  }
}
