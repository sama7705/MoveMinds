// Staff-led face registration for one user: consent → take photo → saved in the user's role folder
// on the server → verify by identifying again. Teachers register their students (and themselves);
// an admin can register anyone. A registered face never replaces the PIN for staff.
import { useEffect, useRef, useState } from 'react';
import { staffApi } from '../api/staff';
import { useCamera } from '../camera/CameraContext';
import { cn } from '../lib/cn';
import { btnDanger, btnLight, btnPrimary, errorMessage, Notice } from '../staff/StaffShell';
import { captureJpeg } from './capture';
import { faceApi, identifyMessage } from './faceApi';

export function FaceRegistration({ userId, name, registered, onChanged }: { userId: string; name: string; registered: number; onChanged: () => void }) {
  const { stream } = useCamera();
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (open && video.current && stream) {
      video.current.srcObject = stream;
      void video.current.play().catch(() => undefined);
    }
  }, [open, stream]);

  async function run(task: () => Promise<string>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ kind: 'ok', text: await task() });
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  const photo = async () => {
    const jpeg = await captureJpeg(stream);
    if (!jpeg) throw new Error('The camera is not ready. Allow the camera and try again.');
    return jpeg;
  };

  const register = () =>
    run(async () => {
      const r = await staffApi.registerFace(userId, await photo(), consent);
      onChanged();
      return `Saved (${r.images} reference photo${r.images === 1 ? '' : 's'}). Now press “Check it works”.`;
    });

  const verify = () =>
    run(async () => {
      const r = await faceApi.identify(await photo());
      if (r.status === 'known' && r.userId === userId) return `Recognised as ${name} (distance ${r.distance.toFixed(2)}).`;
      if (r.status === 'known') throw new Error(`Recognised as someone else (${r.name}). Delete and register again.`);
      throw new Error(identifyMessage(r));
    });

  const forget = () => {
    // Heuristic evaluation H-06: confirm like every other delete in the staff pages.
    if (!window.confirm(`Delete all face photos of ${name}? Face sign-in stops working until you register again.`)) return;
    return run(async () => {
      await staffApi.forgetFace(userId);
      onChanged();
      return 'Face photos deleted.';
    });
  };

  return (
    <div className="mt-3 rounded-2xl bg-canvas p-4" data-testid={`face-${userId}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.95rem] text-ink">
          📷 Face sign-in: <b>{registered ? `${registered} photo${registered === 1 ? '' : 's'} registered` : 'not registered'}</b>
        </p>
        <button type="button" className={btnLight} onClick={() => setOpen(!open)}>
          {open ? 'Close' : registered ? 'Manage face' : 'Register face'}
        </button>
      </div>
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          <video ref={video} muted playsInline className="h-40 w-56 rounded-xl bg-ink object-cover [transform:scaleX(-1)]" aria-label="Camera preview" />
          <label className="flex items-start gap-2 text-[0.95rem] text-ink">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-4" />
            <span>
              {name} (and for a child, their guardian) agreed to face sign-in. The photo stays on this school's computer, is not shared, and can be deleted at any time.
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={cn(btnPrimary)} disabled={busy || !consent} onClick={() => void register()}>
              Take photo &amp; register
            </button>
            <button type="button" className={btnLight} disabled={busy || !registered} onClick={() => void verify()}>
              Check it works
            </button>
            <button type="button" className={btnDanger} disabled={busy || !registered} onClick={() => void forget()}>
              Delete face photos
            </button>
          </div>
          {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        </div>
      )}
    </div>
  );
}

/** Which users have reference photos (refreshed after each change). */
export function useRegisteredFaces(): [Record<string, number>, () => void] {
  const [faces, setFaces] = useState<Record<string, number>>({});
  const [tick, setTick] = useState(0);
  useEffect(() => {
    staffApi
      .registeredFaces()
      .then(setFaces)
      .catch(() => setFaces({}));
  }, [tick]);
  return [faces, () => setTick((t) => t + 1)];
}
