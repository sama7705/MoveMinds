import { QUESTIONS, type CategoryId, type Level, type Question } from '../data/content';

export interface AnswerRecord {
  questionId: string;
  prompt: string;
  chosen: string;
  correct: string;
  isCorrect: boolean;
}

export interface SessionResult {
  categoryId: CategoryId;
  answers: AnswerRecord[];
  correct: number;
  total: number;
  /** 0..100 */
  accuracy: number;
  stars: number;
  /** MoveMind UserID of the player identified by Bluetooth, when there was one. */
  userId?: string;
  /** Difficulty of this round, and what the adaptive rules decided for the next one. */
  level?: Level;
  nextLevel?: Level;
  levelChange?: 'up' | 'down' | 'same';
  levelReason?: string;
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Picks `count` random questions from the category pool. */
export function pickQuestions(categoryId: CategoryId, count: number): Question[] {
  const pool = QUESTIONS[categoryId];
  return shuffle(pool).slice(0, count);
}

/** One star per correct answer, matching the Figma results frame (3 correct → 3 stars). */
export function scoreSession(categoryId: CategoryId, answers: AnswerRecord[]): SessionResult {
  const correct = answers.filter((a) => a.isCorrect).length;
  const total = answers.length;
  return {
    categoryId,
    answers,
    correct,
    total,
    accuracy: total ? Math.round((correct / total) * 100) : 0,
    stars: correct,
  };
}

export function resultHeadline(r: SessionResult): { title: string; subtitle: string } {
  if (r.correct === r.total) return { title: 'Perfect Score!', subtitle: 'You got every answer right — superstar!' };
  if (r.accuracy >= 60) return { title: 'Amazing Work!', subtitle: 'Great progress — keep it up!' };
  if (r.correct > 0) return { title: 'Good Try!', subtitle: 'Every round makes your brain stronger.' };
  return { title: 'Keep Going!', subtitle: 'Let’s try again — you can do it!' };
}
