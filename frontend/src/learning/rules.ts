// Context-aware learning: deterministic, explainable rules (no trained model).
// Each subject has its own level. After every five-question round:
//   4 or 5 correct  → a "great round". Two great rounds in a row at a level → one level harder.
//   0, 1 or 2 right → a "tough round". Two tough rounds in a row at a level → one level easier.
//   3 correct       → steady: stay, and both streaks restart.
// Questions are taken from the player's level, skipping the ones they answered most recently.
import { CATEGORIES, QUESTIONS, type CategoryId, type Level, type Question } from '../data/content';

export const LEVELS: Level[] = ['easy', 'medium', 'hard'];
export const GREAT_AT = 4;
export const TOUGH_AT = 2;
export const STREAK_TO_CHANGE = 2;
/** How many recently answered question ids are avoided in the next rounds (per subject). */
export const RECENT_WINDOW = 10;

export const LEVEL_LABEL: Record<Level, { name: string; icon: string }> = {
  easy: { name: 'Easy', icon: '🌱' },
  medium: { name: 'Medium', icon: '🌿' },
  hard: { name: 'Hard', icon: '🌳' },
};

export interface RoundRecord {
  level: Level;
  correct: number;
  total: number;
  at: string;
}

export interface SubjectProgress {
  level: Level;
  greatStreak: number;
  toughStreak: number;
  rounds: number;
  /** Most recent first. */
  recent: string[];
  /** Last few rounds, most recent first (previous performance shown to the child/teacher). */
  history: RoundRecord[];
  /** Child-friendly sentence explaining the current level. */
  reason: string;
  updatedAt: string;
}

export type LearnerProgress = Record<CategoryId, SubjectProgress>;

export function newSubjectProgress(): SubjectProgress {
  return { level: 'easy', greatStreak: 0, toughStreak: 0, rounds: 0, recent: [], history: [], reason: 'New explorer: we start with Easy questions.', updatedAt: new Date(0).toISOString() };
}

export function newLearnerProgress(): LearnerProgress {
  return Object.fromEntries(CATEGORIES.map((c) => [c.id, newSubjectProgress()])) as LearnerProgress;
}

export type LevelChange = 'up' | 'down' | 'same';

/** Applies one finished round. Pure: returns the new progress and why the level did (not) change. */
export function applyRound(
  p: SubjectProgress,
  round: { correct: number; total: number; questionIds: string[] },
  now = new Date(),
): { progress: SubjectProgress; change: LevelChange; reason: string } {
  const great = round.correct >= GREAT_AT;
  const tough = round.correct <= TOUGH_AT;
  let greatStreak = great ? p.greatStreak + 1 : 0;
  let toughStreak = tough ? p.toughStreak + 1 : 0;
  let level = p.level;
  let change: LevelChange = 'same';
  let reason: string;
  const i = LEVELS.indexOf(p.level);
  const score = `${round.correct}/${round.total}`;

  if (greatStreak >= STREAK_TO_CHANGE && i < LEVELS.length - 1) {
    level = LEVELS[i + 1];
    change = 'up';
    reason = `Two great rounds in a row! Next time: ${LEVEL_LABEL[level].name} questions.`;
  } else if (toughStreak >= STREAK_TO_CHANGE && i > 0) {
    level = LEVELS[i - 1];
    change = 'down';
    reason = `Those were tricky. Let’s practise ${LEVEL_LABEL[level].name} questions for a bit.`;
  } else if (great) {
    reason = i === LEVELS.length - 1 ? `${score}: you are a Hard-level star!` : `${score}: one more great round to unlock ${LEVEL_LABEL[LEVELS[i + 1]].name}.`;
  } else if (tough) {
    reason = i === 0 ? `${score}: keep practising Easy questions, you are learning!` : `${score}: a tricky round. We stay at ${LEVEL_LABEL[level].name} for now.`;
  } else {
    reason = `${score}: nice and steady at ${LEVEL_LABEL[level].name}.`;
  }
  if (change !== 'same') greatStreak = toughStreak = 0;

  const recent = [...round.questionIds.slice().reverse(), ...p.recent.filter((id) => !round.questionIds.includes(id))].slice(0, RECENT_WINDOW);
  const history = [{ level: p.level, correct: round.correct, total: round.total, at: now.toISOString() }, ...p.history].slice(0, 5);
  return {
    progress: { level, greatStreak, toughStreak, rounds: p.rounds + 1, recent, history, reason, updatedAt: now.toISOString() },
    change,
    reason,
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Five questions at the player's level. Questions not in `recent` come first; if there are not
 * enough, the ones answered longest ago fill the gap (so repeats are avoided when possible).
 */
export function pickForLevel(
  categoryId: CategoryId,
  level: Level,
  recent: string[],
  count: number,
  random: () => number = Math.random,
  pool: Question[] = QUESTIONS[categoryId],
): Question[] {
  const atLevel = pool.filter((q) => q.level === level);
  const fresh = shuffle(atLevel.filter((q) => !recent.includes(q.id)), random);
  const seen = atLevel.filter((q) => recent.includes(q.id)).sort((a, b) => recent.indexOf(b.id) - recent.indexOf(a.id));
  return [...fresh, ...seen].slice(0, count);
}
