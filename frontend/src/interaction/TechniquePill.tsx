import { useStoreSelector } from '../gesture/store';
import { visionStore } from '../vision/VisionClient';
import { interactionStore, TECHNIQUE_INFO } from './commands';

/** Small header badge: which interaction technique is active (and the object tracker's state). */
export function TechniquePill() {
  const technique = useStoreSelector(interactionStore, (s) => s.technique);
  const vision = useStoreSelector(visionStore, (s) => `${s.status}|${s.tracking}|${s.lockedLabel}|${s.message}`);
  if (technique === 'hand') return null;
  const [status, tracking, label, message] = vision.split('|');
  const info = TECHNIQUE_INFO[technique];
  let detail = 'swipe or circle';
  if (technique === 'object') {
    detail =
      status === 'running'
        ? tracking === 'tracking' && label !== 'null'
          ? `tracking ${label}`
          : tracking === 'lost'
            ? 'object lost…'
            : 'show a ball, cup, bottle or fruit'
        : status === 'connecting'
          ? 'starting…'
          : message !== 'null'
            ? message
            : status;
  }
  return (
    <span data-testid="technique-pill" className="inline-flex max-w-[26rem] items-center gap-2 truncate rounded-full bg-sun-soft px-4 py-2 text-[1rem] font-semibold text-ink">
      <span aria-hidden>{info.icon}</span> {info.label}: {detail}
    </span>
  );
}
