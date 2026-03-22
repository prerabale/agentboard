/**
 * GatewayService.ts — Gateway WebSocket Client
 *
 * Replaces execSync CLI calls with Gateway WebSocket protocol.
 * Protocol: JSON frames {type:"req"|"res"|"event", method?, id?, params?, payload?, error?}
 * Default Gateway port: 18789 (OPENCLAW_GATEWAY_PORT env)
 * Auth: OPENCLAW_GATEWAY_TOKEN or OPENCLAW_GATEWAY_PASSWORD
 */

import WebSocket from 'ws';
import { execFileSync } from 'child_process';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { SSEEmitter } from './sseEmitter';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GatewayAgent {
  id: string;
  name: string;
  role?: string;
  status?: string;
  sessionCount?: number;
}

export interface GatewaySession {
  sessionId: string;
  agentId: string;
  status: 'active' | 'ended';
  ageMs?: number;
  totalTokens?: number;
  updatedAt?: string;
  error?: string;
  label?: string;
}

export interface SpawnResult {
  sessionId: string;
  agentId: string;
}

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (err: any) => void;
}

interface GatewayMessage {
  type: 'req' | 'res' | 'event';
  id?: string;
  method?: string;
  params?: Record<string, any>;
  ok?: boolean;
  payload?: any;
  error?: any;
  event?: string;
}

// ---------------------------------------------------------------------------
// GatewayService
// ---------------------------------------------------------------------------

class _GatewayService {
  private ws: WebSocket | null = null;
  private gatewayUrl: string = '';
  private token: string = '';
  private password: string = '';
  private pending = new Map<string, PendingRequest>();
  private requestId = 0;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelayMs = 1000;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private connected = false;
  private challengeNonce: string = '';
  private agentSessionTimers = new Map<string, NodeJS.Timeout>();
  private lastHealthPayload: any = null;

  constructor() {
    this.gatewayUrl = process.env.OPENCLAW_GATEWAY_URL || `ws://127.0.0.1:${process.env.OPENCLAW_GATEWAY_PORT || '18789'}`;
    this.password = process.env.OPENCLAW_GATEWAY_PASSWORD || '';
    // Control UI 模式 + dangerouslyDisableDeviceAuth 下，使用 gateway auth token
    this.token = process.env.OPENCLAW_GATEWAY_TOKEN || '';
  }

  // -------------------------------------------------------------------------
  // Connection management
  // -------------------------------------------------------------------------

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      console.log(`[GatewayService] Connecting to ${this.gatewayUrl}...`);

      try {
        // 设置 Origin 头以匹配 gateway.controlUi.allowedOrigins
        // Docker 容器访问宿主机 Gateway 时需要显式设置
        this.ws = new WebSocket(this.gatewayUrl, {
          headers: { Origin: 'http://host.docker.internal:16789' }
        });
      } catch (err) {
        console.error('[GatewayService] Failed to create WebSocket:', err);
        reject(err);
        return;
      }

      const handshakeTimeout = setTimeout(() => {
        reject(new Error('[GatewayService] Handshake timeout (15s)'));
        this.disconnect();
      }, 15000);

      this.ws.on('open', () => {
        console.log('[GatewayService] WebSocket opened, waiting for challenge...');
      });

      this.ws.on('message', (data: WebSocket.Data) => {
        try {
          const msg: GatewayMessage = JSON.parse(data.toString());
          this.handleMessage(msg, { resolve, reject, handshakeTimeout });
        } catch (err) {
          console.warn('[GatewayService] Failed to parse message:', err);
        }
      });

      this.ws.on('error', (err) => {
        console.error('[GatewayService] WebSocket error:', err.message);
        clearTimeout(handshakeTimeout);
        this.connected = false;
        if (this.reconnectAttempts === 0) {
          reject(err);
        }
      });

      this.ws.on('close', (code, reason) => {
        console.log(`[GatewayService] WebSocket closed code=${code} reason=${reason?.toString() ?? 'none'}`);
      });

