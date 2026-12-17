import type { BodyState, HandState } from './types';

/**
 * Hand presence after `missingFor` ms without landmarks. A hand never seen stays 'none';
 * within the grace period it stays as it was (the cursor freezes rather than vanishing).
 */
export function handStateAfter(prev: HandState, missingFor: number, graceMs: number, recalibrateAfterMs: number): HandState {
  if (prev === 'none' || missingFor <= graceMs) return prev;
  return missingFor > recalibrateAfterMs ? 'recalibrate' : 'lost';
}

/** Body presence: detected while tracked, 'lost' once missing longer than `lostAfterMs`, 'none' if never seen. */
export function bodyStateAfter(prev: BodyState, trackedNow: boolean, missingFor: number, lostAfterMs: number): BodyState {
  if (trackedNow) return 'detected';
  if (prev === 'none') return 'none';
  return missingFor > lostAfterMs ? 'lost' : prev;
}
