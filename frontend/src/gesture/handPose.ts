import type { Landmark } from './types';

export type HandPose = 'point' | 'open' | 'closed' | 'unknown';

// MediaPipe landmark indices: [pip, tip] for each long finger.
const FINGERS = {
  index: [6, 8],
  middle: [10, 12],
  ring: [14, 16],
  pinky: [18, 20],
} as const;
const WRIST = 0;
export const PALM_LANDMARKS = [0, 5, 9, 13, 17];

/**
 * Distance in camera pixels' proportions: landmarks are normalised separately on x and y,
 * so x is scaled by the frame aspect ratio to keep the geometry undistorted.
 */
function dist(a: Landmark, b: Landmark, aspect: number) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

/**
 * A finger counts as extended when its tip is clearly farther from the wrist than its
 * middle joint. This ratio test does not depend on hand size, distance or rotation.
 */
function extension(lm: Landmark[], finger: keyof typeof FINGERS, aspect: number) {
  const [pip, tip] = FINGERS[finger];
  return dist(lm[WRIST], lm[tip], aspect) / Math.max(dist(lm[WRIST], lm[pip], aspect), 1e-6);
}

/**
 * Classifies the hand shape.
 * - open:   all four fingers extended (scroll gesture)
 * - point:  index extended, at least two of middle/ring/pinky curled (select gesture)
 * - closed: no long finger extended (fist)
 * `sticky` relaxes the “open” test while scrolling is already active, so a finger that
 * flickers for a frame does not end the scroll (geometric hysteresis, no extra delay).
 */
export function classifyPose(lm: Landmark[], aspect = 16 / 9, sticky = false): HandPose {
  const EXT = sticky ? 1.05 : 1.12;
  const CURL = 1.0;
  const r = {
    index: extension(lm, 'index', aspect),
    middle: extension(lm, 'middle', aspect),
    ring: extension(lm, 'ring', aspect),
    pinky: extension(lm, 'pinky', aspect),
  };
  const extended = Object.values(r).filter((v) => v > EXT).length;
  const othersCurled = [r.middle, r.ring, r.pinky].filter((v) => v < CURL).length;

  if (sticky ? extended >= 3 : extended === 4) return 'open';
  if (r.index > EXT && othersCurled >= 2) return 'point';
  if (Object.values(r).every((v) => v < CURL)) return 'closed';
  return 'unknown';
}

/** Palm centre (wrist + knuckles): steadier than any fingertip, used for scrolling. */
export function palmCenter(lm: Landmark[]) {
  let x = 0;
  let y = 0;
  for (const i of PALM_LANDMARKS) {
    x += lm[i].x;
    y += lm[i].y;
  }
  return { x: x / PALM_LANDMARKS.length, y: y / PALM_LANDMARKS.length };
}
