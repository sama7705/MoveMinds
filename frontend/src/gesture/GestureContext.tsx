import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BODY, GESTURE, SIMULATION } from '../config';
import { useCamera } from '../camera/CameraContext';
import { useComfort } from '../settings/ComfortContext';
import { playSound } from '../lib/sound';
import { isBodyTracked } from './bodySkeleton';
import { DwellEngine } from './DwellEngine';
import { LandmarkFeed } from './LandmarkFeed';
import { MediaPipeHandTracker } from './MediaPipeHandTracker';
import { MediaPipePoseTracker } from './MediaPipePoseTracker';
import { classifyPose, palmCenter } from './handPose';
import { OneEuroFilter } from './OneEuroFilter';
import { interactionStore } from '../interaction/commands';
import { PalmScroller, type ScrollStatus } from './PalmScroller';
import { cameraToViewport, viewportToCamera } from './pointerMapping';
import { SimulatedBodyTracker, SimulatedHandTracker, simState, type SimPose } from './SimulatedHandTracker';
import { createStore, initialGestureSnapshot, type GestureSnapshot, type Store } from './store';
import { bodyStateAfter, handStateAfter } from './trackingState';
import type { BodyLandmark, BodyTracker, HandTracker } from './types';

interface GestureContextValue {
  store: Store<GestureSnapshot>;
  engine: DwellEngine;
  /** Raw hand + body landmarks for every analysed frame (for movement classification / streaming). */
  feed: LandmarkFeed;
  /** True once the movement test on the Camera Setup screen has succeeded. */
  calibrated: boolean;
  setCalibrated(value: boolean): void;
}

const GestureContext = createContext<GestureContextValue | null>(null);

/** Comfort “steady hand” setting → One Euro minimum cutoff (Hz). Lower = smoother when still. */
const minCutoffFor = (smoothing: number) => 0.3 + 2.2 * (1 - smoothing);

/**
 * Owns the input pipeline. One shared camera stream feeds one hidden analysis video, read by:
 *   hand tracker (every new frame) → landmarks
 *     ├─ index fingertip → mirror + reach mapping → One Euro smoothing → pointer → dwell engine
 *     └─ hand pose + palm centre → palm scroller (open palm held still, then drag)
 *   body tracker (throttled to BODY.intervalMs) → 33 pose landmarks → skeleton overlay
 *   both → LandmarkFeed (raw per-frame data for future classification / streaming)
 * Pointing selects; an open palm scrolls. While scrolling, dwell selection is suspended.
 * UI components never talk to MediaPipe; they only read the store and register dwell targets.
 */
