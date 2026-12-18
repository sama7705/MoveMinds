// Optional eye helper: MediaPipe Face Landmarker (iris points) on the shared camera stream →
// calibrated approximate gaze point → four screen regions over a 10 s window → the dominant region
// is gently highlighted (nothing moves). A heatmap of the gaze points can be shown over the real
// interface and exported for tools/gaze_heatmap.py (course: Heatmap.ipynb).
// Gaze shows where the eyes probably pointed, not interest, understanding or preference.
import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useCamera } from '../camera/CameraContext';
import { DwellButton } from '../components/DwellButton';
import { DEV_TOOLS, MEDIAPIPE } from '../config';
import { visionFileset } from '../gesture/visionFileset';
import { useStoreSelector } from '../gesture/store';
import { applyCalibration, CALIBRATION_TARGETS, fitCalibration, gazeFeatures, regionOf, REGIONS, type Pt, type Region } from './gazeMath';
import { gazeHeatmap, gazeStore, gazeWindow, saveCalibration } from './gazeStore';

const FRAME_MS = 66; // ~15 Hz
const LEARNING_PAGES = [/^\/categories/, /^\/play\//, /^\/results/];
const SMOOTH = 0.35;

/** Receives raw features while the calibration screen is open. */
let calibrationSink: ((f: number[] | null) => void) | null = null;

/** One gaze sample (estimate or null = blink / no face / off-screen) into the window and the map. */
function record(p: Pt | null, t: number, blink = false) {
  const region = p ? regionOf(p) : null;
  gazeWindow.add(t, region);
  if (p) gazeHeatmap.add(p, t);
  gazeStore.set({ point: p, blink });
}

function useGazeTracker(enabled: boolean) {
  const { stream } = useCamera();
  useEffect(() => {
    if (!enabled || !stream) return;
    let stop = false;
    let landmarker: FaceLandmarker | null = null;
    let timer: ReturnType<typeof setTimeout>;
    let smooth: Pt | null = null;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream; // same stream as everything else: the webcam is opened once
    void video.play().catch(() => undefined);
    gazeStore.set({ status: 'loading', error: null });

    const loop = () => {
      if (stop) return;
      const now = performance.now();
      if (landmarker && video.readyState >= 2) {
        const lm = landmarker.detectForVideo(video, now).faceLandmarks?.[0];
        const feat = gazeFeatures(lm);
        if (calibrationSink) calibrationSink(feat && !feat.blink ? feat.f : null);
        const cal = gazeStore.get().calibration;
        if (cal && !gazeStore.get().calibrating) {
          if (feat && !feat.blink) {
            const raw = applyCalibration(cal, feat.f);
            smooth = smooth ? { x: smooth.x + SMOOTH * (raw.x - smooth.x), y: smooth.y + SMOOTH * (raw.y - smooth.y) } : raw;
            record(smooth, now);
          } else {
            record(null, now, !!feat?.blink); // blinks and missing faces are not observations
          }
        }
      }
      timer = setTimeout(loop, FRAME_MS);
    };

    (async () => {
      try {
        const fileset = await visionFileset();
        const make = (delegate: 'GPU' | 'CPU') =>
          FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MEDIAPIPE.faceModelUrl, delegate },
            runningMode: 'VIDEO',
            numFaces: 1,
          });
        landmarker = await make('GPU').catch(() => make('CPU'));
        if (stop) return landmarker.close();
        gazeStore.set({ status: 'running' });
        loop();
      } catch (e) {
        gazeStore.set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      }
    })();

    return () => {
      stop = true;
      clearTimeout(timer);
      landmarker?.close();
      video.srcObject = null;
      gazeStore.set({ status: 'off', point: null });
    };
  }, [enabled, stream]);

  // Decide the dominant region once a second from the last 10 s.
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      const w = gazeWindow.result();
      gazeStore.set({ window: w, dominant: w.dominant, mapVersion: gazeStore.get().mapVersion + 1 });
    }, 1000);
    return () => clearInterval(id);
  }, [enabled]);

  // DEVELOPMENT ONLY: feed estimated points without a camera (simulated input for testing).
  useEffect(() => {
    if (!DEV_TOOLS) return;
    (window as unknown as Record<string, unknown>).__movemindGaze = {
      store: gazeStore,
      inject: (p: Pt | null, t = performance.now()) => record(p, t),
      calibrate: () => saveCalibration(fitCalibration(CALIBRATION_TARGETS.map((target) => ({ f: [target.x, target.y, 0.5, 0.5], target })))),
    };
  }, []);
}

