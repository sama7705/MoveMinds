// Gaze estimation maths (no DOM): iris features from MediaPipe Face Landmarker (478 points with
// iris), blink detection, a calibrated linear mapping to screen position, the four screen regions
// and the 10-second observation window that decides a dominant region.
//
// Limitations: a webcam gives an *approximate* gaze point (typically several centimetres of
// error); head movement after calibration reduces accuracy; glasses, low light and small faces
// make it worse. Where someone looks does not tell us interest, understanding or preference.

export interface Pt {
  x: number;
  y: number;
}

// Landmark indices (MediaPipe Face Mesh): eye corners, lids and iris centres.
const LEFT = { inner: 133, outer: 33, top: 159, bottom: 145, iris: 468 };
const RIGHT = { inner: 362, outer: 263, top: 386, bottom: 374, iris: 473 };
const NOSE = 1;
export const BLINK_OPENNESS = 0.16; // lid gap / eye width below this = eye closed (blink)

export interface GazeFeatures {
  /** [iris horizontal, iris vertical, nose x, nose y]: what the calibration maps to the screen. */
  f: [number, number, number, number];
  openness: number;
  blink: boolean;
}

function eye(lm: Pt[], e: typeof LEFT) {
  const inner = lm[e.inner], outer = lm[e.outer], top = lm[e.top], bottom = lm[e.bottom], iris = lm[e.iris];
  const width = Math.hypot(outer.x - inner.x, outer.y - inner.y) || 1e-6;
  // Image-x offset of the iris from the eye centre (both eyes move the same way when looking sideways).
  const h = (iris.x - (inner.x + outer.x) / 2) / width;
  const gap = Math.hypot(bottom.x - top.x, bottom.y - top.y);
  const v = (iris.y - (top.y + bottom.y) / 2) / width;
  return { h, v, openness: gap / width };
}

/** null when the face has no iris landmarks (model without iris output or no face). */
export function gazeFeatures(lm: Pt[] | null | undefined): GazeFeatures | null {
  if (!lm || lm.length < 478) return null;
  const l = eye(lm, LEFT), r = eye(lm, RIGHT);
  const openness = (l.openness + r.openness) / 2;
  return { f: [(l.h + r.h) / 2, (l.v + r.v) / 2, lm[NOSE].x, lm[NOSE].y], openness, blink: openness < BLINK_OPENNESS };
}

// ---- Calibration: ridge least squares, screen = w · [f, 1] ----------------------------------

function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    const d = m[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = m[r][c] / d;
      for (let k2 = c; k2 <= n; k2++) m[r][k2] -= k * m[c][k2];
    }
  }
  return m.map((row, i) => row[n] / (row[i] || 1e-12));
}

export interface Calibration {
  wx: number[];
  wy: number[];
  mean: number[];
  scale: number[];
  /** Mean distance between the calibration targets and the fitted points (screen fraction). */
  error: number;
}

/** Fits the mapping from ≥ 5 (features → known screen point) pairs. */
export function fitCalibration(samples: { f: number[]; target: Pt }[], ridge = 1e-3): Calibration | null {
  if (samples.length < 5) return null;
  const dims = samples[0].f.length;
  const mean = Array.from({ length: dims }, (_, j) => samples.reduce((a, s) => a + s.f[j], 0) / samples.length);
  const scale = Array.from({ length: dims }, (_, j) => Math.sqrt(samples.reduce((a, s) => a + (s.f[j] - mean[j]) ** 2, 0) / samples.length) || 1);
  const X = samples.map((s) => [...s.f.map((v, j) => (v - mean[j]) / scale[j]), 1]);
  const n = dims + 1;
  const xtx = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => X.reduce((a, row) => a + row[i] * row[j], 0) + (i === j && i < dims ? ridge * samples.length : 0)));
  const xty = (k: 'x' | 'y') => Array.from({ length: n }, (_, i) => X.reduce((a, row, r) => a + row[i] * samples[r].target[k], 0));
  const cal: Calibration = { wx: solve(xtx, xty('x')), wy: solve(xtx, xty('y')), mean, scale, error: 0 };
  cal.error = samples.reduce((a, s) => { const p = applyCalibration(cal, s.f); return a + Math.hypot(p.x - s.target.x, p.y - s.target.y); }, 0) / samples.length;
  return cal;
}

