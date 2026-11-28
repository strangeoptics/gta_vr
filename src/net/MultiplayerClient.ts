import type {
  MultiplayerConnectionStatus,
  NetPlayerEventKind,
  NetPlayerState,
  ServerMessage,
} from './MultiplayerTypes';

export interface MultiplayerClientHooks {
  onStatusChange?: (status: MultiplayerConnectionStatus, room: string) => void;
  onWelcome?: (selfId: string, room: string, peers: readonly NetPlayerState[], count: number) => void;
  onRoomCount?: (count: number) => void;
  onPeerState?: (state: NetPlayerState) => void;
  onPeerLeave?: (peerId: string, count?: number) => void;
  onPeerEvent?: (peerId: string, kind: NetPlayerEventKind) => void;
}

const RECONNECT_DELAY_MS = 4000;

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
  private disposed = false;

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
    try {
      this.ws.send(JSON.stringify({ type: 'state', state }));
    } catch {
      // Ignore transient send errors
    }
  }

  public sendEvent(kind: NetPlayerEventKind): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ type: 'event', kind }));
    } catch {
      // Ignore transient send errors
    }
  }

  public dispose(): void {
    this.disposed = true;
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

  private handleMessage(msg: ServerMessage): void {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'welcome') {
      this.selfId = msg.id;
      const peers = Array.isArray(msg.peers) ? msg.peers : [];
      const count = typeof msg.count === 'number' ? msg.count : peers.length + 1;
      console.info(`[MP] Verbunden (ID: ${msg.id}, Raum: "${msg.room}", Spieler: ${count})`);
      this.hooks.onWelcome?.(msg.id, msg.room, peers, count);
    } else if (msg.type === 'room_info' && typeof msg.count === 'number') {
      this.hooks.onRoomCount?.(msg.count);
    } else if (msg.type === 'state' && msg.state) {
      if (msg.state.id && msg.state.id !== this.selfId) {
        this.hooks.onPeerState?.(msg.state);
      }
    } else if (msg.type === 'leave' && typeof msg.id === 'string') {
      this.hooks.onPeerLeave?.(msg.id, msg.count);
    } else if (msg.type === 'event' && typeof msg.id === 'string') {
      this.hooks.onPeerEvent?.(msg.id, msg.kind);
    }
  }
}
