import {
  MAX_FRAMES_PER_MESSAGE,
  PROTOCOL_VERSION,
  parseServerMessage,
  type ClientMessage,
  type CompactFrame,
  type EventData,
  type ServerMessage,
} from './protocol';

/**
 * idle         – not started
 * connecting   – first connection attempt in progress
 * open         – connected and welcomed by the server
 * reconnecting – connection dropped (or never came up); waiting to retry with backoff
 * closed       – stopped by the app (session ended) or by a fatal server error
 */
export type SocketStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface SocketStats {
  framesSent: number;
  framesAcked: number;
  /** Frames dropped instead of sent (socket not open, or the send buffer was backed up). */
  framesDropped: number;
  reconnects: number;
  errors: number;
  lastError: string | null;
  rttMs: number | null;
}

export interface GestureSocketOptions {
  url: string;
  sessionId: string;
  context?: Record<string, string>;
  /** Injected in tests. */
  WebSocketImpl?: typeof WebSocket;
  heartbeatMs?: number;
  /** Reconnect if nothing arrives from the server for this long. */
  silenceTimeoutMs?: number;
  backoffBaseMs?: number;
  backoffMaxMs?: number;
  /** Skip sending frames while this many bytes are still queued in the browser. */
  maxBufferedBytes?: number;
  /** Give up on a connection attempt that has not opened after this long. */
  connectTimeoutMs?: number;
}

const MAX_PENDING_EVENTS = 20;

/** Close codes after which retrying cannot help (see backend/app/realtime.py). */
const FATAL_CLOSE_CODES = new Set([4002, 4003]);

/**
 * One gesture session over WebSocket: hello/welcome handshake, heartbeat, exponential-backoff
 * reconnection (same session id), and fire-and-forget frame batches. It never queues frames
 * while disconnected — stale landmarks are useless, so they are dropped and counted instead.
 * App events are rare and meaningful, so a few are held until the server welcomes the session.
 * Nothing here blocks: sends are a single JSON.stringify of a small batch.
 */
export class GestureSocket {
  status: SocketStatus = 'idle';
  readonly stats: SocketStats = { framesSent: 0, framesAcked: 0, framesDropped: 0, reconnects: 0, errors: 0, lastError: null, rttMs: null };

  private ws: WebSocket | null = null;
  private seq = 0;
  private attempt = 0;
  private stopped = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private connectTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  private lastHeard = 0;
  private pendingEvents: ClientMessage[] = [];
  private listeners = new Set<(msg: ServerMessage) => void>();
  private statusListeners = new Set<(status: SocketStatus) => void>();
  private readonly opt: Required<Omit<GestureSocketOptions, 'context' | 'WebSocketImpl'>> & {
    context: Record<string, string>;
    WebSocketImpl: typeof WebSocket;
  };

  constructor(options: GestureSocketOptions) {
    this.opt = {
      context: {},
      WebSocketImpl: globalThis.WebSocket,
      heartbeatMs: 5000,
      silenceTimeoutMs: 15000,
      backoffBaseMs: 1000,
      backoffMaxMs: 8000,
      maxBufferedBytes: 64 * 1024,
      connectTimeoutMs: 8000,
      ...options,
    };
  }

  get sessionId() {
    return this.opt.sessionId;
  }

  connect() {
    if (this.ws || this.stopped) return;
    this.setStatus(this.attempt === 0 ? 'connecting' : 'reconnecting');
    let ws: WebSocket;
    try {
      ws = new this.opt.WebSocketImpl(this.opt.url);
    } catch (err) {
      this.noteError(`connect failed: ${String(err)}`);
      this.scheduleRetry();
      return;
    }
    this.ws = ws;
    this.connectTimer = setTimeout(() => {
      this.noteError('connection attempt timed out');
      this.closed(ws, 4000);
      ws.close();
    }, this.opt.connectTimeoutMs);
    ws.onopen = () => {
      clearTimeout(this.connectTimer);
      this.lastHeard = Date.now();
      this.raw({ type: 'hello', sessionId: this.opt.sessionId, protocol: PROTOCOL_VERSION, context: this.opt.context });
      this.startHeartbeat();
    };
    ws.onmessage = (e: MessageEvent) => this.handle(e.data);
    ws.onerror = () => {
      this.noteError('socket error');
      // Some WebSocket implementations report a failed connection with `error` only, no `close`.
      if (ws.readyState === 3 /* CLOSED */) this.closed(ws, 1006);
    };
    ws.onclose = (e: CloseEvent) => this.closed(ws, e.code);
  }

