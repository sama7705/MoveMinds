import { useCamera } from '../camera/CameraContext';
import { useTrackingState } from '../gesture/hooks';
import { cn } from '../lib/cn';

/** Tracking-status label from the Figma header: coral = not ready, green = hand detected. */
export function StatusPill() {
  const state = useTrackingState();
  const { status } = useCamera();

  const { label, tone } = (() => {
    switch (state) {
      case 'dev':
        return { label: 'Developer mouse mode', tone: 'dev' as const };
      case 'detected':
        return { label: 'Hand detected!', tone: 'ok' as const };
      case 'looking':
        return { label: 'Looking for hand', tone: 'warn' as const };
      case 'lost':
        return { label: 'Hand lost', tone: 'warn' as const };
      case 'recalibrate':
        return { label: 'Recalibration needed', tone: 'warn' as const };
      case 'starting':
        return { label: status === 'requesting' ? 'Waiting for camera…' : 'Starting hand tracking…', tone: 'warn' as const };
      case 'tracker-error':
        return { label: 'Hand tracking unavailable', tone: 'warn' as const };
      default:
        return { label: status === 'idle' ? 'Camera off' : 'Camera not allowed', tone: 'warn' as const };
    }
  })();

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex h-[3.25rem] min-w-[13.5rem] items-center gap-3 rounded-full px-6 text-[1.1rem] font-medium text-ink',
        tone === 'ok' && 'bg-success',
        tone === 'warn' && 'bg-coral',
        tone === 'dev' && 'bg-lilac',
      )}
    >
      <span className="h-3 w-3 shrink-0 rounded-full bg-ink" aria-hidden />
      {label}
    </div>
  );
}
