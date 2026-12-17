import { describe, expect, it } from 'vitest';
import { BODY } from '../config';
import { BODY_CONNECTIONS, BODY_LANDMARK, BODY_LANDMARK_COUNT, isBodyTracked, namedBodyLandmarks, visibleConnections } from './bodySkeleton';
import { SimulatedBodyTracker, simState } from './SimulatedHandTracker';
import type { BodyLandmark } from './types';

const pose = (visibility = 0.9): BodyLandmark[] =>
  Array.from({ length: BODY_LANDMARK_COUNT }, (_, i) => ({ x: i / 40, y: i / 40, z: 0, visibility }));

describe('body skeleton topology', () => {
  it('only connects valid landmark indices, without duplicates', () => {
    const keys = new Set<string>();
    for (const [a, b] of BODY_CONNECTIONS) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(BODY_LANDMARK_COUNT);
      keys.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
    }
    expect(keys.size).toBe(BODY_CONNECTIONS.length);
    expect(BODY_CONNECTIONS.length).toBe(35);
  });
  it('names all 33 MediaPipe pose landmarks', () => {
    expect(Object.keys(BODY_LANDMARK)).toHaveLength(33);
    expect(BODY_LANDMARK.leftShoulder).toBe(11);
    expect(BODY_LANDMARK.rightWrist).toBe(16);
    expect(BODY_LANDMARK.rightFootIndex).toBe(32);
  });
});

describe('visibility handling', () => {
  it('requires both shoulders above the threshold', () => {
    const p = pose();
    expect(isBodyTracked(p, 0.5, [11, 12])).toBe(true);
    p[12] = { ...p[12], visibility: 0.3 };
    expect(isBodyTracked(p, 0.5, [11, 12])).toBe(false);
    expect(isBodyTracked(null, 0.5, [11, 12])).toBe(false);
    expect(isBodyTracked(p.slice(0, 20), 0.5, [11])).toBe(false);
  });
  it('drops edges with a hidden end and nulls hidden named points', () => {
    const p = pose();
    p[25] = { ...p[25], visibility: 0.1 }; // left knee
    const edges = visibleConnections(p, 0.5);
    expect(edges.some(([a, b]) => a === 25 || b === 25)).toBe(false);
    expect(edges.length).toBe(BODY_CONNECTIONS.length - 2); // knee edges: 23-25 and 25-27
    const named = namedBodyLandmarks(p, 0.5);
    expect(named.leftKnee).toBeNull();
    expect(named.leftHip).not.toBeNull();
  });
});

describe('simulated body (used by ?sim=1 browser tests)', () => {
  it('is tracked with hidden legs, and puts the right wrist on the tracked hand', () => {
    simState.body = { x: 0.5, y: 0.45 };
    simState.lowerBodyVisibility = 0.2;
    simState.tip = { x: 0.3, y: 0.3 };
    simState.pose = 'point';
    const { landmarks } = new SimulatedBodyTracker().detect();
    expect(isBodyTracked(landmarks, BODY.minVisibility, BODY.anchorLandmarks)).toBe(true);
    const visible = visibleConnections(landmarks!, BODY.minVisibility);
    expect(visible.every(([a, b]) => a < 23 && b < 23)).toBe(true);
    // Raw camera space: the person's left shoulder is on the image's right.
    expect(landmarks![11].x).toBeGreaterThan(landmarks![12].x);
    expect(landmarks![16].x).toBeCloseTo(0.32);
    simState.body = null;
    expect(new SimulatedBodyTracker().detect().landmarks).toBeNull();
  });
});
