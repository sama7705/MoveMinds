import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandmarkFeed, type TrackingFrame } from '../gesture/LandmarkFeed';
import { GestureSocket } from './GestureSocket';
import { LandmarkStreamer } from './LandmarkStreamer';
import { compactFrame, parseServerMessage, type CompactFrame } from './protocol';

/** Minimal in-memory WebSocket double: records sends, lets tests drive open/message/close. */
class FakeSocket {
  static instances: FakeSocket[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readyState = 0;
  bufferedAmount = 0;
  sent: Record<string, unknown>[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code = 1000) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  // test helpers
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  reply(msg: object) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  welcome(sessionId: string) {
    this.reply({ type: 'welcome', sessionId, protocol: 1, heartbeatMs: 5000, idleTimeoutMs: 20000, maxFramesPerMessage: 30, classifiers: [] });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  ofType(type: string) {
    return this.sent.filter((m) => m.type === type);
  }
}

const SID = 'session-test-01';
const latest = () => FakeSocket.instances[FakeSocket.instances.length - 1];
const make = (opts = {}) =>
  new GestureSocket({ url: 'ws://test/ws/gestures', sessionId: SID, context: { categoryId: 'math' }, WebSocketImpl: FakeSocket as unknown as typeof WebSocket, ...opts });
const frames = (n: number): CompactFrame[] => Array.from({ length: n }, (_, i) => ({ t: i }));

beforeEach(() => {
  FakeSocket.instances = [];
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5); // no jitter: delays are exact
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('GestureSocket handshake and messages', () => {
  it('sends hello with the session id on open and becomes open after welcome', () => {
    const s = make();
    const statuses: string[] = [];
    s.onStatus((st) => statuses.push(st));
    s.connect();
    expect(s.status).toBe('connecting');
    latest().open();
    expect(latest().sent[0]).toEqual({ type: 'hello', sessionId: SID, protocol: 1, context: { categoryId: 'math' } });
    expect(s.status).toBe('connecting'); // not open until the server agrees
    latest().welcome(SID);
    expect(statuses).toEqual(['connecting', 'open']);
  });

  it('sends frame batches with increasing seq, split at 30 frames, and counts acks', () => {
    const s = make();
    s.connect();
    latest().open();
    latest().welcome(SID);
    expect(s.sendFrames(frames(45))).toBe(true);
    const sent = latest().ofType('frames') as { seq: number; frames: unknown[]; sessionId: string }[];
    expect(sent.map((m) => [m.seq, m.frames.length, m.sessionId])).toEqual([[0, 30, SID], [1, 15, SID]]);
    latest().reply({ type: 'ack', sessionId: SID, seq: 0, received: 30 });
    expect(s.stats).toMatchObject({ framesSent: 45, framesAcked: 30 });
  });

  it('drops frames (never queues them) while not open or when the send buffer is backed up', () => {
    const s = make();
    expect(s.sendFrames(frames(5))).toBe(false);
    s.connect();
    latest().open();
    latest().welcome(SID);
    latest().bufferedAmount = 1e6;
    expect(s.sendFrames(frames(3))).toBe(false);
    expect(s.stats.framesDropped).toBe(8);
    expect(latest().ofType('frames')).toHaveLength(0);
  });

  it('holds app events until the session is welcomed, then sends them in order', () => {
    const s = make();
    s.connect();
    s.sendEvent('question.shown', { questionId: 'm1' });
    latest().open();
    s.sendEvent('answer', { isCorrect: true });
    expect(latest().ofType('event')).toHaveLength(0);
    latest().welcome(SID);
    expect(latest().ofType('event').map((m) => m.name)).toEqual(['question.shown', 'answer']);
    s.close();
    expect(s.sendEvent('late')).toBe(false);
  });

  it('delivers gesture events and ignores messages for other sessions', () => {
    const s = make();
    const got: string[] = [];
    s.onMessage((m) => m.type === 'gesture' && got.push(m.name));
    s.connect();
    latest().open();
    latest().welcome(SID);
    const ev = { type: 'gesture', name: 'wave_right', score: 0.8, classifier: 'dollarpy', t: 1, details: { side: 'right' } };
    latest().reply({ ...ev, sessionId: 'someone-else' });
    latest().reply({ ...ev, sessionId: SID });
    expect(got).toEqual(['wave_right']);
  });

  it('survives malformed server messages and records server errors', () => {
    const s = make();
    s.connect();
    latest().open();
    expect(() => latest().onmessage?.({ data: 'not json' })).not.toThrow();
    latest().reply({ type: 'error', code: 'invalid_message', message: 'bad' });
    expect(s.stats.errors).toBe(2);
    expect(s.stats.lastError).toContain('invalid_message');
  });
});

describe('GestureSocket reconnection and heartbeat', () => {
  it('reconnects with exponential backoff and the same session id', () => {
    const s = make({ backoffBaseMs: 1000, backoffMaxMs: 4000 });
    s.connect();
    latest().drop(); // backend not running
    expect(s.status).toBe('reconnecting');
    vi.advanceTimersByTime(999);
    expect(FakeSocket.instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.instances).toHaveLength(2); // after 1 s
    latest().drop();
    vi.advanceTimersByTime(2000);
    expect(FakeSocket.instances).toHaveLength(3); // after 2 s
    latest().drop();
    vi.advanceTimersByTime(4000);
    latest().drop();
    vi.advanceTimersByTime(4000); // capped at 4 s
    expect(FakeSocket.instances).toHaveLength(5);
    latest().open();
    expect(latest().sent[0]).toMatchObject({ type: 'hello', sessionId: SID });
    latest().welcome(SID);
    expect(s.status).toBe('open');
    // A successful welcome resets the backoff.
    latest().drop();
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.instances).toHaveLength(6);
  });

  it('retries when a failed attempt reports only `error` (no `close`), or never opens', () => {
    const s = make({ backoffBaseMs: 100, connectTimeoutMs: 3000 });
    s.connect();
    latest().readyState = 3;
    latest().onerror?.(); // Node's WebSocket does this for a refused connection
    vi.advanceTimersByTime(100);
    expect(FakeSocket.instances).toHaveLength(2);
    vi.advanceTimersByTime(3000); // second attempt hangs: timed out and retried
    vi.advanceTimersByTime(200);
    expect(FakeSocket.instances).toHaveLength(3);
    expect(s.stats.lastError).toContain('timed out');
    s.close();
  });

  it('does not retry after close() or a fatal close code', () => {
    const a = make();
    a.connect();
    a.close();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(a.status).toBe('closed');

    const b = make();
    b.connect();
    latest().open();
    latest().drop(4003); // origin rejected
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.instances).toHaveLength(2);
    expect(b.status).toBe('closed');
  });

  it('pings on the heartbeat, measures rtt, and reconnects when the server goes silent', () => {
    vi.setSystemTime(0);
    const s = make({ heartbeatMs: 1000, silenceTimeoutMs: 3500 });
    s.connect();
    latest().open();
    latest().welcome(SID);
    vi.advanceTimersByTime(1000);
    const ping = latest().ofType('ping')[0] as { t: number };
    expect(ping).toBeTruthy();
    latest().reply({ type: 'pong', t: ping.t, serverTime: 1 });
    expect(s.stats.rttMs).not.toBeNull();
    vi.advanceTimersByTime(4000); // no replies for > 3.5 s
    expect(s.status).toBe('reconnecting');
    expect(s.stats.lastError).toContain('stopped responding');
  });
});

describe('protocol helpers', () => {
  const frame: TrackingFrame = {
    t: 1234.567,
    video: { width: 640, height: 480 },
    mirrored: true,
    hand: { landmarks: Array.from({ length: 21 }, () => ({ x: 0.123456, y: 0.5, z: -0.01 })), pose: 'open' },
    body: { landmarks: Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.25, z: 0, visibility: 1.2 })), tracked: true, fresh: true },
  };

  it('compacts frames to rounded number arrays with no video data', () => {
    const c = compactFrame(frame);
    expect(c.t).toBe(1235);
    expect(c.hand).toHaveLength(21);
    expect(c.hand![0]).toEqual([0.1235, 0.5, -0.01]);
    expect(c.body).toHaveLength(33);
    expect(c.body![0][3]).toBe(1); // visibility clamped to the schema range
    expect(c).toMatchObject({ pose: 'open', bodyFresh: true });
    expect(Object.keys(c).sort()).toEqual(['body', 'bodyFresh', 'hand', 'pose', 't']);
    expect(JSON.stringify(c).length).toBeLessThan(2500);
  });

  it('rejects unknown or malformed server messages', () => {
    expect(parseServerMessage('{"type":"pong","t":1,"serverTime":2}')).toMatchObject({ type: 'pong' });
    expect(parseServerMessage('{"type":"surprise"}')).toBeNull();
    expect(parseServerMessage('nope')).toBeNull();
    expect(parseServerMessage(new ArrayBuffer(2))).toBeNull();
  });
});

