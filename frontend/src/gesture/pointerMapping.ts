import { GESTURE } from '../config';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Raw camera coordinates (0..1, as the sensor sees them) → viewport coordinates (0..1).
 * Mirroring flips x so moving the hand right moves the cursor right, matching the
 * mirrored preview. The central “reach box” is stretched to the whole viewport so a
 * child can reach every edge without leaving the camera frame.
 */
export function cameraToViewport(rawX: number, rawY: number, mirror: boolean) {
  const { x: mx, y: my } = GESTURE.reachMargin;
  const x = mirror ? 1 - rawX : rawX;
  return {
    x: clamp01((x - mx) / (1 - 2 * mx)),
    y: clamp01((rawY - my) / (1 - 2 * my)),
  };
}

/** Inverse of cameraToViewport (used by the simulation harness to aim at elements). */
export function viewportToCamera(vx: number, vy: number, mirror: boolean) {
  const { x: mx, y: my } = GESTURE.reachMargin;
  const x = mx + vx * (1 - 2 * mx);
  return { x: mirror ? 1 - x : x, y: my + vy * (1 - 2 * my) };
}