  /** Runs once per socket, whichever of close / error / timeout notices first. */
  private closed(ws: WebSocket, code: number) {
    if (this.ws !== ws) return;
    this.ws = null;
    clearTimeout(this.connectTimer);
    this.stopHeartbeat();
    if (FATAL_CLOSE_CODES.has(code)) {
      this.noteError(`server closed the connection (code ${code})`);
      this.stopped = true;
      this.setStatus('closed');
    } else if (!this.stopped) {
      this.scheduleRetry();
    }
  }

  /** Ends the session for good (no reconnection). */
  close() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearTimeout(this.connectTimer);
    this.stopHeartbeat();
    const ws = this.ws;
    this.ws = null;
    if (ws && (ws.readyState === ws.CONNECTING || ws.readyState === ws.OPEN)) ws.close(1000, 'session ended');
    this.setStatus('closed');
  }

  /** Sends one batch; returns false (and counts the frames as dropped) when it cannot be sent now. */
  sendFrames(frames: CompactFrame[]): boolean {
    if (!frames.length) return true;
    const ws = this.ws;
    if (this.status !== 'open' || !ws || ws.bufferedAmount > this.opt.maxBufferedBytes) {
      this.stats.framesDropped += frames.length;
      return false;
    }
    for (let i = 0; i < frames.length; i += MAX_FRAMES_PER_MESSAGE) {
      const batch = frames.slice(i, i + MAX_FRAMES_PER_MESSAGE);
      this.raw({ type: 'frames', sessionId: this.opt.sessionId, seq: this.seq++, frames: batch });
      this.stats.framesSent += batch.length;
    }
    return true;
  }

  /** Sends now, or holds the event (up to MAX_PENDING_EVENTS, oldest dropped) until the session is open. */
  sendEvent(name: string, data: EventData = {}): boolean {
    if (this.stopped) return false;
    const msg: ClientMessage = { type: 'event', sessionId: this.opt.sessionId, name, t: Math.round(performance.now()), data };
    if (this.status === 'open') return this.raw(msg);
    this.pendingEvents.push(msg);
    if (this.pendingEvents.length > MAX_PENDING_EVENTS) this.pendingEvents.shift();
    return false;
  }

  /** Server messages (welcome, ack, pong, error, gesture). Returns an unsubscribe function. */
  onMessage(listener: (msg: ServerMessage) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onStatus(listener: (status: SocketStatus) => void) {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  private handle(data: unknown) {
    const msg = parseServerMessage(data);
    if (!msg) {
      this.noteError('unreadable message from server');
      return;
    }
    this.lastHeard = Date.now();
    // Ignore anything addressed to another session (e.g. a late reply after a session switch).
    if ('sessionId' in msg && msg.sessionId !== this.opt.sessionId) return;
    switch (msg.type) {
      case 'welcome':
        this.attempt = 0;
        this.setStatus('open');
        this.pendingEvents.splice(0).forEach((m) => this.raw(m));
        break;
      case 'ack':
        if (msg.received) this.stats.framesAcked += msg.received;
        break;
      case 'pong':
        this.stats.rttMs = Math.round(performance.now() - msg.t);
        break;
      case 'error':
        this.noteError(`${msg.code}: ${msg.message}`);
        break;
    }
    this.listeners.forEach((l) => l(msg));
  }

  private raw(msg: ClientMessage): boolean {
    const ws = this.ws;
    if (!ws || ws.readyState !== ws.OPEN) return false;
    ws.send(JSON.stringify(msg));
    return true;
  }

  private scheduleRetry() {
    if (this.stopped) return;
    this.setStatus('reconnecting');
    const delay = Math.min(this.opt.backoffMaxMs, this.opt.backoffBaseMs * 2 ** this.attempt);
    this.attempt++;
    this.stats.reconnects++;
    // ±20% jitter so many clients do not reconnect in lockstep.
    this.retryTimer = setTimeout(() => this.connect(), delay * (0.8 + Math.random() * 0.4));
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (Date.now() - this.lastHeard > this.opt.silenceTimeoutMs) {
        // Half-open connection: drop it and let onclose schedule a reconnect.
        this.noteError('server stopped responding');
        this.ws?.close(4000, 'heartbeat lost');
        return;
      }
      this.raw({ type: 'ping', t: performance.now() });
    }, this.opt.heartbeatMs);
  }

  private stopHeartbeat() {
    clearInterval(this.heartbeatTimer);
  }

  private noteError(message: string) {
    this.stats.errors++;
    this.stats.lastError = message;
  }

  private setStatus(status: SocketStatus) {
    if (this.status === status) return;
    this.status = status;
    this.statusListeners.forEach((l) => l(status));
  }
}
