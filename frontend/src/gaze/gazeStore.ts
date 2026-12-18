import { createStore } from '../gesture/store';
import { readRaw, writeJSON } from '../lib/storage';
import { GazeHeatmap, GazeWindow, type Calibration, type Pt, type Region, type WindowResult } from './gazeMath';

export interface GazeSnapshot {
  enabled: boolean;
  status: 'off' | 'loading' | 'running' | 'error';
  error: string | null;
  calibrating: boolean;
  calibration: Calibration | null;
  point: Pt | null; // latest smoothed estimate (screen fraction), null = blink / no face
  blink: boolean;
  window: WindowResult | null;
  dominant: Region | null;
  showMap: boolean;
  mapVersion: number;
}

const KEY = 'movemind.eyeHelper';
const CAL_KEY = 'movemind.gazeCalibration'; // this browser tab only: calibration depends on seating

export const gazeStore = createStore<GazeSnapshot>({
  enabled: readRaw<boolean>('local', KEY) === true,
  status: 'off',
  error: null,
  calibrating: false,
  calibration: readRaw<Calibration>('session', CAL_KEY),
  point: null,
  blink: false,
  window: null,
  dominant: null,
  showMap: false,
  mapVersion: 0,
});

export const gazeWindow = new GazeWindow();
export const gazeHeatmap = new GazeHeatmap();

export function setEyeHelper(enabled: boolean) {
  writeJSON('local', KEY, enabled);
  gazeWindow.clear();
  gazeStore.set({ enabled, dominant: null, window: null, point: null, ...(enabled ? {} : { calibrating: false, showMap: false }) });
}

export function saveCalibration(c: Calibration | null) {
  writeJSON('session', CAL_KEY, c);
  gazeWindow.clear();
  gazeHeatmap.clear();
  gazeStore.set({ calibration: c, calibrating: false, dominant: null, window: null });
}

export function clearGazeMap() {
  gazeHeatmap.clear();
  gazeStore.set({ mapVersion: gazeStore.get().mapVersion + 1 });
}

/** Downloads the recorded gaze points (screen fractions + ms) for tools/gaze_heatmap.py. No video, no images. */
export function exportGazePoints() {
  const data = { screen: { width: window.innerWidth, height: window.innerHeight }, page: window.location.pathname, points: gazeHeatmap.points };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `gaze-${new Date().toISOString().slice(0, 19).replace(/:/g, '')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
