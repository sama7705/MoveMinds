import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SIMULATION } from '../config';
import { createSimulatedStream } from '../gesture/SimulatedHandTracker';

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'not-found'
  | 'in-use'
  | 'insecure'
  | 'unsupported'
  | 'disconnected'
  | 'error';

interface CameraContextValue {
  status: CameraStatus;
  stream: MediaStream | null;
  /** Grown-up-friendly explanation of the current error, if any. */
  errorMessage: string | null;
  start(): Promise<void>;
  stop(): void;
}

export const CAMERA_ERROR_STATES: CameraStatus[] = ['denied', 'not-found', 'in-use', 'insecure', 'unsupported', 'disconnected', 'error'];
/** Problems that can fix themselves (camera plugged back in, other app closed): retried automatically. */
const RETRY_STATES: CameraStatus[] = ['not-found', 'in-use', 'disconnected', 'error'];
const RETRY_MS = 3000;

const MESSAGES: Partial<Record<CameraStatus, string>> = {
  denied:
    'Camera access is blocked. Click the camera icon in the browser address bar, choose “Allow”. MoveMinds continues by itself as soon as the camera is allowed.',
  'not-found': 'No camera was found. Plug in a webcam (or turn on the built-in one), MoveMinds finds it by itself.',
  'in-use': 'The camera is being used by another app (like a video call). Close that app; MoveMinds starts again by itself.',
  insecure: 'The camera only works on a secure page. Open MoveMinds from http://localhost or an https:// address.',
  unsupported: 'This browser cannot use the camera. Please use the latest Chrome, Edge or Firefox.',
  disconnected: 'The camera stopped. Check that it is still plugged in; MoveMinds reconnects by itself.',
  error: 'Something went wrong starting the camera. MoveMinds keeps trying by itself.',
};

function classify(err: unknown): CameraStatus {
  const name = err instanceof DOMException ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'not-found';
    case 'NotReadableError':
    case 'AbortError':
      return 'in-use';
    default:
      return 'error';
  }
}

const CameraContext = createContext<CameraContextValue | null>(null);

/**
 * One camera stream for the whole app, started at launch and kept across route changes.
 * Every screen (preview, tracker, setup) reads this same stream; nothing restarts it per page.
 */
export function CameraProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pendingRef = useRef(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
    setStatus('idle');
  }, []);

  /** `quiet`: automatic retry, keeps the current error on screen instead of flashing "requesting". */
  const start = useCallback(async ({ quiet = false }: { quiet?: boolean } = {}) => {
    if (streamRef.current || pendingRef.current) return;
    if (SIMULATION) {
      streamRef.current = createSimulatedStream();
      setStream(streamRef.current);
      return setStatus('active');
    }
    if (!window.isSecureContext) return setStatus('insecure');
    if (!navigator.mediaDevices?.getUserMedia) return setStatus('unsupported');

    pendingRef.current = true;
    if (!quiet) setStatus('requesting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      s.getVideoTracks()[0]?.addEventListener('ended', () => {
        streamRef.current = null;
        setStream(null);
        setStatus('disconnected');
      });
      streamRef.current = s;
      setStream(s);
      setStatus('active');
    } catch (err) {
      setStatus(classify(err));
    } finally {
      pendingRef.current = false;
    }
  }, []);

  // Start the camera as soon as the app opens. Browsers show their own permission prompt on
  // the first visit (the one step a grown-up may need to approve); once allowed, later visits
  // start straight away with no input at all.
  useEffect(() => {
    void start();
    let permission: PermissionStatus | undefined;
    const onChange = () => {
      // A grown-up unblocked the camera in browser settings: continue without any click.
      if (permission?.state === 'granted' && !streamRef.current) void start();
    };
    navigator.permissions
      ?.query({ name: 'camera' as PermissionName })
      .then((p) => {
        permission = p;
        p.addEventListener('change', onChange);
      })
      .catch(() => {});
    return () => {
      permission?.removeEventListener('change', onChange);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [start]);

  // No hand tracking while the camera is down, so recovery must not need a button: retry quietly
  // on a timer and whenever a camera is plugged in. (A denied permission is handled above.)
  useEffect(() => {
    if (!RETRY_STATES.includes(status)) return;
    const retry = () => void start({ quiet: true });
    const timer = setInterval(retry, RETRY_MS);
    navigator.mediaDevices?.addEventListener?.('devicechange', retry);
    return () => {
      clearInterval(timer);
      navigator.mediaDevices?.removeEventListener?.('devicechange', retry);
    };
  }, [status, start]);

  const value = useMemo(
    () => ({ status, stream, errorMessage: MESSAGES[status] ?? null, start, stop }),
    [status, stream, start, stop],
  );

  return <CameraContext.Provider value={value}>{children}</CameraContext.Provider>;
}

export function useCamera() {
  const ctx = useContext(CameraContext);
  if (!ctx) throw new Error('useCamera must be used inside CameraProvider');
  return ctx;
}
