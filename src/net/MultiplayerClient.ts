import type {
  MultiplayerConnectionStatus,
  NetAtmosphereState,
  NetChatMessage,
  NetPlayerEventData,
  NetPlayerEventKind,
  NetPlayerState,
  NetTrafficCarTuple,
  NetWorldState,
  ServerMessage,
} from './MultiplayerTypes';

export interface MultiplayerClientHooks {
  onStatusChange?: (status: MultiplayerConnectionStatus, room: string) => void;
  onWelcome?: (
    selfId: string,
    room: string,
    peers: readonly NetPlayerState[],
    count: number,
    isHost: boolean,
    worldState?: NetWorldState
  ) => void;
  onHostChange?: (isHost: boolean) => void;
  onRoomCount?: (count: number) => void;
  onPeerState?: (state: NetPlayerState) => void;
  onTrafficSnapshot?: (cars: readonly NetTrafficCarTuple[]) => void;
  onAtmosphereSync?: (atmo: NetAtmosphereState) => void;
  onChatMessage?: (msg: NetChatMessage) => void;
  onPeerLeave?: (peerId: string, count?: number) => void;
  onPeerEvent?: (peerId: string, kind: NetPlayerEventKind, data?: NetPlayerEventData) => void;
}

const RECONNECT_DELAY_MS = 4000;
const MAX_SEND_BUFFER_BYTES = 8 * 1024;
const PING_INTERVAL_MS = 1500;

export interface MultiplayerDiagnostics {
  pingMs: number;
  jitterMs: number;
  rxHz: number;
}

/**
 * Lightweight WebSocket client for PALM CITY '86 prototype multiplayer.
 * Connects automatically to `/ws-mp` on the active origin (works over both ws:// on desktop
 * and wss:// on Quest 3 `npm run dev:vr`) and degrades silently when no relay is present.
 */
