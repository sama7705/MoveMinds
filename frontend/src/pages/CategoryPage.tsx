import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { DwellButton } from '../components/DwellButton';
import { DwellProgress } from '../components/DwellProgress';
import { CATEGORIES } from '../data/content';
import { LevelBadge } from '../components/LevelBadge';
import { useLearning, useLearningState } from '../learning/LearningContext';
import { useSettings } from '../learning/useSettings';
import { useStoreSelector } from '../gesture/store';
import { interactionStore } from '../interaction/commands';
import { useGestureCommands } from '../interaction/useGestureCommands';
import { cn } from '../lib/cn';

export function CategoryPage() {
  const navigate = useNavigate();
  const learner = useLearningState((s) => s.learner);
  const levels = useLearningState((s) => s.progress);
  const context = useLearningState((s) => s.context);
  const learning = useLearning();
  const settings = useSettings();
  // Individual context: only the subjects this student may open (all four unless the teacher assigned some).
  const subjects = CATEGORIES.filter((c) => !context || context.subjects.includes(c.id));
  const guestBlocked = learner.guest && settings?.allowGuest === false;
  const swiping = useStoreSelector(interactionStore, (s) => s.technique !== 'hand');
  const [focus, setFocus] = useState(0);
  const at = Math.min(focus, Math.max(0, subjects.length - 1));
  const move = (step: number) => {
    if (guestBlocked || !subjects.length) return null;
    const next = (at + step + subjects.length) % subjects.length;
    setFocus(next);
    return `Highlighted ${subjects[next].title}`;
  };
  useGestureCommands({
    swipe_left: () => move(-1),
    swipe_right: () => move(1),
    swipe_up: () => {
      if (guestBlocked || !subjects[at]) return null;
      navigate(`/play/${subjects[at].id}`);
      return `Opened ${subjects[at].title}`;
    },
  });

  return (
    <>
      <AppHeader showHome />
      <main className="px-6 lg:px-[4.25rem] pb-10 pt-8">
        <h1 className="text-[3.25rem] font-bold leading-tight text-ink">What Do You Want to Learn?</h1>
        <p className="mt-2 text-[1.4rem] text-muted">
          {swiping
            ? '👈 👉 Swipe to pick a subject · 👆 Swipe up to open it (or hold your hand on a card)'
            : '✋ Move your hand over a card and hold until the purple circle fills.'}
        </p>
        <p className="mt-2 text-[1.15rem] text-muted" data-testid="learner-line">
          {learner.guest
            ? '🙂 Playing as Guest (no device): levels are kept only until this tab is closed.'
            : `${learner.avatar} Playing as ${learner.name} (${learner.userId}): your levels are saved for next time.`}
        </p>
        {context?.assignedByTeacher && (
          <p className="mt-3 inline-block rounded-full bg-sun-soft px-5 py-2 text-[1.15rem] font-semibold text-ink" data-testid="assigned-banner">
            📝 Your teacher{context.teacherName ? `, ${context.teacherName},` : ''} chose these activities for you.
          </p>
        )}
        {guestBlocked && (
          <p role="alert" className="mt-6 rounded-3xl bg-sun px-8 py-6 text-[1.5rem] font-semibold text-ink" data-testid="guest-blocked">
            👋 Ask your teacher to choose your name first (hold the 👤 Player button at the top).
          </p>
        )}

        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-2">
          {!guestBlocked && subjects.map((c, i) => {
            const { level, byTeacher } = learning.levelFor(c.id);
            return (
            <DwellButton
              key={c.id}
              onSelect={() => navigate(`/play/${c.id}`)}
              aria-label={`${c.title}: ${c.description}`}
              data-focused={(swiping && i === at) || undefined}
              className={cn('flex min-h-[14rem] items-center gap-9 rounded-[2rem] bg-white p-8 text-left', swiping && i === at && 'ring-[6px] ring-brand shadow-xl shadow-brand/30')}
            >
              {({ progress }) => (
                <>
                  <span className={`grid h-[9rem] w-[9.75rem] shrink-0 place-items-center rounded-[1.75rem] text-[4.25rem] ${c.tileClass}`} aria-hidden>
                    {c.icon}
                  </span>
                  <span className="flex flex-col items-start gap-3">
                    <span className="flex flex-wrap items-center gap-3 text-[2rem] font-bold text-ink">
                      {c.title} <LevelBadge level={level} />
                      {byTeacher && <span className="rounded-full bg-sun-soft px-3 py-1 text-[0.95rem] font-semibold">set by teacher</span>}
                    </span>
                    <span className="text-[1.3rem] text-muted">{c.description}</span>
                    {levels[c.id].rounds > 0 && <span className="text-[1.05rem] text-muted">{levels[c.id].reason}</span>}
                    <span className="mt-1 inline-flex items-center gap-2 rounded-full bg-lavender px-4 py-2 text-[1.05rem] text-ink">
                      {progress > 0 ? <DwellProgress value={progress} size={22} stroke={4} /> : '✋'} Hold to select
                    </span>
                  </span>
                </>
              )}
            </DwellButton>
            );
          })}
        </div>

        <p className="mt-16 text-[1.25rem] text-muted">Purple ring = selection progress • Green status = tracking active</p>
      </main>
    </>
  );
}
