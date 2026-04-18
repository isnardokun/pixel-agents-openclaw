// Gateway WebSocket connection manager for OpenClaw
// Uses webchat-ui client ID (no device identity required)
// Data sources: health RPC (agents, sessions) + /api/cron (local file proxy)

type RpcCallback = (error: string | null, payload: any) => void;
type EventHandler = (payload: any) => void;

export class GatewayConnection {
  private ws: WebSocket | null = null;
  private rpcId = 0;
  private pendingRpc = new Map<string, RpcCallback>();
  private eventHandlers = new Map<string, EventHandler[]>();
  private connected = false;
  private token: string;
  private url: string;
  private reconnectTimer: number | null = null;
  private healthPollTimer: number | null = null;

  constructor(url: string, token: string) {
    this.url = url;
    this.token = token;
  }

  connect(): void {
    if (this.ws) {
      this.ws.close();
    }

    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      console.log('[gateway] WebSocket opened, waiting for challenge...');
    };

    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data as string);
      this.handleMessage(msg);
    };

    this.ws.onclose = () => {
      console.log('[gateway] WebSocket closed');
      this.connected = false;
      this.stopHealthPoll();
      this.emit('disconnected', {});
      this.scheduleReconnect();
    };

    this.ws.onerror = (err) => {
      console.error('[gateway] WebSocket error:', err);
    };
  }

  private handleMessage(msg: any): void {
    if (msg.type === 'event') {
      if (msg.event === 'connect.challenge') {
        this.sendConnect();
      } else {
        this.emit(msg.event, msg.payload);
      }
    } else if (msg.type === 'res') {
      const cb = this.pendingRpc.get(msg.id);
      if (cb) {
        this.pendingRpc.delete(msg.id);
        if (msg.ok) {
          cb(null, msg.payload);
        } else {
          cb(msg.error?.message || 'RPC failed', null);
        }
      }
    }
  }

  private sendConnect(): void {
    const id = this.nextId();
    this.send({
      type: 'req',
      id,
      method: 'connect',
      params: {
        minProtocol: 3,
        maxProtocol: 3,
        client: {
          id: 'webchat-ui',
          version: '1.0.0',
          platform: navigator.platform || 'web',
          mode: 'webchat',
        },
        role: 'operator',
        scopes: ['operator.read'],
        caps: ['tool-events'],
        commands: [],
        permissions: {},
        auth: { token: this.token },
        locale: 'es-CO',
        userAgent: 'pixel-agents/1.0.0',
      },
    });

    this.pendingRpc.set(id, (err, payload) => {
      if (err) {
        console.error('[gateway] Connect failed:', err);
        return;
      }
      console.log('[gateway] Connected!');
      this.connected = true;
      this.emit('connected', payload);
      this.startHealthPoll();
    });
  }

  async callHealth(): Promise<any> {
    return this.call('health');
  }

  async call(method: string, params: any = {}): Promise<any> {
    return new Promise((resolve, reject) => {
      const id = this.nextId();
      this.send({ type: 'req', id, method, params });
      this.pendingRpc.set(id, (err, payload) => {
        if (err) reject(new Error(err));
        else resolve(payload);
      });
      setTimeout(() => {
        if (this.pendingRpc.has(id)) {
          this.pendingRpc.delete(id);
          reject(new Error(`RPC timeout: ${method}`));
        }
      }, 10000);
    });
  }

  on(event: string, handler: EventHandler): void {
    const handlers = this.eventHandlers.get(event) || [];
    handlers.push(handler);
    this.eventHandlers.set(event, handlers);
  }

  private emit(event: string, payload: any): void {
    const handlers = this.eventHandlers.get(event) || [];
    for (const h of handlers) {
      try { h(payload); } catch (e) {
        console.error(`[gateway] Event handler error (${event}):`, e);
      }
    }
    const wildcardHandlers = this.eventHandlers.get('*') || [];
    for (const h of wildcardHandlers) {
      try { h({ event, payload }); } catch (e) {
        console.error(`[gateway] Wildcard handler error:`, e);
      }
    }
  }

  private send(msg: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private nextId(): string {
    return `pa-${++this.rpcId}`;
  }

  private startHealthPoll(): void {
    this.stopHealthPoll();
    // Poll health every 15 seconds
    this.healthPollTimer = window.setInterval(() => {
      this.callHealth()
        .then(data => this.emit('health.update', data))
        .catch(() => {});
    }, 15000);
  }

  private stopHealthPoll(): void {
    if (this.healthPollTimer) {
      clearInterval(this.healthPollTimer);
      this.healthPollTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      console.log('[gateway] Reconnecting...');
      this.connect();
    }, 3000);
  }

  get isConnected(): boolean {
    return this.connected;
  }
}
