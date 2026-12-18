import { logExperiment } from '../experiment/experimentLog';
import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { DwellButton } from '../components/DwellButton';
import { DwellProgress } from '../components/DwellProgress';
import { SESSION_LENGTH } from '../config';
import { getCategory, type Category } from '../data/content';
import { useResults } from '../game/ResultsContext';
import { useGameSession } from '../game/useGameSession';
import { useGesture } from '../gesture/GestureContext';
import { useStoreSelector } from '../gesture/store';
import { useBluetooth } from '../bluetooth/BluetoothContext';
import { LevelBadge } from '../components/LevelBadge';
import { useLearning } from '../learning/LearningContext';
import { useRealtime, useRealtimeSession } from '../realtime/RealtimeContext';
import { cn } from '../lib/cn';
import { playSound } from '../lib/sound';
import { useComfort } from '../settings/ComfortContext';
import { interactionStore } from '../interaction/commands';
import { useGestureCommands } from '../interaction/useGestureCommands';
import { speak } from '../lib/speech';

export function GameplayPage() {
  const { categoryId } = useParams();
  const location = useLocation();
  const category = getCategory(categoryId);
  if (!category) return <Navigate to="/categories" replace />;
  // Keyed on the navigation so “Play Again” on the same category always starts a fresh session.
  return <Game key={location.key} category={category} />;
}

