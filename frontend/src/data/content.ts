import questionsJson from './questions.json';

export type CategoryId = 'math' | 'words' | 'science' | 'shapes';

export interface Category {
  id: CategoryId;
  title: string;
  description: string;
  icon: string;
  /** Tailwind background class for the icon tile, from the Figma subject cards. */
  tileClass: string;
}

export type Level = 'easy' | 'medium' | 'hard';

export interface Question {
  id: string;
  /** Difficulty used by the adaptive rules (src/learning/rules.ts). */
  level: Level;
  prompt: string;
  /** Optional large emoji illustration shown under the prompt. */
  visual?: string;
  choices: string[];
  answer: string;
}

export const CATEGORIES: Category[] = [
  { id: 'math', title: 'Math Adventures', description: 'Numbers, counting, and addition.', icon: '🔢', tileClass: 'bg-lavender' },
  { id: 'words', title: 'Word Explorer', description: 'Letters, spelling, and vocabulary.', icon: '📚', tileClass: 'bg-sky-soft' },
  { id: 'science', title: 'Science World', description: 'Animals, nature, and objects.', icon: '🌍', tileClass: 'bg-mint' },
  { id: 'shapes', title: 'Shape Quest', description: 'Shapes, colors, and patterns.', icon: '🔺', tileClass: 'bg-rose' },
];

export const QUESTIONS = questionsJson as Record<CategoryId, Question[]>;

export function getCategory(id: string | undefined): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}
