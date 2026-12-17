import type { LandmarkFeed, TrackingFrame } from '../gesture/LandmarkFeed';
import { compactFrame, type CompactFrame } from './protocol';

export interface StreamerOptions {
  /** Keep at most one frame per this many ms (~15 fps by default). */
  sampleMs?: number;
  /** Send a batch this often (ms). */
  flushMs?: number;
}

/**
 * Bridges the LandmarkFeed to the socket: samples frames that contain a hand or a body,
 * compacts them, and sends them in small batches on a timer. Runs outside React and does
 * no work per camera frame beyond one comparison and an array push.
 */
export class LandmarkStreamer {
  private buffer: CompactFrame[] = [];
  private lastKept = -Infinity;
  private timer: ReturnType<typeof setInterval> | undefined;
  private unsubscribe: (() => void) | null = null;
  private readonly sampleMs: number;
  private readonly flushMs: number;

  constructor(
    private feed: LandmarkFeed,
    private send: (frames: CompactFrame[]) => boolean,
    { sampleMs = 66, flushMs = 200 }: StreamerOptions = {},
  ) {
    this.sampleMs = sampleMs;
    this.flushMs = flushMs;
  }

  start() {
    if (this.unsubscribe) return;
    this.unsubscribe = this.feed.subscribe((f) => this.take(f));
    this.timer = setInterval(() => this.flush(), this.flushMs);
  }

  stop() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    clearInterval(this.timer);
    this.buffer = [];
  }

  take(frame: TrackingFrame) {
    if (!frame.hand && !frame.body) return;
    // A fresh body result is always kept so the backend sees every body sample.
    if (frame.t - this.lastKept < this.sampleMs && !frame.body?.fresh) return;
    this.lastKept = frame.t;
    this.buffer.push(compactFrame(frame));
  }

  flush() {
    if (!this.buffer.length) return;
    const frames = this.buffer;
    this.buffer = [];
    this.send(frames); // dropped (not re-queued) when the socket is not open
  }
}
