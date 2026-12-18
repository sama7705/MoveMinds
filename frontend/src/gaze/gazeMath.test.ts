import { describe, expect, it } from 'vitest';
import { applyCalibration, CALIBRATION_TARGETS, fitCalibration, GazeHeatmap, gazeFeatures, GazeWindow, regionOf, type Pt } from './gazeMath';

/** A synthetic 478-point face: eyes 0.06 wide, iris shifted by (ix, iy) of the eye width; lids `open` apart. */
function face(ix: number, iy: number, open = 0.3, nose: Pt = { x: 0.5, y: 0.55 }): Pt[] {
  const lm: Pt[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const eye = (cx: number, idx: { inner: number; outer: number; top: number; bottom: number; iris: number }, outerSide: number) => {
    lm[idx.outer] = { x: cx + outerSide * 0.03, y: 0.45 };
    lm[idx.inner] = { x: cx - outerSide * 0.03, y: 0.45 };
    lm[idx.top] = { x: cx, y: 0.45 - (open * 0.06) / 2 };
    lm[idx.bottom] = { x: cx, y: 0.45 + (open * 0.06) / 2 };
    lm[idx.iris] = { x: cx + ix * 0.06, y: 0.45 + iy * 0.06 };
  };
  eye(0.44, { inner: 133, outer: 33, top: 159, bottom: 145, iris: 468 }, -1);
  eye(0.56, { inner: 362, outer: 263, top: 386, bottom: 374, iris: 473 }, 1);
  lm[1] = nose;
  return lm;
}

describe('gaze features', () => {
  it('reads the iris position inside the eye and ignores faces without iris points', () => {
    const left = gazeFeatures(face(-0.1, 0))!, right = gazeFeatures(face(0.1, 0))!;
    expect(left.f[0]).not.toBeCloseTo(right.f[0], 2);
    expect(gazeFeatures(face(0, 0).slice(0, 468))).toBeNull();
    expect(gazeFeatures(null)).toBeNull();
  });

  it('marks closed eyes as a blink', () => {
    expect(gazeFeatures(face(0, 0, 0.3))!.blink).toBe(false);
    expect(gazeFeatures(face(0, 0, 0.05))!.blink).toBe(true);
  });
});

describe('calibration', () => {
  it('learns the mapping from 9 targets and predicts new points', () => {
    // Pretend the eye moves 0.2 eye-widths across the screen and 0.1 down it.
    const toFace = (p: Pt) => face((p.x - 0.5) * 0.2, (p.y - 0.5) * 0.1);
    const cal = fitCalibration(CALIBRATION_TARGETS.map((t) => ({ f: gazeFeatures(toFace(t))!.f, target: t })))!;
    expect(cal.error).toBeLessThan(0.02);
    const p = applyCalibration(cal, gazeFeatures(toFace({ x: 0.3, y: 0.7 }))!.f);
    expect(p.x).toBeCloseTo(0.3, 1);
    expect(p.y).toBeCloseTo(0.7, 1);
  });

  it('needs at least 5 points', () => {
    expect(fitCalibration(CALIBRATION_TARGETS.slice(0, 4).map((t) => ({ f: [t.x, t.y, 0, 0], target: t })))).toBeNull();
  });
});

describe('regions and the 10 s window', () => {
  it('maps points to quadrants and drops far off-screen estimates', () => {
    expect(regionOf({ x: 0.2, y: 0.2 })).toBe('TL');
    expect(regionOf({ x: 0.8, y: 0.9 })).toBe('BR');
    expect(regionOf({ x: 1.4, y: 0.5 })).toBeNull();
  });

  it('names a dominant region only with enough valid samples and a clear lead', () => {
    const w = new GazeWindow();
    for (let i = 0; i < 40; i++) w.add(i * 66, 'TR');
    expect(w.result()).toMatchObject({ dominant: null, reason: 'too_few_valid' });
    for (let i = 40; i < 150; i++) w.add(i * 66, i % 4 === 0 ? 'BL' : 'TR');
    expect(w.result()).toMatchObject({ dominant: 'TR', reason: 'ok' });
  });

  it('does not decide when the eyes are mostly closed or not found', () => {
    const w = new GazeWindow();
    for (let i = 0; i < 150; i++) w.add(i * 66, i % 3 === 0 ? 'TL' : null);
    expect(w.result().dominant).toBeNull();
  });

  it('does not decide when looking is spread over the screen', () => {
    const w = new GazeWindow();
    const order = ['TL', 'TR', 'BL', 'BR'] as const;
    for (let i = 0; i < 150; i++) w.add(i * 66, order[i % 4]);
    expect(w.result()).toMatchObject({ dominant: null, reason: 'no_clear_region' });
  });

  it('forgets samples older than 10 s', () => {
    const w = new GazeWindow();
    for (let i = 0; i < 150; i++) w.add(i * 66, 'BL');
    for (let i = 0; i < 160; i++) w.add(20000 + i * 66, 'TR');
    expect(w.result().counts.BL).toBe(0);
  });

  it('heatmap counts on-screen points only', () => {
    const h = new GazeHeatmap(4, 2);
    h.add({ x: 0.1, y: 0.1 }, 0);
    h.add({ x: 1.2, y: 0.1 }, 1);
    expect(h.grid[0]).toBe(1);
    expect(h.points).toHaveLength(1);
  });
});
