import { ExperimentLogger } from '../experiment/ExperimentLogger';
import { GazeRuntime } from '../gaze/GazeRuntime';
import { MoodRuntime } from '../face/MoodRuntime';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { DEV_TOOLS } from '../config';
import { useGesture } from '../gesture/GestureContext';
import { CameraPermissionHelp } from './CameraPermissionHelp';
import { CameraPreview } from './CameraPreview';
import { ComfortPanel } from './ComfortPanel';
import { HandCursor } from './HandCursor';
import { HandStatusBanner } from './HandStatusBanner';
import { PlayerPanel } from './PlayerPanel';
import { ScrollTutorialTip } from './ScrollTutorialTip';
import { GestureFeedback } from '../interaction/GestureFeedback';
import { TechniqueRuntime } from '../interaction/TechniqueRuntime';

/** Every screen shows the small docked preview except Camera Setup, which has its own large one. */
const PREVIEW_ROUTES = [/^\/$/, /^\/categories$/, /^\/play\//, /^\/results$/, /^\/rationale$/];
/** Routes that render their own camera help (Welcome inline, Setup in its big preview). */
const OWN_PERMISSION_UI = [/^\/$/, /^\/setup$/];

/** Development builds only; the dynamic import is dropped from production bundles. */
const DiagnosticsPanel = DEV_TOOLS ? lazy(() => import('./DiagnosticsPanel')) : null;

/** Height of the bottom-right dock (preview + 1rem margin); scrollable pages reserve it at the end. */
const DOCK_CLEARANCE = '11.5rem';

/**
 * Shared chrome for every screen: one camera preview docked bottom-right, hand-status
 * feedback, the open-palm scrolling tip, comfort dialog and the tracked-hand cursor on top.
 * Scrolling itself needs no per-page code: the gesture pipeline scrolls whatever
 * scrollable container is under the hand cursor.
 */
export function AppLayout() {
  const { pathname } = useLocation();
  const { engine } = useGesture();
  const contentRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  // Screen change: cancel any half-finished dwell and start the cooldown, then show the new screen from the top.
  useEffect(() => {
    engine.reset();
    window.scrollTo({ top: 0 });
  }, [pathname, engine]);

  // Reserve room under the content only when it is taller than the window, so the last
  // items can always be scrolled clear of the dock.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > window.innerHeight + 1);
    const ro = new ResizeObserver(check);
    ro.observe(el);
    window.addEventListener('resize', check);
    check();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);

  const showPreview = PREVIEW_ROUTES.some((r) => r.test(pathname));
  const showPermissionBanner = !OWN_PERMISSION_UI.some((r) => r.test(pathname));

  return (
    <div className="min-h-screen bg-canvas">
      <div ref={contentRef}>
        <Outlet />
      </div>
      {overflows && <div aria-hidden style={{ height: DOCK_CLEARANCE }} />}

      {showPreview && (
        <div className="pointer-events-none fixed bottom-4 right-4 z-40">
          <CameraPreview />
        </div>
      )}

      {showPermissionBanner && <CameraPermissionHelp className="fixed left-1/2 top-28 z-40 w-[40rem] max-w-[calc(100vw-2rem)] -translate-x-1/2" />}
      <HandStatusBanner />
      <ScrollTutorialTip pageScrolls={overflows} />
      <ComfortPanel />
      <PlayerPanel />
      {DiagnosticsPanel && (
        <Suspense fallback={null}>
          <DiagnosticsPanel />
        </Suspense>
      )}
      <TechniqueRuntime />
      <GestureFeedback />
      <MoodRuntime />
      <GazeRuntime />
      <ExperimentLogger />
      <HandCursor />
    </div>
  );
}
