import { useEffect, useState } from 'react';
import { useStoreSelector } from '../gesture/store';
import { COMMAND_INFO, interactionStore, TECHNIQUE_INFO } from './commands';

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
      <p className="mt-1 text-[0.95rem] text-white/75">
        {TECHNIQUE_INFO[shown.technique].icon} {TECHNIQUE_INFO[shown.technique].label} · DollarPy shape: {shown.templateClass ?? '?'}
        {shown.distance != null && ` · distance ${shown.distance.toFixed(2)}`}
      </p>
    </div>
  );
}
