import { useSyncExternalStore } from 'react';
import type { HandPose } from './handPose';
import type { ScrollStatus } from './PalmScroller';
import type { BodyLandmark, BodyState, HandState, Landmark, PointerState, TrackerStatus } from './types';

export interface GestureSnapshot {
  pointer: PointerState;
  /** Latest landmarks in raw camera space, or null when no hand. */
  landmarks: Landmark[] | null;
  handState: HandState;
  /** Current hand shape (point = select, open = scroll). */
  pose: HandPose | null;
  scroll: ScrollStatus;
  dwell: { targetId: string | null; progress: number };
  trackerStatus: TrackerStatus;
  trackerError: string | null;
  /** Latest body (pose) landmarks in raw camera space, or null when no body. */
  body: BodyLandmark[] | null;
  bodyState: BodyState;
  /** The body tracker loads independently: if it fails, hand control keeps working. */
  bodyTrackerStatus: TrackerStatus;
}

export interface Store<T> {
  get(): T;
  set(partial: Partial<T>): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(partial) {
      state = { ...state, ...partial };
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Subscribe to a slice of a store. The selector must return a primitive or a stable reference. */
export function useStoreSelector<T, S>(store: Store<T>, selector: (state: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}

export const initialGestureSnapshot: GestureSnapshot = {
  pointer: { x: 0, y: 0, visible: false, source: 'none' },
  landmarks: null,
  handState: 'none',
  pose: null,
  scroll: { mode: 'idle', progress: 0, direction: null },
  dwell: { targetId: null, progress: 0 },
  trackerStatus: 'idle',
  trackerError: null,
  body: null,
  bodyState: 'none',
  bodyTrackerStatus: 'idle',
};
