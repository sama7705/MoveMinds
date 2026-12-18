export const MEDIAPIPE = {
  /** WASM runtime, copied from node_modules into /public by scripts/copy-mediapipe.mjs. */
  wasmPath: import.meta.env.VITE_MEDIAPIPE_WASM_PATH ?? '/mediapipe/wasm',
  /** Hand landmark model. Fetched at runtime; override to self-host. */
  modelUrl:
    import.meta.env.VITE_HAND_MODEL_URL ??
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  /** Body (pose) landmark model, lite variant: 33 landmarks, cheap enough to run beside the hand model. */
  poseModelUrl:
    import.meta.env.VITE_POSE_MODEL_URL ??
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  /** Face landmark model with iris points (478 landmarks), used only by the optional eye helper. */
  faceModelUrl:
    import.meta.env.VITE_FACE_MODEL_URL ??
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
};

export const BODY = {
  /**
   * Body inference runs at most this often (ms). The hand model drives the cursor and runs on
   * every camera frame; the skeleton changes slowly enough that ~15 Hz is plenty.
   */
  intervalMs: 66,
  /** Landmarks below this visibility are treated as not seen (not drawn, not counted). */
  minVisibility: 0.5,
  /** Body counts as tracked only while both shoulders are visible. */
  anchorLandmarks: [11, 12],
  /** Body missing for longer than this is reported as lost. */
  lostAfterMs: 500,
  confidence: { detection: 0.5, presence: 0.5, tracking: 0.5 },
};

export const GESTURE = {
  /** MediaPipe landmark that drives the pointer: 8 = index fingertip. */
  pointerLandmark: 8,
  /**
   * Fraction of the camera frame ignored at each edge. The remaining central box is
   * stretched over the whole viewport so every edge is reachable without the hand
   * leaving the frame (MediaPipe loses hands that touch the border).
   */
  reachMargin: { x: 0.18, y: 0.15 },
  /** Short tracking dropouts: the cursor freezes and dwell progress pauses (not resets). */
  handGraceMs: 400,
  /** After this long without a hand, ask the child to step back and raise their hand. */
  recalibrateAfterMs: 6000,
  /** Pause after a selection fires before any target can start filling again. */
  cooldownMs: 800,
  /** Extra hit-test distance around targets (px), normal / large-target mode. */
  tolerancePx: { normal: 16, large: 40 },
  /** Open-palm drag scrolling. */
  scroll: {
    /** Open palm must be held this long (and this still) before scroll mode starts. */
    armMs: 400,
    steadyRadius: 0.035,
    /** Palm movement of one full camera height scrolls `gain` viewport heights. */
    gain: 2.2,
    /** Ignore palm speeds below this (camera-heights/s): removes drift and jitter. */
    deadZone: 0.06,
    /** Hard speed limit in px/s. */
    maxSpeed: 1600,
  },
};

export const SESSION_LENGTH = 5;

/** FastAPI backend. VITE_API_URL wins; development builds fall back to the local backend. */
export const API_URL: string | undefined = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000' : undefined);

/**
 * Developer-only switches. Both are compiled out of production builds.
 * ?dev=1  mouse drives the hand cursor (testing fallback).
 * ?sim=1  simulated camera + scripted hand, driven from window.__movemindSim (automated tests).
 */
const params = new URLSearchParams(window.location.search);
export const DEV_TOOLS = import.meta.env.DEV;
export const SIMULATION = DEV_TOOLS && params.get('sim') === '1';

/**
 * Gesture WebSocket (backend /ws/gestures). VITE_WS_URL wins; otherwise it is derived from
 * VITE_API_URL; development builds fall back to the local backend. Unset in production = off.
 * The app is fully usable without it: selection and scrolling never depend on the backend.
 */
export const REALTIME_URL: string | undefined =
  import.meta.env.VITE_WS_URL ||
  (API_URL ? `${API_URL.replace(/^http/, 'ws').replace(/\/$/, '')}/ws/gestures` : undefined) ||
  (DEV_TOOLS ? 'ws://localhost:8000/ws/gestures' : undefined);
