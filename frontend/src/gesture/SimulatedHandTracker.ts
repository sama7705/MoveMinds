// DEVELOPMENT ONLY (?sim=1). Stands in for MediaPipe so the real pipeline — pose
// classification, mirroring, reach mapping, smoothing, dwell, palm scrolling, hand loss —
// can be tested with scripted landmark sequences. It does NOT validate MediaPipe's
// detection quality on a real hand.
import type { BodyFrame, BodyLandmark, BodyTracker, HandFrame, HandTracker, Landmark } from './types';

export type SimPose = 'open' | 'point' | 'fist';

interface SimState {
  /** Index fingertip in raw (un-mirrored) camera coordinates, or null = no hand. */
  tip: { x: number; y: number } | null;
  pose: SimPose;
  /** Shoulder midpoint in raw camera coordinates, or null = no body in view. */
  body: { x: number; y: number } | null;
  /** Visibility reported for hips and legs (a seated child is usually cut off at the waist). */
  lowerBodyVisibility: number;
}

export const simState: SimState = { tip: null, pose: 'point', body: { x: 0.5, y: 0.45 }, lowerBodyVisibility: 0.2 };

// 21 MediaPipe landmarks as offsets from the index fingertip, roughly a right hand facing the camera.
const OPEN: [number, number][] = [
  [0.02, 0.3], // 0 wrist
  [-0.05, 0.26], [-0.09, 0.21], [-0.11, 0.16], [-0.13, 0.12], // thumb 1-4
  [0.0, 0.17], [0.0, 0.11], [0.0, 0.05], [0, 0], // index 5-8
  [0.04, 0.17], [0.045, 0.1], [0.05, 0.04], [0.05, -0.01], // middle 9-12
  [0.08, 0.18], [0.09, 0.12], [0.095, 0.07], [0.1, 0.03], // ring 13-16
  [0.11, 0.2], [0.125, 0.15], [0.135, 0.11], [0.14, 0.08], // pinky 17-20
];

/** Curl a finger: its tip and DIP fold back toward the palm, below the PIP joint. */
function curl(pose: [number, number][], mcp: number) {
  const [mx, my] = pose[mcp];
  pose[mcp + 2] = [mx + 0.01, my + 0.03]; // dip
  pose[mcp + 3] = [mx + 0.005, my + 0.05]; // tip
}

function shape(pose: SimPose): [number, number][] {
  const p = OPEN.map(([x, y]) => [x, y] as [number, number]);
  if (pose === 'point' || pose === 'fist') [9, 13, 17].forEach((m) => curl(p, m));
  if (pose === 'fist') curl(p, 5);
  return p;
}

function handAt(tip: { x: number; y: number }, pose: SimPose): Landmark[] {
  // Offsets are anchored on the OPEN index tip so all poses share the same wrist/palm position.
  return shape(pose).map(([dx, dy]) => ({ x: tip.x + dx, y: tip.y + dy, z: 0 }));
}

export class SimulatedHandTracker implements HandTracker {
  async init() {}
  detect(): HandFrame {
    return simState.tip
      ? { detected: true, landmarks: handAt(simState.tip, simState.pose) }
      : { detected: false, landmarks: null };
  }
  dispose() {}
}

// 33 pose landmarks as offsets from the shoulder midpoint, a child facing the camera with
// arms down. Raw camera space: the person's left side appears on the image's right (+x).
const BODY: [number, number][] = [
  [0, -0.2], // 0 nose
  [0.02, -0.23], [0.03, -0.23], [0.04, -0.23], // 1-3 left eye inner/eye/outer
  [-0.02, -0.23], [-0.03, -0.23], [-0.04, -0.23], // 4-6 right eye
  [0.06, -0.21], [-0.06, -0.21], // 7-8 ears
  [0.02, -0.16], [-0.02, -0.16], // 9-10 mouth
  [0.13, 0], [-0.13, 0], // 11-12 shoulders
  [0.17, 0.18], [-0.17, 0.18], // 13-14 elbows
  [0.18, 0.34], [-0.18, 0.34], // 15-16 wrists
  [0.19, 0.38], [-0.19, 0.38], [0.18, 0.39], [-0.18, 0.39], [0.16, 0.37], [-0.16, 0.37], // 17-22 hand points
  [0.09, 0.4], [-0.09, 0.4], // 23-24 hips
  [0.1, 0.62], [-0.1, 0.62], // 25-26 knees
  [0.1, 0.84], [-0.1, 0.84], // 27-28 ankles
  [0.11, 0.88], [-0.11, 0.88], [0.08, 0.9], [-0.08, 0.9], // 29-32 heels, foot index
];

function bodyAt(centre: { x: number; y: number }): BodyLandmark[] {
  const lm = BODY.map(([dx, dy], i) => ({
    x: centre.x + dx,
    y: centre.y + dy,
    z: 0,
    visibility: i >= 23 ? simState.lowerBodyVisibility : 0.98,
  }));
  // The tracked hand is the person's right hand: lift that arm so the wrist meets the hand's wrist.
  if (simState.tip) {
    const handWrist = handAt(simState.tip, simState.pose)[0];
    const shoulder = lm[12];
    lm[16] = { ...lm[16], x: handWrist.x, y: handWrist.y };
    lm[14] = { ...lm[14], x: (shoulder.x + handWrist.x) / 2 - 0.04, y: (shoulder.y + handWrist.y) / 2 + 0.04 };
    for (const i of [18, 20, 22]) lm[i] = { ...lm[i], x: handWrist.x, y: handWrist.y - 0.03 };
  }
  return lm;
}

export class SimulatedBodyTracker implements BodyTracker {
  async init() {}
  detect(): BodyFrame {
    return { landmarks: simState.body ? bodyAt(simState.body) : null };
  }
  dispose() {}
}

/** A canvas-backed MediaStream so the camera UI path runs exactly as with a real webcam. */
export function createSimulatedStream(): MediaStream {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;
  const draw = () => {
    ctx.fillStyle = '#3d3566';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('SIMULATED CAMERA', 20, 44);
    ctx.font = '18px sans-serif';
    ctx.fillText(new Date().toLocaleTimeString(), 20, 74);
  };
  draw();
  setInterval(draw, 1000 / 30);
  return canvas.captureStream(30);
}
