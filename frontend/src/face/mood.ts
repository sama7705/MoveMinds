// Facial-expression adaptation (course: facial-expression.ipynb, DeepFace emotion).
// Expressions are uncertain observations, not confirmed feelings: the UI changes only after a
// stable run of observations, at most once per cooldown, never affects scores, is opt-in and is
// undone by turning it off (the student's own theme comes back).
import { createStore } from '../gesture/store';
import { readRaw, writeJSON } from '../lib/storage';

export type Mood = 'happy' | 'sad' | 'angry' | 'neutral';

export interface MoodObservation {
  t: number;
  state: Mood | null; // null = no face this time
  confidence: number;
}

export const MOOD_RULES = {
  intervalMs: 1500, // one frame every 1.5 s (DeepFace on CPU takes ~0.3–1 s)
  windowSize: 4, // look at the last 4 observations (~6 s)
  minAgree: 3, // at least 3 of them must show the same expression
  minConfidence: 0.35, // average DeepFace score of those observations
  cooldownMs: 15000, // at most one change every 15 s
  noFaceResetMs: 10000, // nobody in front of the camera for 10 s → back to the default
};

export class MoodTracker {
  private obs: MoodObservation[] = [];
  private lastChange = -Infinity;
  private lastFace = -Infinity;
  current: Mood = 'neutral';

  constructor(private rules = MOOD_RULES) {}

  /** Adds one observation; returns the new mood when the interface should change, else null. */
  push(o: MoodObservation): Mood | null {
    const r = this.rules;
    if (o.state === null) {
      if (this.current !== 'neutral' && o.t - this.lastFace >= r.noFaceResetMs) return this.change('neutral', o.t);
      return null;
    }
    this.lastFace = o.t;
    this.obs = [...this.obs, o].slice(-r.windowSize);
    if (this.obs.length < r.windowSize || o.t - this.lastChange < r.cooldownMs) return null;
    const same = this.obs.filter((x) => x.state === o.state);
    const conf = same.reduce((a, x) => a + x.confidence, 0) / same.length;
    if (same.length < r.minAgree || conf < r.minConfidence || o.state === this.current) return null;
    return this.change(o.state, o.t);
  }

  private change(m: Mood, t: number): Mood {
    this.current = m;
    this.lastChange = t;
    this.obs = [];
    return m;
  }
}

export interface MoodSnapshot {
  enabled: boolean;
  mood: Mood;
  since: number;
  last: MoodObservation | null;
  error: string | null;
}

const KEY = 'movemind.moodHelper';
export const moodStore = createStore<MoodSnapshot>({
  enabled: readRaw<boolean>('local', KEY) === true,
  mood: 'neutral',
  since: 0,
  last: null,
  error: null,
});

export function setMoodHelper(enabled: boolean) {
  writeJSON('local', KEY, enabled);
  moodStore.set({ enabled, mood: 'neutral', last: null, error: null });
}

export const MOOD_TEXT: Record<Mood, string> = {
  happy: 'Great job! Keep going! 🌟',
  sad: 'It’s okay. Take your time — you are doing well. 💙',
  angry: 'This one is tricky. Want some help?',
  neutral: '',
};
