// Shared gesture vocabulary and the ONE action dispatcher used by both interaction techniques.
//
//   skeleton: MediaPipe Pose (browser) → /ws/gestures → DollarPy + direction (backend) ─┐
//   object:   camera frames → /ws/vision → YOLO + tracker → DollarPy + direction ───────┴► dispatch()
//
// dispatch() accepts an event only from the technique that is currently selected, applies a global
// cooldown (no double actions from one movement), then calls the handler the current page registered.
// The hand-hold (dwell) interaction is untouched and works in every mode.
import { createStore } from '../gesture/store';
import { readRaw, writeJSON } from '../lib/storage';

export const VOCABULARY = ['swipe_left', 'swipe_right', 'swipe_up', 'swipe_down', 'circle'] as const;
export type Command = (typeof VOCABULARY)[number];
export type Technique = 'hand' | 'skeleton' | 'object';

export const COMMAND_INFO: Record<Command, { icon: string; label: string }> = {
  swipe_left: { icon: '👈', label: 'Swipe left' },
  swipe_right: { icon: '👉', label: 'Swipe right' },
  swipe_up: { icon: '👆', label: 'Swipe up' },
  swipe_down: { icon: '👇', label: 'Swipe down' },
  circle: { icon: '🔄', label: 'Circle' },
};

export const TECHNIQUE_INFO: Record<Technique, { icon: string; label: string; hint: string }> = {
  hand: { icon: '✋', label: 'Hand hold', hint: 'Point and hold on a button.' },
  skeleton: { icon: '🧍', label: 'Body moves', hint: 'Swipe or circle with your arm.' },
  object: { icon: '⚽', label: 'Object moves', hint: 'Swipe or circle with a ball, cup, bottle or fruit.' },
};

export interface GestureInput {
  name: string;
  technique: Exclude<Technique, 'hand'>;
  score: number | null;
  details: Record<string, unknown>;
}

export interface CommandRecord {
  command: Command;
  technique: Exclude<Technique, 'hand'>;
  /** What the page did with it, e.g. "Highlighted answer 2" (null = no action on this screen). */
  action: string | null;
  score: number | null;
  templateClass: string | null;
  distance: number | null;
  at: number;
  seq: number;
}

/** A page's actions. Return a short description of what happened (shown to the child), or null. */
export type CommandHandlers = Partial<Record<Command, () => string | null>>;

export const COOLDOWN_MS = 900;
const MODE_KEY = 'movemind.technique';

function initialTechnique(): Technique {
  const fromUrl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('technique') : null;
  if (fromUrl === 'hand' || fromUrl === 'skeleton' || fromUrl === 'object') {
    writeJSON('local', MODE_KEY, fromUrl);
    return fromUrl;
  }
  const saved = readRaw<Technique>('local', MODE_KEY);
  return saved === 'skeleton' || saved === 'object' ? saved : 'hand';
}

export const interactionStore = createStore<{ technique: Technique; last: CommandRecord | null; ignored: number }>({
  technique: initialTechnique(),
  last: null,
  ignored: 0,
});

export function setTechnique(technique: Technique) {
  writeJSON('local', MODE_KEY, technique);
  interactionStore.set({ technique, last: null });
}

type Listener = (record: CommandRecord) => void;
const handlerStack: { id: number; handlers: CommandHandlers }[] = [];
const listeners = new Set<Listener>();
let lastAcceptedAt = -Infinity;
let seq = 0;
let nextId = 1;

/** Registers a page's handlers (the most recently registered page wins). Returns an unregister function. */
export function registerHandlers(handlers: CommandHandlers): { update(h: CommandHandlers): void; remove(): void } {
  const entry = { id: nextId++, handlers };
  handlerStack.push(entry);
  return {
    update: (h) => {
      entry.handlers = h;
    },
    remove: () => {
      const i = handlerStack.indexOf(entry);
      if (i >= 0) handlerStack.splice(i, 1);
    },
  };
}

/** Called for every accepted command (feedback banner, experiment log). */
export function onCommand(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isCommand(name: string): name is Command {
  return (VOCABULARY as readonly string[]).includes(name);
}

/** Default when the page has no handler: swipe down scrolls the page. */
function fallback(command: Command): string | null {
  if (command === 'swipe_down' && typeof window !== 'undefined' && typeof window.scrollBy === 'function') {
    window.scrollBy({ top: Math.round(window.innerHeight * 0.4), behavior: 'smooth' });
    return 'Scrolled down';
  }
  return null;
}

/**
 * Handles one recognised gesture. Returns the record when it was acted on, null when ignored
 * (other technique selected, not in the vocabulary, or inside the cooldown).
 */
export function dispatch(input: GestureInput, now = Date.now()): CommandRecord | null {
  const { technique } = interactionStore.get();
  if (input.technique !== technique || !isCommand(input.name)) return null;
  if (now - lastAcceptedAt < COOLDOWN_MS) {
    interactionStore.set({ ignored: interactionStore.get().ignored + 1 });
    return null;
  }
  lastAcceptedAt = now;
  const top = handlerStack[handlerStack.length - 1];
  const handler = top?.handlers[input.name];
  const action = handler ? handler() : fallback(input.name);
  const d = input.details;
  const record: CommandRecord = {
    command: input.name,
    technique: input.technique,
    action,
    score: input.score,
    templateClass: typeof d.templateClass === 'string' ? d.templateClass : null,
    distance: typeof d.distance === 'number' ? d.distance : null,
    at: now,
    seq: ++seq,
  };
  interactionStore.set({ last: record });
  listeners.forEach((l) => l(record));
  return record;
}

/** Test helper. */
export function resetCommandsForTest() {
  handlerStack.length = 0;
  listeners.clear();
  lastAcceptedAt = -Infinity;
  interactionStore.set({ technique: 'hand', last: null, ignored: 0 });
}