export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: MultiplayerConnectionStatus = 'offline';
  private selfId: string | null = null;
  private readonly room: string;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private disposed = false;

  // Live RTT / Jitter / RX packet rate diagnostics
  private pingMs = 0;
  private jitterMs = 0;
  private lastRttMs = -1;
  private rxCountWindow = 0;
  private rxWindowStartMs = 0;
  private rxHz = 0;

  constructor(private readonly hooks: MultiplayerClientHooks) {
    const params = new URLSearchParams(window.location.search);
    const requestedRoom = (params.get('room') ?? 'palm86')
      .trim()
      .slice(0, 24)
      .replace(/[^a-zA-Z0-9_-]/g, '');
    this.room = requestedRoom.length > 0 ? requestedRoom : 'palm86';
  }

  public getStatus(): MultiplayerConnectionStatus {
    return this.status;
  }

  public getRoom(): string {
    return this.room;
  }

  public getSelfId(): string | null {
    return this.selfId;
  }

  public getDiagnostics(): MultiplayerDiagnostics {
    return {
      pingMs: Math.round(this.pingMs),
      jitterMs: Math.round(this.jitterMs),
      rxHz: Math.round(this.rxHz),
    };
  }

  public connect(): void {
    if (this.disposed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    if (!host) {
      this.setStatus('offline');
      return;
    }

    const url = `${protocol}//${host}/ws-mp?room=${encodeURIComponent(this.room)}`;
    this.setStatus('connecting');

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.setStatus('offline');
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.addEventListener('open', () => {
      if (this.disposed || this.ws !== socket) {
        socket.close();
        return;
      }
      this.setStatus('connected');
      this.startPingLoop();
    });

    socket.addEventListener('message', (ev) => {
      if (this.disposed || typeof ev.data !== 'string') return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data) as ServerMessage;
      } catch {
        return;
      }
      this.handleMessage(msg);
    });

    socket.addEventListener('close', () => {
      if (this.ws === socket) {
        this.ws = null;
      }
      this.selfId = null;
      this.stopPingLoop();
      if (!this.disposed) {
        this.setStatus('offline');
        this.scheduleReconnect();
      }
    });

    socket.addEventListener('error', () => {
      // Close handler will transition state & schedule reconnect
    });
  }

  public sendState(state: Omit<NetPlayerState, 'id'>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    // Drop stale snapshot if local WebSocket send queue is backed up (prevents Wi-Fi lag buildup)
    if (this.ws.bufferedAmount > MAX_SEND_BUFFER_BYTES) return;
    try {
      this.ws.send(JSON.stringify({ type: 'state', state }));
    } catch {
      // Ignore transient send errors
    }
  }

  public sendTrafficSnapshot(cars: readonly NetTrafficCarTuple[]): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.ws.bufferedAmount > MAX_SEND_BUFFER_BYTES) return;
    try {
      this.ws.send(JSON.stringify({ type: 'traffic', cars }));
    } catch {
      // Ignore transient send errors
    }
  }

  public sendAtmosphere(atmo: NetAtmosphereState): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ type: 'atmo', atmo }));
    } catch {
      // Ignore transient send errors
    }
  }

  public sendEvent(kind: NetPlayerEventKind, data?: NetPlayerEventData): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(data ? { type: 'event', kind, data } : { type: 'event', kind }));
    } catch {
      // Ignore transient send errors
    }
  }

  public sendChat(name: string, text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const clean = text.trim().slice(0, 160);
    if (!clean) return;
    try {
      this.ws.send(JSON.stringify({ type: 'chat', name, text: clean }));
    } catch {
      // Ignore transient send errors
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopPingLoop();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private setStatus(next: MultiplayerConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.hooks.onStatusChange?.(next, this.room);
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, RECONNECT_DELAY_MS);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.lastRttMs = -1;
    this.rxCountWindow = 0;
    this.rxWindowStartMs = performance.now();
    this.sendPing();
    this.pingTimer = window.setInterval(() => {
      this.sendPing();
    }, PING_INTERVAL_MS);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.pingMs = 0;
    this.jitterMs = 0;
    this.rxHz = 0;
  }

  private sendPing(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ type: 'ping', t: performance.now() }));
    } catch {
      // ignore
    }
  }

  private handleMessage(msg: ServerMessage): void {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'pong' && typeof msg.t === 'number') {
      const rtt = Math.max(0, performance.now() - msg.t);
      if (this.lastRttMs < 0) {
        this.pingMs = rtt;
        this.jitterMs = 0;
      } else {
        const diff = Math.abs(rtt - this.lastRttMs);
        this.pingMs = this.pingMs * 0.75 + rtt * 0.25;
        this.jitterMs = this.jitterMs * 0.75 + diff * 0.25;
      }
      this.lastRttMs = rtt;
      return;
    }
    if (msg.type === 'welcome') {
      this.selfId = msg.id;
      const peers = Array.isArray(msg.peers) ? msg.peers : [];
      const count = typeof msg.count === 'number' ? msg.count : peers.length + 1;
      const isHost = Boolean(msg.isHost);
      console.info(
        `[MP] Verbunden (ID: ${msg.id}, Raum: "${msg.room}", ${isHost ? 'HOST' : 'Gast'}, Spieler: ${count})`
      );
      this.hooks.onWelcome?.(msg.id, msg.room, peers, count, isHost, msg.worldState);
    } else if (msg.type === 'host') {
      this.hooks.onHostChange?.(Boolean(msg.isHost));
    } else if (msg.type === 'room_info' && typeof msg.count === 'number') {
      this.hooks.onRoomCount?.(msg.count);
    } else if (msg.type === 'state' && msg.state) {
      if (msg.state.id && msg.state.id !== this.selfId) {
        const now = performance.now();
        this.rxCountWindow++;
        const elapsed = now - this.rxWindowStartMs;
        if (elapsed >= 1000) {
          this.rxHz = (this.rxCountWindow * 1000) / elapsed;
          this.rxCountWindow = 0;
          this.rxWindowStartMs = now;
        }
        this.hooks.onPeerState?.(msg.state);
      }
    } else if (msg.type === 'traffic' && Array.isArray(msg.cars)) {
      this.hooks.onTrafficSnapshot?.(msg.cars);
    } else if (msg.type === 'atmo' && msg.atmo) {
      this.hooks.onAtmosphereSync?.(msg.atmo);
    } else if (msg.type === 'chat' && typeof msg.text === 'string') {
      this.hooks.onChatMessage?.({
        id: msg.id,
        name: msg.name,
        text: msg.text,
      });
    } else if (msg.type === 'leave' && typeof msg.id === 'string') {
      this.hooks.onPeerLeave?.(msg.id, msg.count);
    } else if (msg.type === 'event' && typeof msg.id === 'string') {
      this.hooks.onPeerEvent?.(msg.id, msg.kind, msg.data);
    }
  }
}
