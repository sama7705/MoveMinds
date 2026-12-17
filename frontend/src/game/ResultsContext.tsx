import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { readRaw, writeJSON } from '../lib/storage';
import { saveSession } from '../api/client';
import type { SessionResult } from './session';

const KEY = 'movemind.lastResult';

interface ResultsContextValue {
  lastResult: SessionResult | null;
  recordResult(result: SessionResult): void;
}

const ResultsContext = createContext<ResultsContextValue | null>(null);

export function ResultsProvider({ children }: { children: ReactNode }) {
  const [lastResult, setLastResult] = useState<SessionResult | null>(() => readRaw<SessionResult>('session', KEY));

  const recordResult = useCallback((result: SessionResult) => {
    setLastResult(result);
    writeJSON('session', KEY, result);
    void saveSession(result);
  }, []);

  const value = useMemo(() => ({ lastResult, recordResult }), [lastResult, recordResult]);
  return <ResultsContext.Provider value={value}>{children}</ResultsContext.Provider>;
}

export function useResults() {
  const ctx = useContext(ResultsContext);
  if (!ctx) throw new Error('useResults must be used inside ResultsProvider');
  return ctx;
}
