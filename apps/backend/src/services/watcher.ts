import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { SSEEmitter } from './sseEmitter';

// Track known sessions to detect session:new vs session:ended
const knownSessions = new Set<string>(); // key = `${agentId}:${sessionId}`

interface WatchedSession {
  agentId: string;
  sessionId: string;
  lastSize: number;
}

const watchedSessions = new Map<string, WatchedSession>(); // key = `${agentId}:${sessionId}`

const openclawDir: string = (process.env.OPENCLAW_DIR || (process.env.HOME ? require('path').join(process.env.HOME, '.openclaw') : '/Users/clawd/.openclaw')) as string;

export function startAgentWatcher(): void {
  console.log(`👁️  Agent session watcher started (dir: ${openclawDir})`);
  watchAllAgents();
}

function watchAllAgents(): void {
  const agentsDir = path.join(openclawDir, 'agents');
  if (!fs.existsSync(agentsDir)) {
    console.warn('[Watcher] Agents directory not found:', agentsDir);
    return;
  }

  const agentDirs = fs.readdirSync(agentsDir);
  for (const agentId of agentDirs) {
    const sessionsDir = path.join(agentsDir, agentId, 'sessions');
    if (!fs.existsSync(sessionsDir)) continue;

    const files = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.jsonl'));
    for (const file of files) {
      const sessionId = file.replace('.jsonl', '');
      const filePath = path.join(sessionsDir, file);
      const stat = fs.statSync(filePath);
      const key = `${agentId}:${sessionId}`;

      watchedSessions.set(key, { agentId, sessionId, lastSize: stat.size });
      knownSessions.add(key); // Mark as pre-existing
      watchSession(agentId, sessionId, filePath);
    }
  }

  // Watch for new agent directories
  fs.watch(agentsDir, (eventType: string, filename: string | null) => {
    if (filename) {
      const newAgentDir = path.join(agentsDir, filename, 'sessions');
      if (fs.existsSync(newAgentDir)) {
        watchNewSessions(filename, newAgentDir);
      }
    }
  });

  // Also watch sessions directories for new files
  for (const agentId of agentDirs) {
    const sessionsDir = path.join(agentsDir, agentId, 'sessions');
    if (!fs.existsSync(sessionsDir)) continue;

    fs.watch(sessionsDir, (eventType: string, fname: string | null) => {
      if (eventType === 'rename' && fname && fname.endsWith('.jsonl')) {
        const sessionId = fname.replace('.jsonl', '');
        const filePath = path.join(sessionsDir, fname);
        const key = `${agentId}:${sessionId}`;

        if (fs.existsSync(filePath) && !watchedSessions.has(key)) {
          const stat = fs.statSync(filePath);
          watchedSessions.set(key, { agentId, sessionId, lastSize: stat.size });
          watchSession(agentId, sessionId, filePath);

          // Emit session:new for previously unknown sessions
          if (!knownSessions.has(key)) {
            knownSessions.add(key);
            SSEEmitter.emit('session:new', { agentId, sessionId, sessionKey: key });
          }
        }
      }
    });
  }
}

function watchNewSessions(agentId: string, sessionsDir: string): void {
  if (!fs.existsSync(sessionsDir)) return;
  const files = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.jsonl'));

  for (const file of files) {
    const sessionId = file.replace('.jsonl', '');
    const filePath = path.join(sessionsDir, file);
    const key = `${agentId}:${sessionId}`;

    if (!watchedSessions.has(key)) {
      const stat = fs.statSync(filePath);
      watchedSessions.set(key, { agentId, sessionId, lastSize: stat.size });
      knownSessions.add(key);
      watchSession(agentId, sessionId, filePath);
    }
  }
}

function watchSession(agentId: string, sessionId: string, filePath: string): void {
  let lastSize = 0;
  try {
    const stat = fs.statSync(filePath);
    lastSize = stat.size;
    const key = `${agentId}:${sessionId}`;
    const existing = watchedSessions.get(key);
    if (existing) lastSize = existing.lastSize;
  } catch {}

  fs.watchFile(filePath, { interval: 1000 }, async (curr: fs.Stats) => {
    if (curr.size > lastSize) {
      const newData = await readNewLines(filePath, lastSize);
      if (newData.length > 0) {
        SSEEmitter.emit('timeline_entry', {
          agentId,
          sessionId,
          entries: newData,
        });
      }
      lastSize = curr.size;
      const key = `${agentId}:${sessionId}`;
      watchedSessions.set(key, { agentId, sessionId, lastSize });
    } else if (curr.size < lastSize) {
      // File was truncated (session reset/deleted/ended)
      const key = `${agentId}:${sessionId}`;
      if (knownSessions.has(key)) {
        knownSessions.delete(key);
        SSEEmitter.emit('session:ended', { agentId, sessionId, sessionKey: key });
      }
      lastSize = 0;
      watchedSessions.set(key, { agentId, sessionId, lastSize: 0 });
    }
  });
}

async function readNewLines(filePath: string, fromByte: number): Promise<any[]> {
  const entries: any[] = [];
  const stream = fs.createReadStream(filePath, { start: fromByte });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  for await (const line of rl) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line));
    } catch {}
  }

  return entries;
}