function Game({ category }: { category: Category }) {
  const navigate = useNavigate();
  const { settings } = useComfort();
  const { recordResult } = useResults();
  const learning = useLearning();
  // Context-aware round: five questions at this player's level for this subject, fixed at the start.
  const [round] = useState(() => ({
    ...learning.startRound(category.id, SESSION_LENGTH),
    learner: learning.store.get().learner,
    teacherName: learning.store.get().context?.teacherName ?? null,
  }));
  const game = useGameSession(category.id, SESSION_LENGTH, round.questions);
  // Experiment timing (experiment/experimentLog.ts; only active with ?participant=P01).
  const shownAt = useRef(0);
  const roundStart = useRef(0);
  const [paused, setPaused] = useState(false);
  const realtime = useRealtime();
  const bt = useBluetooth();
  // The player identified by Bluetooth when the round starts owns the round (guest: none).
  const userId = round.learner.guest ? undefined : round.learner.userId;

  // One backend session per game round; landmarks stream while it runs (optional, never blocks play).
  useRealtimeSession(userId ? { categoryId: category.id, level: round.level, userId } : { categoryId: category.id, level: round.level });
  useEffect(() => {
    if (game.question) realtime.sendEvent('question.shown', { questionId: game.question.id, index: game.index });
    if (game.question) {
      shownAt.current = performance.now();
      if (game.index === 0) roundStart.current = shownAt.current;
      logExperiment(game.index === 0 ? 'round.start' : 'question.shown', { subject: category.id, level: round.level, index: game.index, total: game.total });
    }
  }, [game.question, game.index, realtime]);
  useEffect(() => {
    if (game.lastAnswer) realtime.sendEvent('answer', { questionId: game.lastAnswer.questionId, isCorrect: game.lastAnswer.isCorrect });
    if (game.lastAnswer) logExperiment('answer', { subject: category.id, index: game.index, correct: game.lastAnswer.isCorrect, ms: Math.round(performance.now() - shownAt.current) });
  }, [game.lastAnswer, realtime]);

  const answering = game.phase === 'answering' && !paused;
  const technique = useStoreSelector(interactionStore, (s) => s.technique);
  const swiping = technique !== 'hand';
  // Answer highlighted by swipes (both techniques); reset for every new question.
  const [focus, setFocus] = useState(0);
  const [repeatKey, setRepeatKey] = useState(0);
  useEffect(() => setFocus(0), [game.index]);

  // Mood helper (face/MoodRuntime.tsx) offers help: a hint greys out one wrong answer, a break pauses.
  const [hinted, setHinted] = useState<string | null>(null);
  useEffect(() => setHinted(null), [game.index]);
  useEffect(() => {
    const onHelp = (e: Event) => {
      const kind = (e as CustomEvent<'hint' | 'break'>).detail;
      if (kind === 'break') setPaused(true);
      if (kind === 'hint' && game.phase === 'answering') {
        const wrong = game.question.choices.filter((c) => c !== game.question.answer);
        setHinted(wrong[Math.floor(Math.random() * wrong.length)] ?? null);
      }
    };
    window.addEventListener('movemind:help', onHelp);
    return () => window.removeEventListener('movemind:help', onHelp);
  }, [game.phase, game.question]);

  useGestureCommands({
    swipe_left: () => {
      if (!answering || !game.question) return null;
      const n = game.question.choices.length;
      const next = (focus - 1 + n) % n;
      setFocus(next);
      return `Highlighted “${game.question.choices[next]}”`;
    },
    swipe_right: () => {
      if (!answering || !game.question) return null;
      const n = game.question.choices.length;
      const next = (focus + 1) % n;
      setFocus(next);
      return `Highlighted “${game.question.choices[next]}”`;
    },
    swipe_up: () => {
      if (paused) {
        setPaused(false);
        return 'Back to the game';
      }
      if (answering && game.question) {
        const choice = game.question.choices[Math.min(focus, game.question.choices.length - 1)];
        game.select(choice);
        return `Chose “${choice}”`;
      }
      if (game.phase === 'feedback') {
        game.next();
        return game.index === game.total - 1 ? 'Showing your results' : 'Next question';
      }
      return null;
    },
    circle: () => {
      if (!game.question) return null;
      setRepeatKey((k) => k + 1);
      if (settings.sounds) speak(game.question.prompt);
      return 'Question repeated';
    },
  });

  useEffect(() => {
    if (game.lastAnswer && settings.sounds) playSound(game.lastAnswer.isCorrect ? 'correct' : 'wrong');
  }, [game.lastAnswer, settings.sounds]);

  useEffect(() => {
    if (game.result) {
      logExperiment('round.end', { subject: category.id, level: round.level, correct: game.result.correct, total: game.result.total, ms: Math.round(performance.now() - roundStart.current) });
      if (userId) bt.finishSession();
      const outcome = learning.finishRound(category.id, {
        level: round.level,
        correct: game.result.correct,
        total: game.result.total,
        questionIds: game.result.answers.map((a) => a.questionId),
      });
      recordResult({
        ...game.result,
        ...(userId && { userId }),
        level: round.level,
        nextLevel: outcome.nextLevel,
        levelChange: outcome.change,
        levelReason: outcome.reason,
      });
      navigate('/results', { replace: true });
    }
  }, [game.result, recordResult, navigate, userId, bt, learning, round.level, category.id]);

  if (!game.question) return null;
  const q = game.question;
  const isLast = game.index === game.total - 1;

  return (
    <>
      <AppHeader />
      <main className="px-6 pb-6 pt-8 lg:px-[4.25rem] [@media(max-height:820px)]:pt-5">
        {/* Session bar */}
        <div className="flex flex-wrap items-center gap-6 lg:gap-10">
          <h1 className="shrink-0 text-[2.1rem] lg:w-[24rem] font-bold text-ink">
            <span aria-hidden>{category.icon}</span> {category.title}
          </h1>
          <div className="min-w-[16rem] flex-1" aria-label={`Question ${game.index + 1} of ${game.total}`}>
            <p className="flex items-center gap-3 text-[1.3rem] text-muted">
              Question {game.index + 1} of {game.total}
              <LevelBadge level={round.level} />
            </p>
            <div className="mt-3 h-4 overflow-hidden rounded-full bg-lavender">
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-500"
                style={{ width: `${((game.index + (game.phase === 'feedback' ? 1 : 0)) / game.total) * 100}%` }}
              />
            </div>
          </div>
          <div className="flex h-[4.5rem] min-w-[10rem] items-center gap-3 rounded-[1.5rem] bg-sun px-8 text-[1.8rem] font-bold text-ink" aria-label={`${game.stars} stars`}>
            <span key={game.stars} className="animate-pop" aria-hidden>⭐</span> {game.stars}
          </div>
          <DwellButton
            onSelect={() => setPaused(true)}
            className="h-[4.5rem] min-w-[10rem] rounded-[1.5rem] bg-white px-8 text-[1.6rem] font-bold text-ink"
          >
            Ⅱ Pause
          </DwellButton>
        </div>

        {/* Question */}
        <section className="mt-8 flex min-h-[10.5rem] flex-col items-center justify-center rounded-[2rem] bg-white px-10 py-6 text-center [@media(max-height:820px)]:mt-5 [@media(max-height:820px)]:min-h-[7.5rem] [@media(max-height:820px)]:py-4">
          <h2
            key={repeatKey}
            className={cn('text-[3.4rem] font-bold leading-tight text-ink [@media(max-height:820px)]:text-[2.6rem]', repeatKey > 0 && 'animate-pop')}
            aria-live="polite"
          >
            {q.prompt}
          </h2>
          {q.visual && <p className="mt-2 text-[3rem] leading-none [@media(max-height:820px)]:text-[2.4rem]" aria-hidden>{q.visual}</p>}
          {q.id.startsWith('t') && (
            <p className="mt-3 rounded-full bg-lavender px-4 py-1 text-[1.05rem] font-semibold text-ink" data-testid="teacher-question">
              📝 From your teacher{round.teacherName ? `, ${round.teacherName}` : ''}
            </p>
          )}
        </section>

        <Feedback answer={game.lastAnswer} swiping={swiping} />

        {/* Answers */}
        <div className={cn('grid gap-6 lg:px-6', q.choices.length === 3 ? 'grid-cols-3 lg:gap-16' : 'grid-cols-2 lg:gap-10')}>
          {q.choices.map((choice, i) => {
            const chosen = game.selected === choice;
            const focused = swiping && answering && i === focus;
            const correct = choice === q.answer;
            const reveal = game.phase === 'feedback';
            const removed = !reveal && choice === hinted;
            return (
              <DwellButton
                key={choice}
                onSelect={() => game.select(choice)}
                disabled={!answering || removed}
                aria-label={`Answer ${choice}`}
                data-focused={focused || undefined}
                className={cn(
                  focused && 'ring-[6px] ring-brand shadow-xl shadow-brand/30 scale-[1.03] transition-transform',
                  'flex h-[11.5rem] items-center justify-center break-words rounded-[2rem] px-4 font-bold text-ink [@media(max-height:820px)]:h-[9.5rem]',
                  q.choices.some((c) => c.length > 7) ? 'text-[2.4rem] leading-tight' : 'text-[3.75rem]',
                  !reveal && 'bg-white',
                  removed && 'opacity-30 line-through',
                  reveal && correct && 'bg-success ring-4 ring-success',
                  reveal && chosen && !correct && 'bg-coral',
                  reveal && !chosen && !correct && 'bg-white opacity-50',
                )}
              >
                {choice}
                {reveal && correct && <span className="ml-3 text-[2.5rem]" aria-hidden>✓</span>}
                {reveal && chosen && !correct && <span className="ml-3 text-[2.5rem]" aria-hidden>✗</span>}
              </DwellButton>
            );
          })}
        </div>

        <div className="mt-5 flex min-h-[4.5rem] items-center justify-center">
          {game.phase === 'feedback' ? (
            <DwellButton
              onSelect={game.next}
              disabled={paused}
              className="min-h-[4.5rem] rounded-[1.5rem] bg-brand px-12 text-[1.75rem] font-bold text-white shadow-lg shadow-brand/25"
            >
              {isLast ? 'See My Results →' : 'Next Question →'}
              {swiping && <span className="ml-3 text-[1.1rem] font-semibold text-white/85">(or 👆 swipe up)</span>}
            </DwellButton>
          ) : (
            <HoldHint />
          )}
        </div>
      </main>


      {paused && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40" role="dialog" aria-modal aria-labelledby="pause-title">
          <div className="w-[36rem] rounded-[2rem] bg-white p-10 text-center shadow-2xl">
            <h2 id="pause-title" className="text-[2.75rem] font-bold text-ink">Paused</h2>
            <p className="mt-2 text-[1.25rem] text-muted">Take a little break. Hold a button when you're ready.</p>
            <div className="mt-8 flex flex-col gap-4">
              <DwellButton onSelect={() => setPaused(false)} className="min-h-[5rem] rounded-[1.5rem] bg-brand text-[1.75rem] font-bold text-white">
                ▶ Keep Playing
              </DwellButton>
              <DwellButton onSelect={() => navigate('/categories')} className="min-h-[5rem] rounded-[1.5rem] bg-lavender text-[1.5rem] font-bold text-ink">
                Choose Another Category
              </DwellButton>
              <DwellButton onSelect={() => navigate('/')} className="min-h-[5rem] rounded-[1.5rem] bg-white text-[1.5rem] font-bold text-ink ring-2 ring-lavender">
                ⌂ Exit to Home
              </DwellButton>
            </div>
          </div>
        </div>
      )}

    </>
  );
}