export function applyCalibration(c: Calibration, f: number[]): Pt {
  const z = [...f.map((v, j) => (v - c.mean[j]) / c.scale[j]), 1];
  const dot = (w: number[]) => w.reduce((a, wi, i) => a + wi * z[i], 0);
  return { x: dot(c.wx), y: dot(c.wy) };
}

/** 3×3 grid of targets (screen fractions), inset from the edges. */
export const CALIBRATION_TARGETS: Pt[] = [0.1, 0.5, 0.9].flatMap((y) => [0.1, 0.5, 0.9].map((x) => ({ x, y })));

// ---- Regions and the observation window ------------------------------------------------------

export type Region = 'TL' | 'TR' | 'BL' | 'BR';
export const REGIONS: Region[] = ['TL', 'TR', 'BL', 'BR'];

/** Off-screen estimates (beyond 15 % outside) are not counted in any region. */
export function regionOf(p: Pt): Region | null {
  if (p.x < -0.15 || p.x > 1.15 || p.y < -0.15 || p.y > 1.15) return null;
  return `${p.y < 0.5 ? 'T' : 'B'}${p.x < 0.5 ? 'L' : 'R'}` as Region;
}

export const WINDOW_RULES = {
  windowMs: 10000, // observation window
  minValid: 60, // at least 60 valid samples (~4 s of the 10 s at 15 Hz)
  minValidShare: 0.5, // and at least half of all samples valid (not blinks, face found, on screen)
  minShare: 0.4, // the dominant region holds ≥ 40 % of valid samples
  minLead: 0.1, // and leads the second region by ≥ 10 points
};

export interface WindowResult {
  total: number;
  valid: number;
  counts: Record<Region, number>;
  dominant: Region | null;
  reason: 'ok' | 'too_few_valid' | 'no_clear_region';
}

export class GazeWindow {
  private samples: { t: number; region: Region | null }[] = [];
  constructor(private rules = WINDOW_RULES) {}

  /** region = null for a blink, a missing face or an off-screen estimate. */
  add(t: number, region: Region | null) {
    this.samples.push({ t, region });
    const cutoff = t - this.rules.windowMs;
    while (this.samples.length && this.samples[0].t < cutoff) this.samples.shift();
  }

  result(): WindowResult {
    const counts: Record<Region, number> = { TL: 0, TR: 0, BL: 0, BR: 0 };
    for (const s of this.samples) if (s.region) counts[s.region]++;
    const total = this.samples.length;
    const valid = REGIONS.reduce((a, r) => a + counts[r], 0);
    if (valid < this.rules.minValid || valid < total * this.rules.minValidShare) return { total, valid, counts, dominant: null, reason: 'too_few_valid' };
    const [first, second] = [...REGIONS].sort((a, b) => counts[b] - counts[a]);
    const share = counts[first] / valid, lead = share - counts[second] / valid;
    if (share < this.rules.minShare || lead < this.rules.minLead) return { total, valid, counts, dominant: null, reason: 'no_clear_region' };
    return { total, valid, counts, dominant: first, reason: 'ok' };
  }

  clear() {
    this.samples = [];
  }
}

/** Heatmap grid of gaze points (screen fractions), for the overlay and the exported data. */
export class GazeHeatmap {
  readonly grid: Float32Array;
  points: [number, number, number][] = []; // x, y, t (for export to the seaborn script)
  constructor(readonly cols = 48, readonly rows = 27) {
    this.grid = new Float32Array(cols * rows);
  }
  add(p: Pt, t: number) {
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
    const c = Math.min(this.cols - 1, Math.floor(p.x * this.cols)), r = Math.min(this.rows - 1, Math.floor(p.y * this.rows));
    this.grid[r * this.cols + c] += 1;
    this.points.push([+p.x.toFixed(4), +p.y.toFixed(4), Math.round(t)]);
    if (this.points.length > 20000) this.points.shift();
  }
  clear() {
    this.grid.fill(0);
    this.points = [];
  }
}
