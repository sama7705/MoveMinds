import { describe, expect, it } from 'vitest';
import { classifyPose, palmCenter } from './handPose';
import { cameraToViewport, viewportToCamera } from './pointerMapping';
import { SimulatedHandTracker, simState, type SimPose } from './SimulatedHandTracker';

const handFor = (pose: SimPose) => {
  simState.tip = { x: 0.5, y: 0.4 };
  simState.pose = pose;
  return new SimulatedHandTracker().detect().landmarks!;
};

describe('classifyPose (existing hand gestures stay intact)', () => {
  it('distinguishes point, open palm and fist', () => {
    expect(classifyPose(handFor('point'), 1)).toBe('point');
    expect(classifyPose(handFor('open'), 1)).toBe('open');
    expect(classifyPose(handFor('fist'), 1)).toBe('closed');
  });
  it('palm centre does not move when only the fingers change', () => {
    const a = palmCenter(handFor('open'));
    const b = palmCenter(handFor('point'));
    expect(a.x).toBeCloseTo(b.x);
    expect(a.y).toBeCloseTo(b.y);
  });
});

describe('mirroring', () => {
  it('mirrors x and round-trips through the reach box', () => {
    const left = cameraToViewport(0.3, 0.5, true);
    const right = cameraToViewport(0.7, 0.5, true);
    expect(left.x).toBeGreaterThan(right.x);
    const back = viewportToCamera(left.x, left.y, true);
    expect(back.x).toBeCloseTo(0.3);
    expect(back.y).toBeCloseTo(0.5);
  });
});