      this.ws.on('close', () => {
        clearTimeout(handshakeTimeout);
        this.connected = false;
        console.log('[GatewayService] WebSocket closed');
        this.scheduleReconnect();
      });
    });
  }

  private handleMessage(
    msg: GatewayMessage,
    ctx: { resolve?: (v: any) => void; reject?: (e: any) => void; handshakeTimeout?: NodeJS.Timeout }
  ) {
    if (msg.type === 'event' && msg.event === 'connect.challenge') {
      // Handle challenge — send connect request
      this.challengeNonce = msg.payload?.nonce || '';
      this.sendConnectRequest();
      return;
    }

    if (msg.type === 'res') {
      const id = msg.id;
      if (!id) return;

      // Check for connect response (handshake)
      if (msg.payload?.type === 'hello-ok') {
        this.connected = true;
        this.reconnectAttempts = 0;
        clearTimeout(ctx.handshakeTimeout);
        console.log('[GatewayService] Handshake OK, connected');
        this.setupEventListeners();
        if (ctx.resolve) ctx.resolve(true);
        return;
      }

      const pending = this.pending.get(id);
      if (pending) {
        this.pending.delete(id);
        if (msg.error) {
          pending.reject(msg.error);
        } else {
          pending.resolve(msg.payload);
        }
      }
      return;
    }

    if (msg.type === 'event') {
      this.handleGatewayEvent(msg);
    }
  }

  private sendConnectRequest(): void {
    const auth: Record<string, any> = {};
    if (this.token) {
      auth.token = this.token;
    } else if (this.password) {
      auth.password = this.password;
    }

    const connectMsg = {
      type: 'req',
      id: this.nextId(),
      method: 'connect',
      params: {
        minProtocol: 3,
        maxProtocol: 3,
        client: {
          id: 'openclaw-control-ui', // Dashboard/Control UI 身份，跳过设备身份检查
          version: '1.0.0',
          platform: 'linux',
          mode: 'ui',
        },
        role: 'operator',
        scopes: ['operator.read', 'operator.write'],
        auth: auth,
      },
    };
    console.log('[GatewayService] Sending connect request:', JSON.stringify(connectMsg));
    this.sendRaw(connectMsg);
  }

  private setupEventListeners(): void {
    // Gateway will send events for session lifecycle
    // These are handled in handleGatewayEvent()
  }

  private handleGatewayEvent(msg: GatewayMessage): void {
    const event = msg.event;
    const payload = msg.payload;

    if (!event || !payload) return;

    switch (event) {
      case 'session.started':
      case 'session.ended':
      case 'agent.updated':
      case 'health': {
        if (event === 'health') {
          this.lastHealthPayload = payload;
        }
        // Forward to SSE — frontend can subscribe to these
        SSEEmitter.emit('gateway_event', { event, payload });
        break;
      }

      default:
        // console.debug(`[GatewayService] Unhandled event: ${event}`);
        break;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.warn('[GatewayService] Max reconnect attempts reached, giving up');
      return;
    }

    const delay = Math.min(
      this.reconnectDelayMs * Math.pow(2, this.reconnectAttempts),
      60000
    );
    this.reconnectAttempts++;

    console.log(`[GatewayService] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})...`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch((err) => {
        console.warn('[GatewayService] Reconnect failed:', err.message);
      });
    }, delay);
  }

  private disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected;
  }

  getLastHealth(): any {
    return this.lastHealthPayload;
  }

  // -------------------------------------------------------------------------
  // Request / Response
  // -------------------------------------------------------------------------

  private sendRaw(msg: object): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else {
      console.warn('[GatewayService] Cannot send — WebSocket not connected');
    }
  }

  private nextId(): string {
    return String(++this.requestId);
  }

  private async request(method: string, params: Record<string, any> = {}): Promise<any> {
    if (!this.connected) {
      throw new Error('[GatewayService] Not connected to Gateway');
    }

    const id = this.nextId();
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.sendRaw({ type: 'req', id, method, params });

      // Timeout: 30s
      const timeout = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`[GatewayService] Request timeout: ${method}`));
        }
      }, 30000);

      this.pending.get(id)!.reject = (err: any) => {
        clearTimeout(timeout);
        reject(err);
      };
    });
  }

  // -------------------------------------------------------------------------
  // Public API (Gateway methods)
  // -------------------------------------------------------------------------

  /**
   * List all agents from Gateway
   */
  async listAgents(): Promise<GatewayAgent[]> {
    try {
      const result = await this.request('agents.list', {});
      // agents.list returns { agents: [...] } or direct array
      return result?.agents ?? result ?? [];
    } catch (err: any) {
      console.warn('[GatewayService] agents.list failed:', err.message);
      return [];
    }
  }

  /**
   * List sessions (optionally filtered by agentId)
   */
  async listSessions(agentId?: string): Promise<GatewaySession[]> {
    try {
      const params: Record<string, any> = {};
      if (agentId) params.agentId = agentId;

      const result = await this.request('sessions.list', params);

      // Normalize different response shapes
      if (Array.isArray(result)) return result;
      if (result?.sessions) return result.sessions;
      if (result?.byAgent) {
        // Flatten byAgent map
        const sessions: GatewaySession[] = [];
        for (const [agId, info] of Object.entries<any>(result.byAgent)) {
          const list = info?.recent || info?.sessions || [];
          for (const s of list) {
            sessions.push({ ...s, agentId: agId });
          }
        }
        return sessions;
      }
      return [];
    } catch (err: any) {
      console.warn('[GatewayService] sessions.list failed:', err.message);

      // Fallback: use local CLI gateway call when WS scope/auth is insufficient.
      // This runs on the same host and can still access the local gateway successfully.
      try {
        const cliArgs = ['gateway', 'call', 'sessions.list', '--json', '--params', JSON.stringify(agentId ? { agentId } : {})];
        const raw = execFileSync('openclaw', cliArgs, {
          encoding: 'utf8',
          timeout: 30000,
          env: {
            ...process.env,
            OPENCLAW_GATEWAY_TOKEN: this.token || process.env.OPENCLAW_GATEWAY_TOKEN || '',
          },
        });
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
        if (parsed?.sessions) return parsed.sessions;
        if (parsed?.byAgent) {
          const sessions: GatewaySession[] = [];
          for (const [agId, info] of Object.entries<any>(parsed.byAgent)) {
            const list = info?.recent || info?.sessions || [];
            for (const s of list) {
              sessions.push({ ...s, agentId: agId });
            }
          }
          return sessions;
        }
        return [];
      } catch (fallbackErr: any) {
        console.warn('[GatewayService] sessions.list CLI fallback failed:', fallbackErr.message);
        return [];
      }
    }
  }

  /**
   * Get details of a specific session
   */
  async showSession(sessionId: string): Promise<GatewaySession | null> {
    try {
      const result = await this.request('sessions.show', { sessionId });
      return result ?? null;
    } catch (err: any) {
      console.warn('[GatewayService] sessions.show failed:', err.message);
      return null;
    }
  }

  /**
   * Spawn a new session (dispatch task to agent)
   * Returns sessionId
   */
  async spawnSession(agentId: string, prompt: string, label?: string): Promise<SpawnResult | null> {
    try {
      const params: Record<string, any> = {
        agentId,
        prompt,
      };
      if (label) params.label = label;

      const result = await this.request('sessions.spawn', params);

      // Extract sessionId from result
      const sessionId = result?.sessionId || result?.session_id || result?.id;
      if (!sessionId) {
        console.warn('[GatewayService] sessions.spawn returned no sessionId:', JSON.stringify(result));
        return null;
      }

      return { sessionId, agentId };
    } catch (err: any) {
      console.warn('[GatewayService] sessions.spawn failed:', err.message);
      return null;
    }
  }

  /**
   * Send a chat message to an agent (or specific session)
   */
  async sendChat(agentId: string, message: string, sessionId?: string): Promise<any> {
    try {
      const params: Record<string, any> = {
        agentId,
        message,
      };
      if (sessionId) params.sessionId = sessionId;

      return await this.request('chat.send', params);
    } catch (err: any) {
      console.warn('[GatewayService] chat.send failed:', err.message);
      throw err;
    }
  }

  /**
   * Approve the latest pending device pairing request.
   */
  async approvePendingPairing(): Promise<void> {
    try {
      await this.request('device.pair.approve', { requestId: 'latest' });
      console.log('[GatewayService] Approved latest device pairing request');
    } catch (err: any) {
      console.warn('[GatewayService] device.pair.approve failed:', err.message);
    }
  }

  // -------------------------------------------------------------------------
  // Session polling helpers (used by Dispatcher)
  // -------------------------------------------------------------------------

  /**
   * Start polling a session until it ends.
   * Calls callbacks on status changes.
   */
  startSessionPolling(
    sessionId: string,
    agentId: string,
    callbacks: {
      onStatusChange?: (status: string) => void;
      onComplete?: (finalStatus: 'completed' | 'exception') => void;
      onError?: (err: Error) => void;
    },
    intervalMs = 10000
  ): void {
    this.stopSessionPolling(sessionId);

    const poll = async () => {
      try {
        const session = await this.showSession(sessionId);
        if (!session || session.status === 'ended') {
          const finalStatus = session?.error ? 'exception' : 'completed';
          callbacks.onStatusChange?.(finalStatus);
          callbacks.onComplete?.(finalStatus);
          this.stopSessionPolling(sessionId);
          return;
        }

        callbacks.onStatusChange?.('in_progress');

        // Schedule next poll
        const timer = setTimeout(poll, intervalMs);
        this.agentSessionTimers.set(sessionId, timer);
      } catch (err: any) {
        callbacks.onError?.(err instanceof Error ? err : new Error(err.message));
        // Keep polling even on error
        const timer = setTimeout(poll, intervalMs);
        this.agentSessionTimers.set(sessionId, timer);
      }
    };

    // First check after 5s
    const initialTimer = setTimeout(poll, 5000);
    this.agentSessionTimers.set(sessionId + '_initial', initialTimer);
  }

  stopSessionPolling(sessionId: string): void {
    for (const key of [sessionId, sessionId + '_initial']) {
      const timer = this.agentSessionTimers.get(key);
      if (timer) {
        clearTimeout(timer);
        this.agentSessionTimers.delete(key);
      }
    }
  }

  stopAllPolling(): void {
    for (const timer of this.agentSessionTimers.values()) {
      clearTimeout(timer);
    }
    this.agentSessionTimers.clear();
  }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const GatewayService = new _GatewayService();
export default GatewayService;