/** Full-screen 9-dot calibration: each dot 0.8 s to settle + 1 s of samples (blinks skipped). */
function Calibration() {
  const [index, setIndex] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const samples = useRef<{ f: number[]; target: Pt }[]>([]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      samples.current = [];
      for (let i = 0; i < CALIBRATION_TARGETS.length && !cancelled; i++) {
        setIndex(i);
        await new Promise((r) => setTimeout(r, 800));
        const got: number[][] = [];
        calibrationSink = (f) => f && got.push(f);
        await new Promise((r) => setTimeout(r, 1000));
        calibrationSink = null;
        if (got.length >= 5) {
          const median = got[0].map((_, j) => got.map((g) => g[j]).sort((a, b) => a - b)[Math.floor(got.length / 2)]);
          samples.current.push({ f: median, target: CALIBRATION_TARGETS[i] });
        }
      }
      if (cancelled) return;
      const cal = fitCalibration(samples.current);
      if (!cal) {
        setNote('I could not see your eyes well enough. Sit facing the camera in good light and try again.');
        setTimeout(() => !cancelled && gazeStore.set({ calibrating: false }), 3500);
        return;
      }
      saveCalibration(cal);
    };
    void run();
    return () => {
      cancelled = true;
      calibrationSink = null;
    };
  }, []);

  const t = CALIBRATION_TARGETS[index];
  return (
    <div className="fixed inset-0 z-[70] bg-white" data-testid="gaze-calibration" role="dialog" aria-label="Eye calibration">
      <p className="absolute left-1/2 top-[38%] w-[36rem] -translate-x-1/2 text-center text-[1.5rem] font-bold text-ink">
        {note ?? `Look at the yellow star and keep your head still (${index + 1} of 9)`}
      </p>
      {!note && (
        <span
          className="absolute grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-sun text-[2rem] shadow-lg animate-pop"
          style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }}
          key={index}
          aria-hidden
        >
          ⭐
        </span>
      )}
      <DwellButton adultClick onSelect={() => gazeStore.set({ calibrating: false })} className="absolute bottom-6 left-1/2 min-h-[3.5rem] -translate-x-1/2 rounded-2xl bg-lavender px-6 text-[1.1rem] font-bold text-ink">
        Cancel
      </DwellButton>
    </div>
  );
}

const QUADRANT: Record<Region, string> = {
  TL: 'left-0 top-0',
  TR: 'right-0 top-0',
  BL: 'left-0 bottom-0',
  BR: 'right-0 bottom-0',
};

/** Soft glow on the dominant quarter of the screen. Pointer-transparent: nothing moves or blocks. */
function Highlight({ region }: { region: Region }) {
  return (
    <div
      aria-hidden
      data-testid="gaze-highlight"
      data-region={region}
      className={`pointer-events-none fixed z-30 h-1/2 w-1/2 rounded-[2.5rem] ring-[6px] ring-inset ring-sun/80 shadow-[inset_0_0_60px_rgba(255,200,60,0.35)] animate-pulse ${QUADRANT[region]}`}
    />
  );
}

/** Heatmap of the recorded gaze points drawn over the real interface, with region shares. */
function HeatmapOverlay() {
  const ref = useRef<HTMLCanvasElement>(null);
  const version = useStoreSelector(gazeStore, (s) => s.mapVersion);
  const win = useStoreSelector(gazeStore, (s) => s.window);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    const { grid, cols, rows } = gazeHeatmap;
    const max = Math.max(1, ...grid);
    const cw = c.width / cols, ch = c.height / rows;
    g.filter = `blur(${Math.round(cw * 0.8)}px)`;
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        const v = grid[r * cols + k] / max;
        if (v <= 0) continue;
        g.fillStyle = `hsla(${Math.round(220 - 220 * v)}, 95%, 50%, ${0.25 + 0.5 * v})`;
        g.fillRect(k * cw - cw / 2, r * ch - ch / 2, cw * 2, ch * 2);
      }
    g.filter = 'none';
  }, [version]);
  const valid = win?.valid ?? 0;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60]" data-testid="gaze-map">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      <div className="absolute left-1/2 top-0 h-full w-px bg-ink/30" />
      <div className="absolute left-0 top-1/2 h-px w-full bg-ink/30" />
      {REGIONS.map((r) => (
        <span key={r} className={`absolute m-3 rounded-xl bg-white/90 px-3 py-1 text-[1rem] font-bold text-ink ${QUADRANT[r]}`}>
          {r} {valid ? Math.round(((win?.counts[r] ?? 0) / valid) * 100) : 0}%
        </span>
      ))}
      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-xl bg-white/90 px-3 py-1 text-[0.9rem] text-ink">
        Last 10 s: {valid} valid of {win?.total ?? 0} samples · {win?.dominant ? `mostly ${win.dominant}` : win?.reason === 'no_clear_region' ? 'no clear region' : 'not enough data'} · approximate, not a measure of interest
      </span>
    </div>
  );
}

export function GazeRuntime() {
  const enabled = useStoreSelector(gazeStore, (s) => s.enabled);
  const calibrating = useStoreSelector(gazeStore, (s) => s.calibrating);
  const dominant = useStoreSelector(gazeStore, (s) => s.dominant);
  const showMap = useStoreSelector(gazeStore, (s) => s.showMap);
  const { pathname } = useLocation();
  useGazeTracker(enabled);
  if (!enabled) return null;
  return (
    <>
      {calibrating && <Calibration />}
      {!calibrating && dominant && LEARNING_PAGES.some((r) => r.test(pathname)) && <Highlight region={dominant} />}
      {!calibrating && showMap && <HeatmapOverlay />}
    </>
  );
}
