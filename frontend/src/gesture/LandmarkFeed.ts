import type { HandPose } from './handPose';
import type { BodyLandmark, Landmark } from './types';

/**
 * Everything the trackers saw on one camera frame. Coordinates are always raw, un-mirrored
 * camera space (0..1); `mirrored` only records how the UI displays the preview.
 * This is the hand-off point for future consumers (movement classification, WebSocket streaming).
 */
export interface TrackingFrame {
  /** performance.now() when the frame was analysed (ms). */
  t: number;
  video: { width: number; height: number };
  mirrored: boolean;
  hand: { landmarks: Landmark[]; pose: HandPose | null } | null;
  /**
   * Latest body result. Body inference is throttled, so `fresh` is false on frames that reuse
   * the previous result. `tracked` = both shoulders confidently visible.
   */
  body: { landmarks: BodyLandmark[]; tracked: boolean; fresh: boolean } | null;
}

export interface FeedStats {
  /** Analysed camera frames per second. */
  fps: number;
  /** Average inference time per call (ms). */
  handMs: number;
  bodyMs: number;
  /** Body inference calls per second. */
  bodyHz: number;
}

/** Exponential moving average; `alpha` = weight of the new sample. */
const ema = (prev: number, next: number, alpha = 0.1) => (prev === 0 ? next : prev + alpha * (next - prev));

/**
 * Fixed-size ring buffer of recent TrackingFrames plus subscribers.
 * Publishing never allocates beyond the buffer, so it is safe at camera frame rate.
 */
export class LandmarkFeed {
  private buffer: (TrackingFrame | undefined)[];
  private next = 0;
  private count = 0;
  private listeners = new Set<(frame: TrackingFrame) => void>();
  private lastT = 0;
  private lastBodyT = 0;
  readonly stats: FeedStats = { fps: 0, handMs: 0, bodyMs: 0, bodyHz: 0 };

  constructor(readonly capacity = 150) {
    this.buffer = new Array(capacity);
  }

  publish(frame: TrackingFrame) {
    this.buffer[this.next] = frame;
    this.next = (this.next + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
    if (this.lastT) this.stats.fps = ema(this.stats.fps, 1000 / Math.max(frame.t - this.lastT, 1));
    this.lastT = frame.t;
    if (frame.body?.fresh) {
      if (this.lastBodyT) this.stats.bodyHz = ema(this.stats.bodyHz, 1000 / Math.max(frame.t - this.lastBodyT, 1));
      this.lastBodyT = frame.t;
    }
    this.listeners.forEach((l) => l(frame));
  }

  recordTiming(kind: 'hand' | 'body', ms: number) {
    if (kind === 'hand') this.stats.handMs = ema(this.stats.handMs, ms);
    else this.stats.bodyMs = ema(this.stats.bodyMs, ms);
  }

  latest(): TrackingFrame | null {
    return this.count ? this.buffer[(this.next - 1 + this.capacity) % this.capacity]! : null;
  }

  /** Up to `n` most recent frames, oldest first (e.g. a movement path for classification). */
  recent(n = this.capacity): TrackingFrame[] {
    const k = Math.min(n, this.count);
    const out: TrackingFrame[] = [];
    for (let i = k; i > 0; i--) out.push(this.buffer[(this.next - i + this.capacity) % this.capacity]!);
    return out;
  }

  /** Called with every new frame; returns an unsubscribe function. */
  subscribe(listener: (frame: TrackingFrame) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  clear() {
    this.buffer = new Array(this.capacity);
    this.next = this.count = 0;
    this.lastT = this.lastBodyT = 0;
  }
}
