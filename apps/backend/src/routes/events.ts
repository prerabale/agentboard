import { Router, Request, Response } from 'express';
import { SSEEmitter } from '../services/sseEmitter';

const router = Router();

// GET /api/events
router.get('/', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  // Send initial heartbeat
  res.write(`event: heartbeat\ndata: ${JSON.stringify({ ts: new Date().toISOString() })}\n\n`);

  const sendEvent = (event: string, data: any) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Register listeners
  SSEEmitter.on('agent_status', (data) => sendEvent('agent_status', data));
  SSEEmitter.on('task_update', (data) => sendEvent('task_update', data));
  SSEEmitter.on('task_agent_status', (data) => sendEvent('task_agent_status', data));
  SSEEmitter.on('notification', (data) => sendEvent('notification', data));

  // New Dashboard SSE events
  SSEEmitter.on('agent:status', (data) => sendEvent('agent:status', data));
  SSEEmitter.on('session:new', (data) => sendEvent('session:new', data));
  SSEEmitter.on('session:ended', (data) => sendEvent('session:ended', data));
  SSEEmitter.on('gateway_event', (data) => sendEvent('gateway_event', data));

  // Heartbeat every 30s
  const heartbeat = setInterval(() => {
    res.write(`event: heartbeat\ndata: ${JSON.stringify({ ts: new Date().toISOString() })}\n\n`);
  }, 30000);

  req.on('close', () => {
    SSEEmitter.off('agent_status', () => {});
    SSEEmitter.off('task_update', () => {});
    SSEEmitter.off('task_agent_status', () => {});
    SSEEmitter.off('notification', () => {});
    clearInterval(heartbeat);
  });
});

export default router;
