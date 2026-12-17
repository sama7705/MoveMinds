import { useNavigate } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { DwellButton } from '../components/DwellButton';
import { DwellProgress } from '../components/DwellProgress';
import { CATEGORIES } from '../data/content';
import { LevelBadge } from '../components/LevelBadge';
import { useLearningState } from '../learning/LearningContext';

export function CategoryPage() {
  const navigate = useNavigate();
  const learner = useLearningState((s) => s.learner);
  const levels = useLearningState((s) => s.progress);

  return (
    <>
      <AppHeader showHome />
      <main className="px-6 lg:px-[4.25rem] pb-10 pt-8">
        <h1 className="text-[3.25rem] font-bold leading-tight text-ink">What Do You Want to Learn?</h1>
        <p className="mt-2 text-[1.4rem] text-muted">✋ Move your hand over a card and hold until the purple circle fills.</p>
        <p className="mt-2 text-[1.15rem] text-muted" data-testid="learner-line">
          {learner.guest
            ? '🙂 Playing as Guest (no device): levels are kept only until this tab is closed.'
            : `${learner.avatar} Playing as ${learner.name} (${learner.userId}): your levels are saved for next time.`}
        </p>

        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-2">
          {CATEGORIES.map((c) => (
            <DwellButton
              key={c.id}
              onSelect={() => navigate(`/play/${c.id}`)}
              aria-label={`${c.title}: ${c.description}`}
              className="flex min-h-[14rem] items-center gap-9 rounded-[2rem] bg-white p-8 text-left"
            >
              {({ progress }) => (
                <>
                  <span className={`grid h-[9rem] w-[9.75rem] shrink-0 place-items-center rounded-[1.75rem] text-[4.25rem] ${c.tileClass}`} aria-hidden>
                    {c.icon}
                  </span>
                  <span className="flex flex-col items-start gap-3">
                    <span className="flex flex-wrap items-center gap-3 text-[2rem] font-bold text-ink">
                      {c.title} <LevelBadge level={levels[c.id].level} />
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
          ))}
        </div>

        <p className="mt-16 text-[1.25rem] text-muted">Purple ring = selection progress • Green status = tracking active</p>
      </main>
    </>
  );
}
