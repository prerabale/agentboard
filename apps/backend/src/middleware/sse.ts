import { Request, Response, NextFunction } from 'express';

// Re-export SSEEmitter for use in routes
export { SSEEmitter } from '../services/sseEmitter';

// Simple CORS middleware (backup if imported early)
export function simpleSSEHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Accel-Buffering', 'no');
  next();
}
