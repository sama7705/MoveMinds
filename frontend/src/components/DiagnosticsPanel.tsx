// DEVELOPMENT ONLY. Lazy-loaded behind DEV_TOOLS, so it is not part of production builds.
// Toggle with ?diag=1 or Ctrl+Shift+L. Purely informational: it ignores the pointer and the
// hand cursor passes through it. The live feed is also on window.__movemindFeed for the console.
import { useEffect, useState } from 'react';
import { BODY } from '../config';
import { BODY_LANDMARK, isVisible } from '../gesture/bodySkeleton';
import { useGesture } from '../gesture/GestureContext';
import type { TrackingFrame } from '../gesture/LandmarkFeed';
import type { GestureSnapshot } from '../gesture/store';
import { useRealtime, type RealtimeSnapshot } from '../realtime/RealtimeContext';

const HAND_NAMES = ['wrist', 'thumb_cmc', 'thumb_mcp', 'thumb_ip', 'thumb_tip', 'index_mcp', 'index_pip', 'index_dip', 'index_tip', 'middle_mcp', 'middle_pip', 'middle_dip', 'middle_tip', 'ring_mcp', 'ring_pip', 'ring_dip', 'ring_tip', 'pinky_mcp', 'pinky_pip', 'pinky_dip', 'pinky_tip'];
const BODY_NAMES = Object.keys(BODY_LANDMARK);

const f = (v: number) => v.toFixed(2);

export default function DiagnosticsPanel() {
  const { store, feed } = useGesture();
  const realtime = useRealtime();
  const [open, setOpen] = useState(() => new URLSearchParams(window.location.search).get('diag') === '1');
  const [view, setView] = useState<{ frame: TrackingFrame | null; snap: GestureSnapshot; rt: RealtimeSnapshot } | null>(null);

  useEffect(() => {
    (window as unknown as Record<string, unknown>).__movemindFeed = feed;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') setOpen((o) => !o);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feed]);

  // Refresh a few times a second; the panel never subscribes at frame rate.
  useEffect(() => {
    if (!open) return;
    const tick = () => setView({ frame: feed.latest(), snap: store.get(), rt: realtime.store.get() });
    tick();
    const id = window.setInterval(tick, 250);
    return () => clearInterval(id);
  }, [open, feed, store, realtime]);

  if (!open || !view) return null;
  const { frame, snap, rt } = view;
  const net = realtime.stats();
  const { stats } = feed;
  const body = snap.body;
  const visibleBody = body ? body.filter((l) => isVisible(l, BODY.minVisibility)).length : 0;

  return (
    <aside
      data-testid="diagnostics-panel"
      className="pointer-events-none fixed left-2 top-2 z-[90] max-h-[calc(100vh-1rem)] w-[23rem] overflow-hidden rounded-xl bg-ink/85 p-3 font-mono text-[11px] leading-tight text-white shadow-xl"
    >
      <p className="mb-1 font-bold">MoveMind diagnostics (dev only · Ctrl+Shift+L)</p>
      <p>
        camera {frame ? `${frame.video.width}×${frame.video.height}` : '—'} · {f(stats.fps)} fps · mirror {String(frame?.mirrored ?? '—')}
      </p>
      <p>
        hand: {snap.trackerStatus} / {snap.handState} / pose {snap.pose ?? '—'} / scroll {snap.scroll.mode} · {f(stats.handMs)} ms
      </p>
      <p>
        body: {snap.bodyTrackerStatus} / {snap.bodyState} · {visibleBody}/33 visible · {f(stats.bodyHz)} Hz · {f(stats.bodyMs)} ms
      </p>

      <p data-testid="diag-socket">
        socket: {rt.status}
        {rt.sessionId && ` · ${rt.sessionId.slice(0, 8)}`}
        {net && ` · sent ${net.framesSent} acked ${net.framesAcked} dropped ${net.framesDropped} · rtt ${net.rttMs ?? '—'} ms · retries ${net.reconnects}`}
      </p>
      {net?.lastError && <p className="text-[#ffb4b4]">last error: {net.lastError}</p>}
      {rt.lastGesture && (
        <p className="text-sun">
          gesture: {rt.lastGesture.name} ({rt.lastGesture.classifier}
          {rt.lastGesture.score !== null && `, score ${rt.lastGesture.score.toFixed(2)}`}) {JSON.stringify(rt.lastGesture.details)}
        </p>
      )}

      {rt.movements.length > 0 && (
        <div className="mt-1" data-testid="diag-movements">
          <p className="font-bold">Movements (DollarPy): result · best class · score · duration</p>
          {rt.movements.slice(0, 5).map((m) => (
            <p key={`${m.side}-${m.t}`} className={m.result === 'recognized' ? 'text-sun' : 'opacity-70'}>
              {m.side[0].toUpperCase()} {m.result}
              {m.gesture && ` ${m.gesture}`} · {m.label ?? '—'} · {m.score?.toFixed(2) ?? '—'} · {m.durationMs} ms
              {m.reason && ` · ${m.reason}`}
            </p>
          ))}
        </div>
      )}

      <div className="mt-2 grid grid-cols-2 gap-x-3">
        <div>
          <p className="font-bold text-sun">Hand (raw x, y, z)</p>
          {snap.landmarks
            ? snap.landmarks.map((l, i) => (
                <p key={i} className="whitespace-nowrap">
                  {String(i).padStart(2)} {HAND_NAMES[i].padEnd(10)} {f(l.x)} {f(l.y)} {f(l.z)}
                </p>
              ))
            : <p>no hand</p>}
        </div>
        <div>
          <p className="font-bold text-sky">Body (raw x, y, vis)</p>
          {body
            ? body.map((l, i) => (
                <p key={i} className={isVisible(l, BODY.minVisibility) ? 'whitespace-nowrap' : 'whitespace-nowrap opacity-40'}>
                  {String(i).padStart(2)} {BODY_NAMES[i].slice(0, 10).padEnd(10)} {f(l.x)} {f(l.y)} {f(l.visibility)}
                </p>
              ))
            : <p>no body</p>}
        </div>
      </div>
    </aside>
  );
}
