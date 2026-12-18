// End-to-end: the real frontend GestureSocket talking to the real FastAPI backend (uvicorn),
// over a real WebSocket. Skipped automatically when Python/uvicorn are not available.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GestureSocket } from './GestureSocket';
import type { CompactFrame, ServerMessage } from './protocol';

const PORT = 8765;
const BACKEND = resolve(__dirname, '../../../backend');
const URL = `ws://127.0.0.1:${PORT}/ws/gestures`;
const python = process.env.PYTHON ?? 'python';
const hasBackend =
  typeof WebSocket !== 'undefined' && spawnSync(python, ['-c', 'import fastapi, uvicorn'], { cwd: BACKEND }).status === 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let server: ChildProcess | null = null;

function startServer() {
  server = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--port', String(PORT), '--log-level', 'warning'], { cwd: BACKEND });
}
async function waitForHealth(up = true, timeoutMs = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const ok = await fetch(`http://127.0.0.1:${PORT}/api/health`).then((r) => r.ok, () => false);
    if (ok === up) return;
    await sleep(150);
  }
  throw new Error(`backend did not become ${up ? 'healthy' : 'unreachable'}`);
}
async function stopServer() {
  if (!server) return;
  server.kill();
  server = null;
  await waitForHealth(false);
}
async function until(cond: () => boolean, timeoutMs = 5000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeoutMs) throw new Error('timed out');
    await sleep(20);
  }
}

const raisedBody = (): [number, number, number, number][] => {
  const pts = Array.from({ length: 33 }, () => [0.5, 0.5, 0, 0.95] as [number, number, number, number]);
  pts[12] = [0.4, 0.45, 0, 0.95]; // right shoulder
  pts[16] = [0.35, 0.2, 0, 0.95]; // right wrist above it
  return pts;
};

describe.skipIf(!hasBackend)('GestureSocket ↔ FastAPI /ws/gestures (live)', () => {
  beforeAll(async () => {
    startServer();
    await waitForHealth();
  }, 20000);
  afterAll(async () => {
    server?.kill();
  });

  it('handshakes, streams landmark frames, receives acks and a gesture event', async () => {
    const socket = new GestureSocket({ url: URL, sessionId: 'e2e-session-0001', context: { categoryId: 'math' } });
    const messages: ServerMessage[] = [];
    socket.onMessage((m) => messages.push(m));
    socket.connect();
    await until(() => socket.status === 'open');

    const status = await fetch(`http://127.0.0.1:${PORT}/api/realtime`).then((r) => r.json());
    expect(status.sessions).toContainEqual(expect.objectContaining({ sessionId: 'e2e-session-0001', context: { categoryId: 'math' } }));

    const frames: CompactFrame[] = Array.from({ length: 4 }, (_, i) => ({
      t: i * 66,
      hand: Array.from({ length: 21 }, () => [0.5, 0.4, 0] as [number, number, number]),
      pose: 'point',
      body: raisedBody(),
      bodyFresh: true,
    }));
    expect(socket.sendFrames(frames)).toBe(true);
    await until(() => messages.some((m) => m.type === 'gesture'));
    expect(socket.stats.framesAcked).toBe(4);
    const gesture = messages.find((m) => m.type === 'gesture');
    expect(gesture).toMatchObject({ name: 'raise_hand', sessionId: 'e2e-session-0001', details: { side: 'right' } });

    socket.sendEvent('answer', { questionId: 'm1', isCorrect: true });
    await until(() => messages.some((m) => m.type === 'ack' && m.event === 'answer'));
    socket.close();
  });

  it('classifies a streamed wave trajectory with DollarPy and returns wave_right + a movement report', async () => {
    // SYNTHETIC trajectory: right wrist (image left) waving side to side above the shoulder,
    // 600 ms still, 1 s of waving (2 cycles), 600 ms still, at 15 Hz; shoulders at y 0.45, width 0.2.
    const body = (wx: number, wy: number) => {
      const pts = Array.from({ length: 33 }, () => [0.5, 0.25, 0, 0.95] as [number, number, number, number]);
      pts[11] = [0.6, 0.45, 0, 0.95];
      pts[12] = [0.4, 0.45, 0, 0.95];
      pts[15] = [0.62, 0.77, 0, 0.95];
      pts[16] = [wx, wy, 0, 0.95];
      return pts;
    };
    const frames: CompactFrame[] = [];
    for (let t = 0; t <= 2200; t += 66.7) {
      const u = Math.min(Math.max((t - 600) / 1000, 0), 1);
      const s = Math.sin(2 * Math.PI * 2 * u);
      frames.push({ t: 1000 + t, body: body(0.3 + 0.09 * s, 0.29 + 0.03 * s * s), bodyFresh: true });
    }
    const socket = new GestureSocket({ url: URL, sessionId: 'e2e-session-0004' });
    const messages: ServerMessage[] = [];
    socket.onMessage((m) => messages.push(m));
    socket.connect();
    await until(() => socket.status === 'open');
    expect(socket.sendFrames(frames)).toBe(true);
    await until(() => messages.some((m) => m.type === 'movement'), 8000);
    socket.close();
    const gestures = messages.filter((m) => m.type === 'gesture' && m.classifier === 'dollarpy');
    expect(gestures).toHaveLength(1);
    expect(gestures[0]).toMatchObject({ name: 'wave_right', sessionId: 'e2e-session-0004', details: { side: 'right', templateClass: expect.stringMatching(/^(wave|line_h)$/) } });
    const movement = messages.find((m) => m.type === 'movement');
    expect(movement).toMatchObject({ result: 'recognized', gesture: 'wave_right', label: expect.stringMatching(/^(wave|line_h)$/) });
  });

  it('reports malformed frames as errors without dropping the connection', async () => {
    const socket = new GestureSocket({ url: URL, sessionId: 'e2e-session-0002' });
    const errors: string[] = [];
    socket.onMessage((m) => m.type === 'error' && errors.push(m.code));
    socket.connect();
    await until(() => socket.status === 'open');
    socket.sendFrames([{ t: 1, hand: [[0.5, 0.5, 0]] }]); // 1 point instead of 21
    await until(() => errors.length > 0);
    expect(errors).toEqual(['invalid_message']);
    expect(socket.status).toBe('open');
    socket.close();
  });

  it('reconnects with the same session after the backend restarts', async () => {
    const socket = new GestureSocket({ url: URL, sessionId: 'e2e-session-0003', backoffBaseMs: 200, backoffMaxMs: 500 });
    socket.connect();
    await until(() => socket.status === 'open');

    await stopServer();
    await until(() => socket.status === 'reconnecting');
    expect(socket.sendFrames([{ t: 1 }])).toBe(false); // dropped while offline, not queued
    await sleep(800);
    expect(socket.status).toBe('reconnecting');

    startServer();
    await waitForHealth();
    await until(() => socket.status === 'open', 10000);
    const status = await fetch(`http://127.0.0.1:${PORT}/api/realtime`).then((r) => r.json());
    expect(status.sessions.map((s: { sessionId: string }) => s.sessionId)).toContain('e2e-session-0003');
    expect(socket.stats.reconnects).toBeGreaterThan(0);
    socket.close();
  }, 30000);
});
