import { CAMERA_ERROR_STATES, useCamera } from '../camera/CameraContext';
import { DEV_TOOLS } from '../config';
import { useComfort } from '../settings/ComfortContext';
import { cn } from '../lib/cn';
import { DwellButton } from './DwellButton';

/**
 * The one unavoidable non-gesture step: browsers only let a person (not the page) grant
 * camera access. This card explains it as a one-time grown-up task. It is not game input —
 * once the camera is allowed it disappears and everything else is hands-free.
 */
export function CameraPermissionHelp({ className }: { className?: string }) {
  const { status, errorMessage, start } = useCamera();
  const { settings, update } = useComfort();
  if (settings.devMode) return null;

  const requesting = status === 'requesting';
  const failed = CAMERA_ERROR_STATES.includes(status);
  if (!requesting && !failed) return null;

  return (
    <div role="alert" className={cn('rounded-3xl border-2 border-sun bg-white p-6 shadow-lg', className)}>
      <p className="text-[0.95rem] font-bold uppercase tracking-wide text-brand">For a grown-up · one-time camera step</p>
      {requesting ? (
        <p className="mt-2 text-[1.15rem] leading-relaxed text-ink">
          Your browser is asking to use the camera. Please press <b>Allow</b> in the browser's pop-up. After that, your
          child plays with hand movements only — no mouse or keyboard needed, and the browser remembers this next time.
        </p>
      ) : (
        <>
          <p className="mt-2 text-[1.15rem] leading-relaxed text-ink">{errorMessage}</p>
          <p className="mt-1 text-[0.95rem] text-muted">
            Hand control is paused while the camera is off. The browser's own camera prompt and settings can only be
            answered by a grown-up with a mouse, touch or keyboard; MoveMinds never needs them during play.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <DwellButton
              onSelect={() => void start()}
              adultClick
              className="min-h-[3.5rem] rounded-2xl bg-brand px-6 text-[1.15rem] font-bold text-white"
            >
              ↻ Try again
            </DwellButton>
            {DEV_TOOLS && (
              <DwellButton
                onSelect={() => update({ devMode: true })}
                adultClick
                className="min-h-[3.5rem] rounded-2xl bg-lavender px-6 text-[1.05rem] font-semibold text-ink"
              >
                Developer mouse mode (testing only)
              </DwellButton>
            )}
          </div>
        </>
      )}
    </div>
  );
}
