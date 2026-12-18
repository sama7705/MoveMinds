import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CAMERA_ERROR_STATES, useCamera } from '../camera/CameraContext';
import { AppHeader } from '../components/AppHeader';
import { CameraPermissionHelp } from '../components/CameraPermissionHelp';
import { DwellButton } from '../components/DwellButton';
import { DwellProgress } from '../components/DwellProgress';
import { LandmarkOverlay } from '../components/LandmarkOverlay';
import { useGesture } from '../gesture/GestureContext';
import { useTrackingState } from '../gesture/hooks';
import { useStoreSelector } from '../gesture/store';
import { cn } from '../lib/cn';
import { playSound } from '../lib/sound';
import { useComfort } from '../settings/ComfortContext';
import { interactionStore, TECHNIQUE_INFO } from '../interaction/commands';

function CheckRow({ done, label }: { done: boolean; label: string }) {
  return (
    <li className={cn('flex items-center gap-3 rounded-2xl px-4 py-3.5 text-[1.25rem] text-ink', done ? 'bg-mint' : 'bg-lavender')}>
      <span aria-hidden className="w-5 text-center">{done ? '✓' : '○'}</span>
      {label}
      <span className="sr-only">{done ? '(done)' : '(not yet)'}</span>
    </li>
  );
}

/** Figma body silhouette shown while there is no live video. */
function Silhouette() {
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute left-1/2 top-[18%] h-[30%] w-[19%] -translate-x-[95%] rounded-full bg-body-light" />
      <div className="absolute bottom-[-8%] left-1/2 h-[58%] w-[52%] -translate-x-[68%] rounded-t-[45%] bg-body" />
      <div className="absolute bottom-[14%] left-[63%] h-[42%] w-[8%] rounded-full bg-body" />
    </div>
  );
}

const TRACKING_HINT: Record<string, string> = {
  starting: 'Starting hand tracking…',
  looking: 'Raise one hand with your palm facing the screen',
  lost: 'We lost your hand — hold it up again',
  recalibrate: 'Step back so your upper body fits, then raise one hand',
};

