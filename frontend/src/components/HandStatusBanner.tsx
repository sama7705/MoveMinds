import { useTrackingState } from '../gesture/hooks';

/** Hand Lost / Recalibration Needed feedback, shown on every screen. Not interactive. */
export function HandStatusBanner() {
  const state = useTrackingState();
  if (state !== 'lost' && state !== 'recalibrate') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-28 z-30 max-w-[44rem] -translate-x-1/2 rounded-3xl bg-coral px-7 py-4 text-center text-ink shadow-lg"
    >
      {state === 'lost' ? (
        <p className="text-[1.3rem] font-bold">✋ We lost your hand — hold it up to the camera</p>
      ) : (
        <>
          <p className="text-[1.3rem] font-bold">🔄 Recalibration needed</p>
          <p className="mt-1 text-[1.1rem]">
            Step back so your upper body is in the camera, face your palm to the screen and raise one hand.
          </p>
        </>
      )}
    </div>
  );
}
