import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { LevelBadge } from '../components/LevelBadge';
import { DwellButton } from '../components/DwellButton';
import { useResults } from '../game/ResultsContext';
import { resultHeadline } from '../game/session';
import { cn } from '../lib/cn';
import { useStoreSelector } from '../gesture/store';
import { interactionStore } from '../interaction/commands';
import { useGestureCommands } from '../interaction/useGestureCommands';

export function ResultsPage() {
  const navigate = useNavigate();
  const { lastResult: r } = useResults();
  const swiping = useStoreSelector(interactionStore, (s) => s.technique !== 'hand');
  const [focus, setFocus] = useState(0);
  const actions = r
    ? [
        { label: 'Play Again', go: () => navigate(`/play/${r.categoryId}`) },
        { label: 'Choose Another Category', go: () => navigate('/categories') },
        { label: 'Back to Home', go: () => navigate('/') },
      ]
    : [];
  const move = (step: number) => {
    const next = (focus + step + actions.length) % actions.length;
    setFocus(next);
    return `Highlighted ${actions[next].label}`;
  };
  useGestureCommands({
    swipe_left: () => (r ? move(-1) : null),
    swipe_right: () => (r ? move(1) : null),
    swipe_up: () => {
      if (!r) return null;
      actions[focus].go();
      return actions[focus].label;
    },
  });
  const ring = (i: number) => swiping && focus === i && 'ring-[6px] ring-brand shadow-xl shadow-brand/30';
  if (!r) return <Navigate to="/categories" replace />;
  const { title, subtitle } = resultHeadline(r);

  return (
    <>
      <AppHeader />
      <main className="grid grid-cols-1 gap-8 xl:grid-cols-[1fr_41rem] px-6 lg:px-[4.25rem] pb-12 pt-8">
        <section className="pt-10">
          <h1 className="text-[4.25rem] font-bold leading-none tracking-tight text-brand">{title}</h1>
          <p className="mt-4 text-[1.75rem] font-bold text-ink">{subtitle}</p>

          {r.level && r.nextLevel && (
            <p className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-white px-5 py-3 text-[1.3rem] text-ink" data-testid="level-change">
              {r.levelChange === 'up' ? '🚀' : r.levelChange === 'down' ? '🤗' : '👍'}
              <span>{r.levelReason}</span>
              <span className="flex items-center gap-2 text-[1.05rem] text-muted">
                <LevelBadge level={r.level} /> → <LevelBadge level={r.nextLevel} />
              </span>
            </p>
          )}

          <p className="mt-12 flex min-h-[4.5rem] gap-1 text-[3.5rem] leading-none" aria-label={`${r.stars} stars earned`}>
            {Array.from({ length: r.stars }, (_, i) => (
              <span key={i} className="animate-pop" style={{ animationDelay: `${i * 120}ms` }} aria-hidden>
                ⭐
              </span>
            ))}
          </p>

          <div className="mt-10 grid grid-cols-3 gap-5">
            <Stat className="bg-mint" label="Correct" value={`${r.correct} out of ${r.total}`} />
            <Stat className="bg-sun-soft" label="Stars earned" value={`⭐ ${r.stars}`} />
            <Stat className="bg-sky-card" label="Accuracy" value={`${r.accuracy}%`} />
          </div>

          <div className="mt-12 flex flex-wrap gap-5">
            <DwellButton
              onSelect={() => navigate(`/play/${r.categoryId}`)}
              className={cn('min-h-[4.5rem] rounded-[1.5rem] bg-brand px-8 text-[1.6rem] font-bold text-white', ring(0))}
            >
              ↻ Play Again
            </DwellButton>
            <DwellButton
              onSelect={() => navigate('/categories')}
              className={cn('min-h-[4.5rem] rounded-[1.5rem] bg-sky px-8 text-[1.6rem] font-bold text-ink', ring(1))}
            >
              ✋ Choose Another Category
            </DwellButton>
          </div>
          <DwellButton
            onSelect={() => navigate('/')}
            className={cn('mt-5 min-h-[4.5rem] rounded-[1.5rem] bg-white px-8 text-[1.6rem] font-bold text-ink', ring(2))}
          >
            ⌂ Back to Home
          </DwellButton>
        </section>

        <section className="rounded-[2rem] bg-white p-8" aria-labelledby="review-title">
          <h2 id="review-title" className="mb-7 text-[2rem] font-bold text-ink">Your answers</h2>
          <ol className="flex flex-col gap-5">
            {r.answers.map((a, i) => (
              <li
                key={a.questionId}
                className={cn('flex min-h-[5.25rem] flex-wrap items-center gap-x-4 rounded-2xl px-5 py-3 text-[1.2rem] text-ink', a.isCorrect ? 'bg-mint' : 'bg-rose')}
              >
                <span>
                  {i + 1}. {a.prompt}
                </span>
                {a.isCorrect ? (
                  <span>✓ You chose {a.chosen}</span>
                ) : (
                  <span>
                    You chose {a.chosen} · Answer: <b>{a.correct}</b>
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      </main>
    </>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className: string }) {
  return (
    <div className={cn('rounded-[1.75rem] px-6 py-7', className)}>
      <p className="text-[1.15rem] text-muted">{label}</p>
      <p className="mt-3 whitespace-nowrap text-[1.9rem] font-bold text-ink">{value}</p>
    </div>
  );
}
