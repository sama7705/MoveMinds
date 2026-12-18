// Subscribes to what the experiment needs: accepted/ignored commands and every classified movement
// of both techniques (skeleton via /ws/gestures, object via /ws/vision). Game events are logged by
// GameplayPage. Shows a small "Experiment P01 · recording" badge so the observer can see it is on.
import { useEffect } from 'react';
import { onCommand, interactionStore } from '../interaction/commands';
import { useStoreSelector } from '../gesture/store';
import { useRealtime } from '../realtime/RealtimeContext';
import { visionStore } from '../vision/VisionClient';
import { experimentParticipant, flush, logExperiment } from './experimentLog';

type Movement = { result?: string; reason?: string | null; label?: string | null; gesture?: string | null; score?: number | null; durationMs?: number; t?: number };

function movementData(m: Movement, technique: string) {
  return { technique, result: m.result ?? null, reason: m.reason ?? null, shape: m.label ?? null, gesture: m.gesture ?? null, score: m.score ?? null, durationMs: m.durationMs ?? null };
}

export function ExperimentLogger() {
  const participant = experimentParticipant();
  const technique = useStoreSelector(interactionStore, (s) => s.technique);
  const { store } = useRealtime();

  useEffect(() => {
    if (!participant) return;
    logExperiment('session.start', { technique, page: window.location.pathname });
  }, [participant, technique]);

  useEffect(() => {
    if (!participant) return;
    const offCmd = onCommand((r) =>
      logExperiment('command', { command: r.command, action: r.action, technique: r.technique, shape: r.templateClass ?? null, distance: r.distance ?? null, score: r.score ?? null }),
    );
    let lastIgnored = interactionStore.get().ignored;
    const offIgnored = interactionStore.subscribe(() => {
      const s = interactionStore.get();
      if (s.ignored !== lastIgnored) {
        lastIgnored = s.ignored;
        logExperiment('command.ignored', { technique: s.technique });
      }
    });
    let seenSkeleton = store.get().movements[0];
    const offSkeleton = store.subscribe(() => {
      const list = store.get().movements;
      for (const m of list) {
        if (m === seenSkeleton) break;
        logExperiment('movement', movementData(m as Movement, 'skeleton'));
      }
      seenSkeleton = list[0];
    });
    let seenObject = visionStore.get().movements[0];
    const offObject = visionStore.subscribe(() => {
      const list = visionStore.get().movements;
      for (const m of list) {
        if (m === seenObject) break;
        logExperiment('movement', movementData(m as Movement, 'object'));
      }
      seenObject = list[0];
    });
    const onHide = () => void flush();
    window.addEventListener('pagehide', onHide);
    return () => {
      offCmd();
      offIgnored();
      offSkeleton();
      offObject();
      window.removeEventListener('pagehide', onHide);
    };
  }, [participant, store]);

  if (!participant) return null;
  return (
    <span className="pointer-events-none fixed bottom-2 left-2 z-[80] rounded-full bg-ink/80 px-3 py-1 text-[0.8rem] font-semibold text-white" data-testid="experiment-badge">
      ● Experiment {participant} · {technique} · recording
    </span>
  );
}
