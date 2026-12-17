import { GESTURE } from '../config';
import { OneEuroFilter } from './OneEuroFilter';
import type { HandPose } from './handPose';

export type ScrollMode = 'idle' | 'arming' | 'scrolling';

export interface ScrollFrame {
  /** Hand shape this frame, or null when no hand is tracked. */
  pose: HandPose | null;
  /** Palm centre in raw camera coordinates (0..1). */
  palm: { x: number; y: number } | null;
  /** Pointer position in viewport pixels (used to pick the container under the cursor). */
  pointer: { x: number; y: number };
}

export interface ScrollStatus {
  mode: ScrollMode;
  /** Arming progress 0..1 (open palm held steady). */
  progress: number;
  /** Last applied scroll direction, for the indicator. */
  direction: 'up' | 'down' | null;
}

/** Nearest vertically scrollable element under a point, else the document. */
export function findScrollContainer(x: number, y: number): HTMLElement | null {
  let el = document.elementFromPoint(x, y) as HTMLElement | null;
  while (el && el !== document.body && el !== document.documentElement) {
    const { overflowY } = getComputedStyle(el);
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el;
    el = el.parentElement;
  }
  const doc = document.scrollingElement as HTMLElement | null;
  return doc && doc.scrollHeight > window.innerHeight + 1 ? doc : null;
}

/**
 * Open-palm “drag” scrolling.
 *   idle → (open palm over scrollable content) → arming → (held steady GESTURE.scroll.armMs) → scrolling
 * While scrolling, the palm centre's vertical movement drags the content: hand up = content
 * moves up = page scrolls down. Smoothing, a velocity dead zone and a speed cap keep it calm.
 * Any other hand shape, or losing the hand, stops immediately.
 */
export class PalmScroller {
  private mode: ScrollMode = 'idle';
  private armStart = 0;
  private armAnchor: { x: number; y: number } | null = null;
  private container: HTMLElement | null = null;
  private filter = new OneEuroFilter(1.5, 3);
  private lastY: number | null = null;
  private lastT = 0;
  private direction: ScrollStatus['direction'] = null;
  /** Fractional pixels carried between frames so slow drags still move. */
  private carry = 0;

  constructor(private scrollBy: (el: HTMLElement, px: number) => void = (el, px) => el.scrollBy({ top: px, behavior: 'auto' })) {}

  get scrolling() {
    return this.mode === 'scrolling';
  }

  /** Returns true when scrolling just ended (so the caller can start a selection cooldown). */
  update(now: number, f: ScrollFrame): { status: ScrollStatus; ended: boolean } {
    const cfg = GESTURE.scroll;
    const wasScrolling = this.mode === 'scrolling';

    if (!f.pose || !f.palm || f.pose !== 'open') {
      this.stop();
      return { status: this.status(0), ended: wasScrolling };
    }

    if (this.mode === 'idle') {
      // Only arm over content that can actually scroll.
      this.container = findScrollContainer(f.pointer.x, f.pointer.y);
      if (!this.container) return { status: this.status(0), ended: false };
      this.mode = 'arming';
      this.armStart = now;
      this.armAnchor = f.palm;
    }

    if (this.mode === 'arming') {
      const moved = Math.hypot(f.palm.x - this.armAnchor!.x, f.palm.y - this.armAnchor!.y);
      if (moved > cfg.steadyRadius) {
        // Not steady yet: restart the hold from the new position.
        this.armStart = now;
        this.armAnchor = f.palm;
      }
      const progress = Math.min(1, (now - this.armStart) / cfg.armMs);
      if (progress < 1) return { status: this.status(progress), ended: false };
      this.mode = 'scrolling';
      this.filter.reset();
      this.lastY = this.filter.filter(f.palm.y, now / 1000);
      this.lastT = now;
      this.carry = 0;
      return { status: this.status(1), ended: false };
    }

    // Scrolling.
    const y = this.filter.filter(f.palm.y, now / 1000);
    const dt = Math.max((now - this.lastT) / 1000, 1e-3);
    const dy = y - (this.lastY ?? y);
    this.lastY = y;
    this.lastT = now;

    const velocity = dy / dt; // camera-heights per second
    if (Math.abs(velocity) >= cfg.deadZone && this.container) {
      // Hand up (dy < 0) → scroll down (positive scrollTop change).
      let px = -dy * cfg.gain * window.innerHeight;
      // Cap per frame; dt is clamped so a late camera frame cannot unlock a big jump.
      const cap = cfg.maxSpeed * Math.min(dt, 1 / 30);
      px = Math.max(-cap, Math.min(cap, px)) + this.carry;
      const whole = Math.trunc(px);
      this.carry = px - whole;
      if (whole !== 0) {
        this.scrollBy(this.container, whole);
        this.direction = whole > 0 ? 'down' : 'up';
      }
    }
    return { status: this.status(1), ended: false };
  }

  stop() {
    this.mode = 'idle';
    this.armAnchor = null;
    this.container = null;
    this.lastY = null;
    this.direction = null;
    this.carry = 0;
  }

  private status(progress: number): ScrollStatus {
    return { mode: this.mode, progress, direction: this.direction };
  }
}