export function GestureProvider({ children }: { children: ReactNode }) {
  const { stream } = useCamera();
  const { settings } = useComfort();
  const [store] = useState(() => createStore<GestureSnapshot>(initialGestureSnapshot));
  const [engine] = useState(() => new DwellEngine(GESTURE.cooldownMs));
  const [feed] = useState(() => new LandmarkFeed());
  const [calibrated, setCalibrated] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const trackerRef = useRef<HandTracker | null>(null);
  const bodyTrackerRef = useRef<BodyTracker | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Attach the shared camera stream to the analysis video (once per stream, not per page).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => {});
  }, [stream]);

  // Load the tracker once, the first time a camera stream is available.
  const wantTracker = !!stream && !settings.devMode;
  useEffect(() => {
    if (!wantTracker || trackerRef.current) return;
    let cancelled = false;
    const tracker: HandTracker = SIMULATION ? new SimulatedHandTracker() : new MediaPipeHandTracker();
    store.set({ trackerStatus: 'loading', trackerError: null });
    tracker
      .init()
      .then(() => {
        if (cancelled) return tracker.dispose();
        trackerRef.current = tracker;
        store.set({ trackerStatus: 'ready' });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('[MoveMind] Hand tracker failed to load', err);
        store.set({
          trackerStatus: 'error',
          trackerError: 'Hand tracking could not start. Check the internet connection (the hand model is downloaded) and reload the page.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [wantTracker, store]);

  // The body tracker loads beside the hand tracker but independently: a failure only loses the skeleton.
  useEffect(() => {
    if (!wantTracker || bodyTrackerRef.current) return;
    let cancelled = false;
    const tracker: BodyTracker = SIMULATION ? new SimulatedBodyTracker() : new MediaPipePoseTracker();
    store.set({ bodyTrackerStatus: 'loading' });
    tracker
      .init()
      .then(() => {
        if (cancelled) return tracker.dispose();
        bodyTrackerRef.current = tracker;
        store.set({ bodyTrackerStatus: 'ready' });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('[MoveMind] Body tracker failed to load; hand control is unaffected', err);
        store.set({ bodyTrackerStatus: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [wantTracker, store]);

  useEffect(
    () => () => {
      trackerRef.current?.dispose();
      trackerRef.current = null;
      bodyTrackerRef.current?.dispose();
      bodyTrackerRef.current = null;
    },
    [],
  );

  // Developer fallback only: the mouse drives the same pointer the hand would.
  useEffect(() => {
    if (!settings.devMode) {
      store.set({ pointer: { ...store.get().pointer, visible: false, source: 'none' } });
      return;
    }
    const move = (e: PointerEvent) =>
      store.set({ pointer: { x: e.clientX, y: e.clientY, visible: true, source: 'mouse' }, handState: 'detected' });
    const leave = () => store.set({ pointer: { ...store.get().pointer, visible: false } });
    window.addEventListener('pointermove', move);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [settings.devMode, store]);

  // Main loop: detect on each new video frame, update the pointer, then advance dwell selection.
  useEffect(() => {
    let raf = 0;
    let lastVideoTime = -1;
    let lastSeen = -Infinity;
    let lastBodyRun = -Infinity;
    let lastBodySeen = -Infinity;
    let body: { landmarks: BodyLandmark[]; tracked: boolean } | null = null;
    const fx = new OneEuroFilter();
    const fy = new OneEuroFilter();
    const scroller = new PalmScroller();
    let scrollStatus: ScrollStatus = store.get().scroll;
    const publishScroll = (next: ScrollStatus) => {
      const rounded = { ...next, progress: Math.round(next.progress * 20) / 20 };
      if (rounded.mode !== scrollStatus.mode || rounded.progress !== scrollStatus.progress || rounded.direction !== scrollStatus.direction) {
        scrollStatus = rounded;
        store.set({ scroll: rounded });
      }
    };

    // Driven by animation frames, with a timer fallback: browsers pause rAF for occluded or
    // backgrounded windows, and pointer control must never freeze because of paint scheduling.
    let timer = 0;
    const schedule = () => {
      raf = requestAnimationFrame(loop);
      timer = window.setTimeout(loop, 50);
    };
    const loop = () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      schedule();
      const now = performance.now();
      const s = settingsRef.current;
      const video = videoRef.current;
      const tracker = trackerRef.current;
      const bodyTracker = bodyTrackerRef.current;
      const handMode = !s.devMode && !!tracker;
      const bodyMode = !s.devMode && !!bodyTracker;

      // Both models read the same analysis video, once per new camera frame (never twice per frame).
      if ((handMode || bodyMode) && video && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const patch: Partial<GestureSnapshot> = {};
        let hand: { landmarks: NonNullable<GestureSnapshot['landmarks']>; pose: GestureSnapshot['pose'] } | null = null;

        if (handMode) {
          const t0 = performance.now();
          const frame = tracker.detect(video, now);
          feed.recordTiming('hand', performance.now() - t0);
          if (frame.landmarks) {
            lastSeen = now;
            const tip = frame.landmarks[GESTURE.pointerLandmark];
            const v = cameraToViewport(tip.x, tip.y, s.mirror);
            fx.minCutoff = fy.minCutoff = minCutoffFor(s.smoothing);
            const t = now / 1000;
            const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
            const pose = classifyPose(frame.landmarks, aspect, scroller.scrolling);
            const pointer = {
              x: fx.filter(v.x, t) * window.innerWidth,
              y: fy.filter(v.y, t) * window.innerHeight,
              visible: true,
              source: 'hand' as const,
            };
            Object.assign(patch, { pointer, landmarks: frame.landmarks, handState: 'detected', pose });
            hand = { landmarks: frame.landmarks, pose };
            // Body-moves mode: arm swipes are made with an open hand, so open-palm scrolling is off
            // there (swipe down scrolls instead); otherwise every swipe could also drag the page.
            const palmScroll = interactionStore.get().technique !== 'skeleton';
            const { status, ended } = scroller.update(now, { pose: palmScroll ? pose : null, palm: palmScroll ? palmCenter(frame.landmarks) : null, pointer });
            publishScroll(status);
            if (ended) engine.reset(now);
          } else {
            // Tracking lost: scrolling stops on the very first missing frame.
            const { status, ended } = scroller.update(now, { pose: null, palm: null, pointer: store.get().pointer });
            publishScroll(status);
            if (ended) engine.reset(now);
            if (store.get().landmarks) Object.assign(patch, { landmarks: null, pose: null });
          }
        }

        // Body inference is throttled; between runs the feed repeats the last result (fresh: false).
        let bodyFresh = false;
        if (bodyMode && now - lastBodyRun >= BODY.intervalMs) {
          lastBodyRun = now;
          bodyFresh = true;
          const t0 = performance.now();
          const { landmarks } = bodyTracker.detect(video, now);
          feed.recordTiming('body', performance.now() - t0);
          const tracked = isBodyTracked(landmarks, BODY.minVisibility, BODY.anchorLandmarks);
          if (tracked) lastBodySeen = now;
          body = landmarks ? { landmarks, tracked } : null;
          const prev = store.get();
          const bodyState = bodyStateAfter(prev.bodyState, tracked, now - lastBodySeen, BODY.lostAfterMs);
          if (prev.body !== landmarks) patch.body = landmarks;
          if (prev.bodyState !== bodyState) patch.bodyState = bodyState;
        }

        if (Object.keys(patch).length) store.set(patch);
        feed.publish({
          t: now,
          video: { width: video.videoWidth, height: video.videoHeight },
          mirrored: s.mirror,
          hand,
          body: body ? { ...body, fresh: bodyFresh } : null,
        });
      }
      if (!handMode && scrollStatus.mode !== 'idle') {
        scroller.stop();
        publishScroll({ mode: 'idle', progress: 0, direction: null });
      }

      // Hand loss: freeze briefly, then hide the cursor, then ask for recalibration.
      const missingFor = now - lastSeen;
      const frozen = handMode && missingFor > 120 && missingFor <= GESTURE.handGraceMs;
      if (handMode && missingFor > GESTURE.handGraceMs) {
        const snap = store.get();
        const handState = handStateAfter(snap.handState, missingFor, GESTURE.handGraceMs, GESTURE.recalibrateAfterMs);
        if (snap.pointer.visible || snap.handState !== handState) {
          fx.reset();
          fy.reset();
          store.set({ pointer: { ...snap.pointer, visible: false, source: 'none' }, handState });
        }
      }

      const result = engine.tick(now, store.get().pointer, {
        dwellMs: s.dwellMs,
        tolerancePx: s.largeTargets ? GESTURE.tolerancePx.large : GESTURE.tolerancePx.normal,
        // Arming a scroll pauses selection; once scrolling, selection is switched off.
        frozen: frozen || scrollStatus.mode === 'arming',
        suspended: scrollStatus.mode === 'scrolling',
      });
      const prev = store.get().dwell;
      if (prev.targetId !== result.targetId || prev.progress !== result.progress) {
        store.set({ dwell: { targetId: result.targetId, progress: result.progress } });
      }
      if (result.fired && s.sounds) playSound('select');
    };
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [engine, store, feed]);

  // DEVELOPMENT ONLY: scripting API for automated gesture tests (?sim=1).
  useEffect(() => {
    if (!SIMULATION) return;
    (window as unknown as Record<string, unknown>).__movemindSim = {
      /** Place the index fingertip at raw camera coordinates (0..1, un-mirrored). */
      handAtCamera: (x: number, y: number) => (simState.tip = { x, y }),
      /** Place the fingertip so the mapped pointer lands on viewport pixel (px, py). */
      handAtScreen: (px: number, py: number) =>
        (simState.tip = viewportToCamera(px / window.innerWidth, py / window.innerHeight, settingsRef.current.mirror)),
      hideHand: () => (simState.tip = null),
      /** Hand shape for the next frames: 'point' (select), 'open' (scroll) or 'fist'. */
      setPose: (pose: SimPose) => (simState.pose = pose),
      /** Move the whole hand by a camera-space offset (for scroll sequences). */
      moveHand: (dx: number, dy: number) => simState.tip && (simState.tip = { x: simState.tip.x + dx, y: simState.tip.y + dy }),
      /** Place the body (shoulder midpoint, raw camera coordinates) or remove it from view. */
      bodyAt: (x: number, y: number) => (simState.body = { x, y }),
      hideBody: () => (simState.body = null),
      setLowerBodyVisibility: (v: number) => (simState.lowerBodyVisibility = v),
      snapshot: () => ({ ...store.get(), streamId: stream?.id ?? null }),
      feed,
    };
  }, [store, stream, feed]);

  // A new camera stream starts a fresh hand session.
  useEffect(() => {
    if (!stream) {
      store.set({ handState: 'none', landmarks: null, body: null, bodyState: 'none' });
      feed.clear();
    }
  }, [stream, store, feed]);

  const value = useMemo(() => ({ store, engine, feed, calibrated, setCalibrated }), [store, engine, feed, calibrated]);

  return (
    <GestureContext.Provider value={value}>
      {/* Analysis video: rendered (not display:none) so browsers keep decoding frames, but invisible. */}
      <video
        ref={videoRef}
        muted
        playsInline
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
      />
      {children}
    </GestureContext.Provider>
  );
}

export function useGesture() {
  const ctx = useContext(GestureContext);
  if (!ctx) throw new Error('useGesture must be used inside GestureProvider');
  return ctx;
}
