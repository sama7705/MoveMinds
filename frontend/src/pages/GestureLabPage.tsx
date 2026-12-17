// DEVELOPMENT ONLY (/dev/gestures). Lazy-loaded behind DEV_TOOLS, so it is not in production
// builds and never part of student gameplay. Demonstrates backend DollarPy recognition live:
// skeleton preview, recognised gestures with their DollarPy score/distance and duration, and
// every rejected or suppressed movement with the reason.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCamera } from '../camera/CameraContext';
import { DwellButton } from '../components/DwellButton';
import { LandmarkOverlay } from '../components/LandmarkOverlay';
import { useStoreSelector } from '../gesture/store';
import { useGestureEvents, useRealtime, useRealtimeSession } from '../realtime/RealtimeContext';
import type { GestureEventMessage } from '../realtime/protocol';
import { cn } from '../lib/cn';
import { useComfort } from '../settings/ComfortContext';

const GESTURES = [
  { name: 'wave_left', how: 'Wave your LEFT hand side to side (2+ times)' },
  { name: 'wave_right', how: 'Wave your RIGHT hand side to side (2+ times)' },
  { name: 'draw_circle', how: 'Draw a big circle in the air with either hand' },
  { name: 'raise_hand', how: 'Hold a hand up above your shoulder (posture rule, not DollarPy)' },
];

export default function GestureLabPage() {
  const navigate = useNavigate();
  const { stream } = useCamera();
  const { settings } = useComfort();
  const { store } = useRealtime();
  const status = useStoreSelector(store, (s) => s.status);
  const movements = useStoreSelector(store, (s) => s.movements);
  const classifiers = useStoreSelector(store, (s) => s.classifiers);
  const [log, setLog] = useState<GestureEventMessage[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);

  // ?take=real1/wave_right labels this session's recordings (backend MOVEMIND_RECORD_DIR subfolder).
  const take = new URLSearchParams(window.location.search).get('take');
  useRealtimeSession(take ? { mode: 'gesture-lab', take } : { mode: 'gesture-lab' });
  useGestureEvents((e) => setLog((l) => [e, ...l].slice(0, 8)));

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.srcObject = stream;
    if (stream) void v.play().catch(() => {});
  }, [stream]);

  const last = log[0];

  return (
    <main className="px-6 py-6 lg:px-12" data-testid="gesture-lab">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-[2.2rem] font-bold text-ink">Gesture lab</h1>
          <p className="text-muted">
            Developer only · backend socket: <b>{status}</b> ·{' '}
            {classifiers.map((c) => `${c.name}${c.implemented ? '' : ' (not implemented)'}`).join(', ') || 'no classifiers yet'}
            {take && <> · take: <b data-testid="lab-take">{take}</b></>}
          </p>
        </div>
        {/* Hand-hold exits; the camera stream lives in CameraContext, so it keeps running. */}
        <div className="flex gap-3">
          <DwellButton data-testid="lab-back" onSelect={() => navigate('/rationale')} className="min-h-[3.5rem] rounded-2xl bg-white px-6 text-[1.1rem] font-bold text-ink">
            ← Back
          </DwellButton>
          <DwellButton data-testid="lab-home" onSelect={() => navigate('/')} className="min-h-[3.5rem] rounded-2xl bg-white px-6 text-[1.1rem] font-bold text-ink">
            ⌂ Home
          </DwellButton>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-[1fr_30rem]">
        <section>
          <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-lilac">
            <video ref={videoRef} muted playsInline className={cn('absolute inset-0 h-full w-full object-cover', settings.mirror && '-scale-x-100')} />
            {stream && <LandmarkOverlay videoRef={videoRef} />}
            {last && (
              <p className="absolute left-4 top-4 rounded-2xl bg-white/90 px-5 py-3 text-[1.6rem] font-bold text-ink" data-testid="lab-last-gesture">
                {last.name}
                <span className="ml-3 text-[1rem] font-normal text-muted">
                  {last.classifier}
                  {last.score !== null && ` · score ${last.score.toFixed(2)} · distance ${last.details.distance}`}
                  {last.details.durationMs !== undefined && ` · ${last.details.durationMs} ms`}
                </span>
              </p>
            )}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-3 text-[1rem] text-ink">
            {GESTURES.map((g) => (
              <li key={g.name} className="rounded-2xl bg-white px-4 py-3">
                <b>{g.name}</b>
                <br />
                <span className="text-muted">{g.how}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[0.9rem] text-muted">
            Score = DollarPy similarity to the closest template (0–1). It is not a probability and the thresholds are calibrated on
            synthetic data only.
          </p>
        </section>

        <section className="rounded-3xl bg-white p-5 text-[0.95rem] text-ink">
          <h2 className="text-[1.3rem] font-bold">Recognised</h2>
          {log.length === 0 && <p className="text-muted">Nothing yet.</p>}
          <ol data-testid="lab-gestures">
            {log.map((e) => (
              <li key={`${e.classifier}-${e.t}-${e.name}`}>
                {e.name} · {e.classifier}
                {e.score !== null && ` · ${e.score.toFixed(2)}`} {e.details.side && `· ${e.details.side}`}
              </li>
            ))}
          </ol>
          <h2 className="mt-4 text-[1.3rem] font-bold">All movements</h2>
          <table className="w-full text-left text-[0.85rem] [&_td]:py-0.5 [&_td]:pr-3 [&_th]:pr-3" data-testid="lab-movements">
            <thead>
              <tr className="text-muted">
                <th>hand</th>
                <th>result</th>
                <th>class</th>
                <th>score</th>
                <th>ms</th>
                <th>reason</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={`${m.side}-${m.t}`} className={m.result === 'recognized' ? 'font-bold' : ''}>
                  <td>{m.side}</td>
                  <td>{m.result}</td>
                  <td>{m.label ?? '—'}</td>
                  <td>{m.score?.toFixed(2) ?? '—'}</td>
                  <td>{m.durationMs}</td>
                  <td>{m.reason ?? (m.gesture ?? '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
