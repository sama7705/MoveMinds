// Object technique, browser side: sends small JPEG frames from the app's ONE camera stream to
// /ws/vision and receives YOLO detections, the locked object's trail and DollarPy gestures.
// Runs only while object mode is selected. The next frame is sent only after the previous reply
// (back-pressure): a slow computer gets a lower frame rate instead of a growing queue.
import { createStore } from '../gesture/store';

export interface VisionObject {
  id: number | null;
  label: string;
  conf: number;
  /** Normalised [x1, y1, x2, y2] in the RAW (un-mirrored) camera frame. */
  box: [number, number, number, number];
}

export interface VisionMovement {
  result: 'recognized' | 'rejected' | 'suppressed' | 'ignored';
  reason: string | null;
  gesture: string | null;
  label: string | null;
  score: number | null;
  t: number;
}

export interface VisionGesture {
  name: string;
  score: number | null;
  t: number;
  details: Record<string, unknown>;
}

export interface VisionSnapshot {
  status: 'off' | 'connecting' | 'running' | 'unavailable' | 'error';
  message: string | null;
  objects: VisionObject[];
  lockedId: number | null;
  lockedLabel: string | null;
  tracking: 'tracking' | 'searching' | 'lost' | null;
  trail: [number, number][];
  inferenceMs: number | null;
  fps: number;
  movements: VisionMovement[];
  classes: string[];
}

const INITIAL: VisionSnapshot = {
  status: 'off', message: null, objects: [], lockedId: null, lockedLabel: null, tracking: null,
  trail: [], inferenceMs: null, fps: 0, movements: [], classes: [],
};

export const visionStore = createStore<VisionSnapshot>(INITIAL);

const FRAME_WIDTH = 320;
const MAX_FPS = 12;

const REPLY_TIMEOUT_MS = 3000;

export class VisionClient {
  private ws: WebSocket | null = null;
  private video: HTMLVideoElement;
  private canvas = document.createElement('canvas');
  private stopped = false;
  private waiting = false;
  private sentAt: number[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private url: string,
    stream: MediaStream,
    private onGesture: (g: VisionGesture) => void,
  ) {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.srcObject = stream; // the same MediaStream the rest of the app uses: no second camera open
    void this.video.play().catch(() => {});
  }

  start() {
    this.stopped = false;
    visionStore.set({ ...INITIAL, status: 'connecting' });
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', sessionId: `vision-${Date.now()}` }));
    ws.onmessage = (e) => this.handle(JSON.parse(e.data as string));
    ws.onerror = () => visionStore.set({ status: 'error', message: 'Cannot reach the MoveMinds server (object mode needs the backend).' });
    ws.onclose = () => {
      if (this.stopped) return;
      visionStore.set({ status: 'error', message: 'Connection to the server lost; retrying…' });
      this.retry = setTimeout(() => this.start(), 2000);
    };
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.retry) clearTimeout(this.retry);
    this.ws?.close();
    this.ws = null;
    this.video.srcObject = null;
    visionStore.set({ ...INITIAL });
  }

  private handle(msg: Record<string, unknown>) {
    switch (msg.type) {
      case 'welcome':
        if (!msg.available) {
          visionStore.set({ status: 'unavailable', message: String(msg.reason ?? 'Object detection is not installed on the server.') });
          return;
        }
        visionStore.set({ status: 'running', message: null, classes: (msg.classes as string[]) ?? [] });
        this.sendFrame();
        return;
      case 'detections': {
        this.waiting = false;
        const now = performance.now();
        this.sentAt = this.sentAt.filter((t) => now - t < 2000);
        visionStore.set({
          objects: msg.objects as VisionObject[],
          lockedId: msg.lockedId as number | null,
          lockedLabel: msg.lockedLabel as string | null,
          tracking: msg.status as VisionSnapshot['tracking'],
          trail: msg.trail as [number, number][],
          inferenceMs: msg.inferenceMs as number,
          fps: this.sentAt.length / 2,
        });
        this.schedule();
        return;
      }
      case 'gesture':
        this.onGesture(msg as unknown as VisionGesture);
        return;
      case 'movement':
        visionStore.set({ movements: [msg as unknown as VisionMovement, ...visionStore.get().movements].slice(0, 8) });
        return;
      case 'error':
        this.waiting = false;
        if (msg.code === 'unavailable') visionStore.set({ status: 'unavailable', message: String(msg.message) });
        else this.schedule();
        return;
    }
  }

  private schedule() {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    const last = this.sentAt[this.sentAt.length - 1] ?? 0;
    const wait = Math.max(0, 1000 / MAX_FPS - (performance.now() - last));
    this.timer = setTimeout(() => this.sendFrame(), wait);
  }

  private sendFrame() {
    if (this.stopped || this.ws?.readyState !== WebSocket.OPEN) return;
    // Back-pressure: one frame in flight. If a reply never comes (dropped message, server
    // restart), give up on it after REPLY_TIMEOUT_MS instead of stalling for good.
    const inFlight = this.sentAt[this.sentAt.length - 1] ?? 0;
    if (this.waiting && performance.now() - inFlight < REPLY_TIMEOUT_MS) return;
    const v = this.video;
    if (v.readyState < 2 || !v.videoWidth) {
      this.timer = setTimeout(() => this.sendFrame(), 200);
      return;
    }
    const h = Math.round((FRAME_WIDTH * v.videoHeight) / v.videoWidth);
    this.canvas.width = FRAME_WIDTH;
    this.canvas.height = h;
    this.canvas.getContext('2d')!.drawImage(v, 0, 0, FRAME_WIDTH, h);
    const jpeg = this.canvas.toDataURL('image/jpeg', 0.7).split(',')[1];
    this.waiting = true;
    this.sentAt.push(performance.now());
    this.ws.send(JSON.stringify({ type: 'frame', t: performance.now(), jpeg }));
    this.timer = setTimeout(() => this.sendFrame(), REPLY_TIMEOUT_MS + 50);
  }
}

/** WebSocket URL of /ws/vision, derived from the gesture socket URL. */
export function visionUrl(realtimeUrl: string | undefined): string | undefined {
  return realtimeUrl?.replace(/\/ws\/gestures$/, '/ws/vision');
}
