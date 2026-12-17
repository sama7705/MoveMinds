import type { PointerState } from './types';

export interface DwellTargetEntry {
  el: HTMLElement;
  onSelect: () => void;
  disabled: boolean;
}

export interface DwellTickOptions {
  dwellMs: number;
  tolerancePx: number;
  /** Tracking briefly dropped out, or a scroll gesture is arming: hold the current target and pause its timer. */
  frozen: boolean;
  /** Scroll mode is active: selection is off and any dwell in progress is cancelled. */
  suspended: boolean;
}

export interface DwellTickResult {
  targetId: string | null;
  progress: number;
  fired: boolean;
}

export const DWELL_ATTR = 'data-dwell-id';

/**
 * Hold-to-select logic, independent of React and of the input source.
 * - A target fires once the pointer has rested on it for `dwellMs`.
 * - Leaving the target cancels the dwell immediately.
 * - After firing, the pointer must leave that target before it can fire again, and every
 *   target is ignored for a short cooldown so a new screen cannot be triggered by accident.
 * - During a short tracking dropout progress is paused, not lost and not advanced.
 * - While open-palm scrolling is active nothing can be selected.
 */
export class DwellEngine {
  private targets = new Map<string, DwellTargetEntry>();
  private currentId: string | null = null;
  private startedAt = 0;
  private lastTick = 0;
  private lastProgress = 0;
  private latchedId: string | null = null;
  private cooldownUntil = 0;

  constructor(private cooldownMs: number) {}

  register(id: string, entry: DwellTargetEntry) {
    this.targets.set(id, entry);
  }

  unregister(id: string) {
    this.targets.delete(id);
    if (this.currentId === id) this.currentId = null;
  }

  setDisabled(id: string, disabled: boolean) {
    const t = this.targets.get(id);
    if (t) t.disabled = disabled;
  }

  /** Fire a target immediately (developer click fallback / adult permission step). */
  trigger(id: string, now: number) {
    const t = this.targets.get(id);
    if (!t || t.disabled) return;
    this.latchedId = id;
    this.cooldownUntil = now + this.cooldownMs;
    t.onSelect();
  }

  /** Cancel any dwell in progress and start a cooldown (e.g. after a screen change or dialog opening). */
  reset(now = performance.now()) {
    this.currentId = null;
    this.cooldownUntil = Math.max(this.cooldownUntil, now + this.cooldownMs);
  }

  tick(now: number, pointer: PointerState, opts: DwellTickOptions): DwellTickResult {
    const dt = now - (this.lastTick || now);
    this.lastTick = now;

    if (opts.suspended) {
      this.currentId = null;
      this.lastProgress = 0;
      return { targetId: null, progress: 0, fired: false };
    }

    if (opts.frozen && pointer.visible) {
      this.startedAt += dt;
      return { targetId: this.currentId, progress: this.lastProgress, fired: false };
    }

    const hitId = pointer.visible ? this.hitTest(pointer.x, pointer.y, opts.tolerancePx) : null;

    if (hitId !== this.currentId) {
      this.currentId = hitId;
      this.startedAt = now;
    }
    if (hitId !== this.latchedId) this.latchedId = null;

    const done = (progress: number, fired = false) => {
      this.lastProgress = progress;
      return { targetId: hitId, progress, fired };
    };

    if (!hitId || hitId === this.latchedId || now < this.cooldownUntil) {
      // Keep restarting the timer so progress begins from zero once the block lifts.
      this.startedAt = now;
      return done(0);
    }

    const progress = Math.min(1, (now - this.startedAt) / opts.dwellMs);
    if (progress < 1) return done(progress);

    const target = this.targets.get(hitId)!;
    this.latchedId = hitId;
    this.cooldownUntil = now + this.cooldownMs;
    target.onSelect();
    return done(0, true);
  }

  private hitTest(x: number, y: number, tolerance: number): string | null {
    const direct = this.idAt(x, y);
    if (direct !== undefined) return direct;
    if (tolerance <= 0) return null;

    // Forgiving hit area: nearest enabled target within `tolerance` that is not covered by something else.
    let best: string | null = null;
    let bestDist = Infinity;
    for (const [id, t] of this.targets) {
      if (t.disabled) continue;
      const r = t.el.getBoundingClientRect();
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const dist = Math.hypot(dx, dy);
      if (dist > tolerance || dist >= bestDist) continue;
      const cx = Math.min(Math.max(x, r.left + 1), r.right - 1);
      const cy = Math.min(Math.max(y, r.top + 1), r.bottom - 1);
      const top = document.elementFromPoint(cx, cy);
      if (top && t.el.contains(top)) {
        best = id;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * Target directly under the pointer: an id, `null` when the pointer is over a disabled
   * target or an opaque overlay (camera preview), or `undefined` when over plain page.
   */
  private idAt(x: number, y: number): string | null | undefined {
    const hit = document.elementFromPoint(x, y);
    if (hit?.closest('[data-dwell-block]')) return null;
    const el = hit?.closest<HTMLElement>(`[${DWELL_ATTR}]`);
    const id = el?.getAttribute(DWELL_ATTR);
    if (!id) return undefined;
    const t = this.targets.get(id);
    return t && !t.disabled ? id : null;
  }
}
