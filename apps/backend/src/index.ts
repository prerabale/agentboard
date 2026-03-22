import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pool from './db/pool';
import { initDatabase } from './db/pool';
import projectsRouter from './routes/projects';
import requirementsRouter from './routes/requirements';
import tasksRouter from './routes/tasks';
import agentsRouter from './routes/agents';
import eventsRouter from './routes/events';
import dashboardRouter from './routes/dashboard';
import { startAgentWatcher } from './services/watcher';
import { startAgentPoller } from './services/openclaw';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (_, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// API Routes
app.use('/api/projects', projectsRouter);
app.use('/api/requirements', requirementsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/agents', agentsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/dashboard', dashboardRouter);

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Error]', err.message);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

async function main() {
  try {
    // Test DB connection
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    console.log('✅ Database connected');

    // Init schema
    await initDatabase();

    // Start SSE watcher for agent session files
    startAgentWatcher();

    // Start agent status poller (every 30s)
    startAgentPoller();

    app.listen(PORT, () => {
      console.log(`🚀 Backend running on http://localhost:${PORT}`);
      console.log(`📡 SSE endpoint: http://localhost:${PORT}/api/events`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
}

main();
