import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { progressApi } from '../api/client';
import { useActivePlayer } from '../bluetooth/BluetoothContext';
import { useStoreSelector } from '../gesture/store';
import { readRaw, writeJSON } from '../lib/storage';
import { useComfort } from '../settings/ComfortContext';
import { classSelection, selectClassStudent } from './classSelection';
import { LearningController, type LearningSnapshot } from './LearningController';

const LearningContext = createContext<LearningController | null>(null);

/**
 * Builds the learning context from the Bluetooth-identified player (or the guest profile),
 * loads their history, and keeps their comfort settings with their profile.
 */
export function LearningProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(
    () => new LearningController({ read: (kind, key) => readRaw(kind, key), write: (kind, key, value) => writeJSON(kind, key, value) }, progressApi),
  );
  // A student picked from the class list (teacher "Open student view", or the child's own pick)
  // wins over the Bluetooth player for this tab.
  const btPlayer = useActivePlayer();
  const classStudent = useStoreSelector(classSelection, (s) => s.student);
  const player = classStudent ?? btPlayer;
  const { settings, update } = useComfort();

  // Player identified by their device (or gone) → switch whose progress and settings are used.
  const playerKey = player ? JSON.stringify([player.userId, player.name, player.avatar, Boolean(classStudent)]) : '';
  useEffect(() => {
    const [userId, name, avatar, fromClass] = playerKey ? (JSON.parse(playerKey) as [string, string, string, boolean]) : ([] as never[]);
    void controller.setLearner(userId ? { userId, name, avatar, guest: false } : null, { registeredOnly: fromClass }).then((r) => {
      // A class-list student the server no longer knows (deleted, or another database): forget the pick.
      if (r === 'unknown' && classSelection.get().student?.userId === userId) selectClassStudent(null);
    });
  }, [controller, playerKey]);

  // Restore the player's own comfort settings when their profile (or its server copy) loads.
  const learnerId = useStoreSelector(controller.store, (s) => s.learner.userId);
  const savedComfort = useStoreSelector(controller.store, (s) => s.comfort);
  const applied = useRef('');
  useEffect(() => {
    const tag = `${learnerId}:${JSON.stringify(savedComfort)}`;
    if (applied.current === tag) return;
    applied.current = tag;
    if (savedComfort) update(savedComfort);
  }, [learnerId, savedComfort, update]);

  // …and remember changes the player makes while identified.
  useEffect(() => {
    const { devMode: _devMode, ...comfort } = settings;
    controller.saveComfort(comfort);
  }, [settings, controller]);

  // The student's own interface theme (from their stored context), on the whole page.
  const theme = useStoreSelector(controller.store, (s) => s.context?.preferences.theme ?? 'default');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Teacher changes are picked up when the student comes back to the app window.
  useEffect(() => {
    const onFocus = () => void controller.refreshContext();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [controller]);

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __movemindLearning?: LearningController }).__movemindLearning = controller;
  }, [controller]);

  return <LearningContext.Provider value={controller}>{children}</LearningContext.Provider>;
}

export function useLearning() {
  const ctx = useContext(LearningContext);
  if (!ctx) throw new Error('useLearning must be used inside LearningProvider');
  return ctx;
}

export function useLearningState<S>(selector: (s: LearningSnapshot) => S): S {
  return useStoreSelector(useLearning().store, selector);
}
