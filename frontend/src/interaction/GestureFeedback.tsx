import { useEffect, useState } from 'react';
import { useStoreSelector } from '../gesture/store';
import { useRealtime } from '../realtime/RealtimeContext';
import { visionStore } from '../vision/VisionClient';
import { COMMAND_INFO, interactionStore, TECHNIQUE_INFO } from './commands';
import { retryHint } from './retryHint';

/**
 * Visible feedback for every recognised command: which movement, what it did, and the DollarPy
 * evidence (shape class and distance; the distance is a match distance, not a probability).
 */
export function GestureFeedback() {
  const last = useStoreSelector(interactionStore, (s) => s.last);
  const [shown, setShown] = useState<typeof last>(null);

  useEffect(() => {
    if (!last) return;
    setShown(last);
    const timer = setTimeout(() => setShown(null), 2200);
    return () => clearTimeout(timer);
  }, [last]);

  // Heuristic evaluation H-02: say so when a real attempt could not be read.
  const technique = useStoreSelector(interactionStore, (s) => s.technique);
  const { store } = useRealtime();
  const skeletonLast = useStoreSelector(store, (s) => s.movements[0]);
  const objectLast = useStoreSelector(visionStore, (s) => s.movements[0]);
  const latest = technique === 'skeleton' ? skeletonLast : technique === 'object' ? objectLast : undefined;
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    const text = retryHint(latest as { result?: string; reason?: string | null } | undefined);
    if (!text) return;
    setHint(text);
    const timer = setTimeout(() => setHint(null), 2500);
    return () => clearTimeout(timer);
  }, [latest]);

  if (!shown && hint)
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="gesture-retry"
        className="pointer-events-none fixed left-1/2 top-24 z-[60] -translate-x-1/2 rounded-[1.75rem] bg-white px-8 py-4 text-center text-ink shadow-2xl ring-2 ring-sun"
      >
        <p className="text-[1.5rem] font-bold">🤔 I didn&apos;t catch that. {hint}</p>
      </div>
    );
  if (!shown) return null;
  const info = COMMAND_INFO[shown.command];
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="gesture-feedback"
      className="pointer-events-none fixed left-1/2 top-24 z-[60] -translate-x-1/2 animate-pop rounded-[1.75rem] bg-ink/90 px-8 py-4 text-center text-white shadow-2xl"
    >
      <p className="text-[1.9rem] font-bold">
        <span aria-hidden>{info.icon}</span> {info.label}
        {shown.action ? <span className="text-sun"> → {shown.action}</span> : <span className="text-white/70"> (nothing to do here)</span>}
      </p>
      {/* Heuristic evaluation H-12: recognizer evidence is for the demo/evaluation (dev builds), not for children. */}
      {import.meta.env.DEV && (
        <p className="mt-1 text-[0.95rem] text-white/75">
        {TECHNIQUE_INFO[shown.technique].icon} {TECHNIQUE_INFO[shown.technique].label} · DollarPy shape: {shown.templateClass ?? '?'}
          {shown.distance != null && ` · distance ${shown.distance.toFixed(2)}`}
        </p>
      )}
    </div>
  );
}