describe('LandmarkStreamer', () => {
  const tf = (t: number, opts: Partial<TrackingFrame> = {}): TrackingFrame => ({
    t,
    video: { width: 640, height: 480 },
    mirrored: true,
    hand: { landmarks: [{ x: 0.5, y: 0.5, z: 0 }], pose: 'point' },
    body: null,
    ...opts,
  });

  it('samples ~15 fps, skips empty frames, and sends batches on a timer', () => {
    const feed = new LandmarkFeed();
    const batches: CompactFrame[][] = [];
    const streamer = new LandmarkStreamer(feed, (f) => (batches.push(f), true), { sampleMs: 66, flushMs: 200 });
    streamer.start();
    for (let i = 0; i < 30; i++) feed.publish(tf(i * 33.3)); // 30 fps for ~1 s
    feed.publish(tf(1000, { hand: null, body: null })); // nothing tracked: not sent
    vi.advanceTimersByTime(200);
    expect(batches).toHaveLength(1);
    expect(batches[0].length).toBeGreaterThanOrEqual(14);
    expect(batches[0].length).toBeLessThanOrEqual(16);
    vi.advanceTimersByTime(1000);
    expect(batches).toHaveLength(1); // no empty batches
    streamer.stop();
  });

  it('keeps every fresh body sample and drops (does not re-send) failed batches', () => {
    const feed = new LandmarkFeed();
    let calls = 0;
    const sizes: number[] = [];
    const streamer = new LandmarkStreamer(feed, (f) => (calls++, sizes.push(f.length), false), { sampleMs: 66, flushMs: 200 });
    streamer.start();
    const body = { landmarks: [], tracked: true, fresh: true };
    feed.publish(tf(0));
    feed.publish(tf(10, { body })); // within 66 ms, but a fresh body sample
    vi.advanceTimersByTime(200);
    vi.advanceTimersByTime(200);
    expect(calls).toBe(1);
    expect(sizes).toEqual([2]);
    streamer.stop();
  });
});
