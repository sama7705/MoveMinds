import type { Level } from '../data/content';
import { LEVEL_LABEL } from '../learning/rules';
import { cn } from '../lib/cn';

const TONE: Record<Level, string> = { easy: 'bg-mint', medium: 'bg-sun', hard: 'bg-rose' };

/** Small child-friendly difficulty indicator (🌱 Easy · 🌿 Medium · 🌳 Hard). */
export function LevelBadge({ level, className }: { level: Level; className?: string }) {
  const l = LEVEL_LABEL[level];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[1rem] font-semibold text-ink', TONE[level], className)} data-testid="level-badge">
      <span aria-hidden>{l.icon}</span> {l.name}
    </span>
  );
}
