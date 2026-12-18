// Heuristic evaluation H1/H9: a movement the recognizer could not read used to give no feedback,
// so a child could not tell "not seen" from "nothing happened". Only real attempts get a hint;
// deliberate suppressions (arm raised/lowered, return stroke, refractory, tiny motion) stay silent.
export interface MovementLike {
  result?: string;
  reason?: string | null;
}

const RETRY: Record<string, string> = {
  low_score: 'Try a bigger, smoother move.',
  no_match: 'Try a bigger, smoother move.',
  ambiguous: 'Try one clear move: a straight swipe or a round circle.',
  direction_unclear: 'Try one clear move: a straight swipe or a round circle.',
};

/** Hint to show for a rejected movement, or null when nothing should be said. */
export function retryHint(m: MovementLike | undefined | null): string | null {
  if (!m || m.result !== 'rejected' || !m.reason) return null;
  return RETRY[m.reason] ?? null;
}