function Feedback({ answer, swiping }: { answer: { isCorrect: boolean; correct: string } | null; swiping: boolean }) {
  return (
    <p className="my-6 min-h-[2.25rem] text-center text-[1.4rem] text-muted [@media(max-height:820px)]:my-3" aria-live="assertive">
      {!answer && !swiping && '✋ Move your hand over an answer and hold to choose!'}
      {!answer && swiping && '👈 👉 Swipe to pick an answer · 👆 Swipe up to choose · 🔄 Circle to hear it again'}
      {answer?.isCorrect && <span className="font-bold text-ink">🎉 Great job! You earned a star ⭐</span>}
      {answer && !answer.isCorrect && (
        <span className="font-bold text-ink">
          Nice try! The answer is <span className="text-brand">{answer.correct}</span>
        </span>
      )}
    </p>
  );
}

/** “Hold progress: 60%” readout under the answers (Figma gameplay frame). */
function HoldHint() {
  const { store } = useGesture();
  const progress = useStoreSelector(store, (s) => Math.round(s.dwell.progress * 20) / 20);
  return (
    <p className="flex items-center gap-3 text-[1.3rem] font-semibold text-brand" aria-hidden>
      <DwellProgress value={progress} size={30} stroke={3} trackColor="rgba(124,91,255,0.3)" />
      Hold progress: {Math.round(progress * 100)}%
    </p>
  );
}
