export type EyeHelperState = 'off' | 'on' | 'uncalibrated';

/** Header text while an optional camera helper looks at the child's face; null = nothing on. */
export function cameraHelpersLabel(mood: boolean, eye: EyeHelperState): string | null {
  const parts = [mood && '🙂 Mood helper on', eye === 'on' && '👀 Eye helper on', eye === 'uncalibrated' && '👀 Eye helper on: calibrate in Comfort'].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}
