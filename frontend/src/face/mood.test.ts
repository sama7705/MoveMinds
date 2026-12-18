import { describe, expect, it } from 'vitest';
import { MoodTracker, type Mood } from './mood';

const seq = (t: MoodTracker, states: (Mood | null)[], start = 0, step = 1500, confidence = 0.8) =>
  states.map((state, i) => t.push({ t: start + i * step, state, confidence }));

describe('MoodTracker (stability window + cooldown)', () => {
  it('changes only after 3 of the last 4 observations agree', () => {
    const t = new MoodTracker();
    expect(seq(t, ['sad', 'neutral', 'sad'])).toEqual([null, null, null]);
    expect(t.push({ t: 4500, state: 'sad', confidence: 0.8 })).toBe('sad');
  });

  it('ignores a single flicker and low-confidence guesses', () => {
    const t = new MoodTracker();
    expect(seq(t, ['neutral', 'angry', 'neutral', 'neutral', 'angry'])).toEqual([null, null, null, null, null]);
    const u = new MoodTracker();
    expect(seq(u, ['happy', 'happy', 'happy', 'happy'], 0, 1500, 0.2)).toEqual([null, null, null, null]);
  });

  it('waits for the cooldown before changing again', () => {
    const t = new MoodTracker();
    expect(seq(t, ['happy', 'happy', 'happy', 'happy']).at(-1)).toBe('happy');
    expect(seq(t, ['sad', 'sad', 'sad', 'sad'], 6000).every((x) => x === null)).toBe(true); // within 15 s
    expect(seq(t, ['sad'], 20000)).toEqual(['sad']); // the sad run seen during the cooldown counts once it ends
  });

  it('goes back to normal when nobody is in front of the camera for 10 s', () => {
    const t = new MoodTracker();
    seq(t, ['sad', 'sad', 'sad', 'sad']);
    expect(t.push({ t: 9000, state: null, confidence: 0 })).toBeNull();
    expect(t.push({ t: 15000, state: null, confidence: 0 })).toBe('neutral');
  });
});
