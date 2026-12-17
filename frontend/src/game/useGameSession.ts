import { useCallback, useReducer } from 'react';
import type { CategoryId, Question } from '../data/content';
import { pickQuestions, scoreSession, type AnswerRecord, type SessionResult } from './session';

type Phase = 'answering' | 'feedback' | 'done';

interface State {
  questions: Question[];
  index: number;
  phase: Phase;
  selected: string | null;
  answers: AnswerRecord[];
}

type Action = { type: 'select'; choice: string } | { type: 'next' } | { type: 'restart'; questions: Question[] };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'select': {
      if (state.phase !== 'answering') return state;
      const q = state.questions[state.index];
      const record: AnswerRecord = {
        questionId: q.id,
        prompt: q.prompt,
        chosen: action.choice,
        correct: q.answer,
        isCorrect: action.choice === q.answer,
      };
      return { ...state, phase: 'feedback', selected: action.choice, answers: [...state.answers, record] };
    }
    case 'next': {
      if (state.phase !== 'feedback') return state;
      const last = state.index >= state.questions.length - 1;
      return last ? { ...state, phase: 'done' } : { ...state, index: state.index + 1, phase: 'answering', selected: null };
    }
    case 'restart':
      return init(action.questions);
  }
}

const init = (questions: Question[]): State => ({ questions, index: 0, phase: 'answering', selected: null, answers: [] });

/**
 * Five-question session state machine: answering → feedback → (next question | done).
 * `questions` (chosen by the learning context) is used when given; otherwise a random pick.
 */
export function useGameSession(categoryId: CategoryId, length: number, questions?: Question[]) {
  const [state, dispatch] = useReducer(reducer, undefined, () => init(questions ?? pickQuestions(categoryId, length)));

  const select = useCallback((choice: string) => dispatch({ type: 'select', choice }), []);
  const next = useCallback(() => dispatch({ type: 'next' }), []);

  const result: SessionResult | null = state.phase === 'done' ? scoreSession(categoryId, state.answers) : null;
  const lastAnswer = state.phase === 'feedback' ? state.answers[state.answers.length - 1] : null;

  return {
    question: state.questions[state.index],
    index: state.index,
    total: state.questions.length,
    phase: state.phase,
    selected: state.selected,
    lastAnswer,
    stars: state.answers.filter((a) => a.isCorrect).length,
    result,
    select,
    next,
  };
}