export function CameraSetupPage() {
  const navigate = useNavigate();
  const technique = useStoreSelector(interactionStore, (st) => st.technique);
  const { status, stream } = useCamera();
  const { settings } = useComfort();
  const { store, setCalibrated } = useGesture();
  const tracking = useTrackingState();
  const [movementPassed, setMovementPassed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const trackerStatus = useStoreSelector(store, (s) => s.trackerStatus);
  const trackerError = useStoreSelector(store, (s) => s.trackerError);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      if (stream) void videoRef.current.play().catch(() => {});
    }
  }, [stream]);

  const cameraReady = settings.devMode || status === 'active';
  const lookingForHand = settings.devMode || (cameraReady && trackerStatus === 'ready');
  const handDetected = tracking === 'detected' || tracking === 'dev';
  const canStart = cameraReady && movementPassed;
  const step = !handDetected ? 1 : !movementPassed ? 2 : 3;
  const cameraError = !settings.devMode && CAMERA_ERROR_STATES.includes(status);
  const showVideo = !!stream && !settings.devMode;

  const passMovement = () => {
    setMovementPassed(true);
    setCalibrated(true);
    if (settings.sounds) playSound('correct');
  };

  return (
    <>
      <AppHeader showHome />
      <main className="px-6 lg:px-[4.25rem] pb-10 pt-8">
        <h1 className="text-[3.25rem] font-bold leading-tight text-ink">Let's Get Ready!</h1>
        <p className="mt-2 text-[1.4rem] text-muted">Allow camera access so MoveMinds can see your movements.</p>

        <div className="mt-8 grid grid-cols-1 gap-8 xl:grid-cols-[1fr_27rem]">
          {/* Large calibration preview */}
          <section className="self-start rounded-[2rem] bg-panel p-6 xl:p-10" aria-label="Camera preview">
            <div className="relative aspect-[16/10] overflow-hidden rounded-[1.5rem] bg-lilac">
              <video
                ref={videoRef}
                muted
                playsInline
                className={cn('absolute inset-0 h-full w-full object-cover', settings.mirror && '-scale-x-100', !showVideo && 'hidden')}
              />
              {showVideo ? <LandmarkOverlay videoRef={videoRef} /> : <Silhouette />}

              <p className="absolute left-6 top-5 rounded-full bg-white/80 px-3 py-1 text-[1.2rem] font-bold tracking-wide text-brand-dark">
                ✋ LIVE HAND TRACKING
              </p>

              {(cameraError || status === 'requesting') && (
                <div className="absolute inset-x-6 top-16 grid place-items-center">
                  <CameraPermissionHelp className="max-w-[36rem]" />
                </div>
              )}

              {!cameraError && trackerStatus === 'error' && !settings.devMode && (
                <p role="alert" className="absolute inset-x-6 top-16 rounded-2xl bg-white p-4 text-[1.05rem] text-ink shadow">
                  ⚠️ {trackerError}
                </p>
              )}

              <p className="absolute inset-x-0 bottom-0 m-0 rounded-2xl bg-white px-6 py-3.5 text-center text-[1.3rem] text-ink" aria-live="polite">
                {settings.devMode
                  ? 'Developer mode — your mouse is the hand'
                  : handDetected
                    ? 'Great! Point one finger — the yellow dot on its tip moves the hand cursor'
                    : (TRACKING_HINT[tracking] ?? 'Stand with your upper body and hands visible')}
              </p>
            </div>

            {/* Two-gesture tutorial */}
            <div className="mt-5 grid grid-cols-2 gap-4" aria-label="How to move">
              <div className="rounded-2xl bg-white px-5 py-4">
                <p className="text-[1.25rem] font-bold text-ink">☝️ Point to choose</p>
                <p className="mt-1 text-[1.02rem] text-muted">Point one finger. Move the yellow hand onto a button and hold still.</p>
              </div>
              <div className="rounded-2xl bg-white px-5 py-4">
                <p className="text-[1.25rem] font-bold text-ink">🖐️ Open hand to scroll</p>
                <p className="mt-1 text-[1.02rem] text-muted">Open your hand and keep it still, then move it up or down to move long pages.</p>
              </div>
            </div>
          </section>

          {/* Checklist + controls */}
          <section className="flex flex-col gap-5">
            <div className="rounded-[1.75rem] bg-white p-7">
              <h2 className="mb-5 text-[2rem] font-bold text-ink">Camera check</h2>
              <ul className="flex flex-col gap-3">
                <CheckRow done={cameraReady} label="Camera ready" />
                <CheckRow done={lookingForHand} label="Looking for your hand" />
                <CheckRow done={handDetected} label={tracking === 'lost' || tracking === 'recalibrate' ? 'Hand lost — raise it again' : 'Hand detected'} />
              </ul>
            </div>

            {/* Heuristic evaluation H-03: in Body or Object mode, say which moves the game uses. */}
            {technique !== 'hand' && (
              <p data-testid="setup-technique-note" className="rounded-[1.5rem] bg-sun-soft px-6 py-4 text-[1.05rem] text-ink">
                {TECHNIQUE_INFO[technique].icon} <b>{TECHNIQUE_INFO[technique].label}</b> is on. In the game: 👈 👉 swipe to pick an answer, 👆 swipe up to choose,
                🔄 circle to hear the question again{technique === 'object' ? ' (draw the circle slowly)' : ''}. Holding your hand on a button still works.
              </p>
            )}

            <ol className="flex flex-col gap-2.5 rounded-[1.75rem] bg-white px-7 py-6 text-[1.1rem] text-ink">
              {['Stand in the camera frame', 'Move your hand toward the target', 'Hold until the circle fills'].map((t, i) => (
                <li key={t} className={cn(step === i + 1 && 'font-bold')}>
                  <span className="mr-3">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>

            <DwellButton
              onSelect={passMovement}
              disabled={!cameraReady || movementPassed}
              className={cn(
                'flex min-h-[4.5rem] items-center justify-between gap-4 rounded-[1.5rem] px-7 text-left text-[1.5rem] font-bold text-ink',
                movementPassed ? 'bg-mint' : 'bg-sun',
              )}
            >
              {({ progress }) => (
                <>
                  <span>{movementPassed ? '✓ Movement test passed!' : '✋ Test My Movement — hold here'}</span>
                  {!movementPassed && (
                    <DwellProgress value={progress} size={52} stroke={6} trackColor="rgba(124,91,255,0.2)" className="shrink-0" />
                  )}
                </>
              )}
            </DwellButton>

            <DwellButton
              onSelect={() => navigate('/categories')}
              disabled={!canStart}
              className={cn(
                'min-h-[4.5rem] rounded-[1.5rem] px-7 text-left text-[1.6rem] font-bold',
                canStart ? 'bg-brand text-white' : 'bg-brand-locked text-ink',
              )}
            >
              {canStart ? 'Start Learning →' : '🔒 Start Learning →'}
            </DwellButton>
            <p className="-mt-2 text-center text-[0.95rem] text-muted">
              {canStart ? 'All set! Hold your hand on Start Learning.' : 'Locked until hand tracking and movement test succeed'}
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
