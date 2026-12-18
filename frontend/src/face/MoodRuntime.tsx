// Runs the opt-in mood helper on the student's learning pages and shows the adaptation.
//   happy   → short praise, a little star animation, a cheerful sound (if sounds are on)
//   sad     → calm blue colours + a supportive sentence (the student's theme returns afterwards)
//   angry   → offers help: a hint (one wrong answer removed), a break, or "I'm OK"
//   neutral → the normal interface
// Nothing is stored and nothing affects scores. Turning the helper off undoes everything.
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useCamera } from '../camera/CameraContext';
import { useStoreSelector } from '../gesture/store';
import { playSound } from '../lib/sound';
import { useComfort } from '../settings/ComfortContext';
import { DwellButton } from '../components/DwellButton';
import { captureJpeg } from './capture';
import { faceApi } from './faceApi';
import { MOOD_RULES, MOOD_TEXT, MoodTracker, moodStore, type Mood } from './mood';

const LEARNING_PAGES = [/^\/categories/, /^\/play\//, /^\/results/];

export function sendHelp(kind: 'hint' | 'break') {
  window.dispatchEvent(new CustomEvent('movemind:help', { detail: kind }));
}

function applyMood(m: Mood) {
  moodStore.set({ mood: m, since: Date.now() });
}

export function MoodRuntime() {
  const enabled = useStoreSelector(moodStore, (s) => s.enabled);
  const mood = useStoreSelector(moodStore, (s) => s.mood);
  const { pathname } = useLocation();
  const { stream } = useCamera();
  const { settings } = useComfort();
  const active = enabled && LEARNING_PAGES.some((r) => r.test(pathname));
  const tracker = useRef(new MoodTracker());

  // Observation loop: one frame every 1.5 s, one request in flight.
  useEffect(() => {
    if (!active) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (stop) return;
      try {
        const jpeg = await captureJpeg(stream, 480, 0.8);
        if (jpeg) {
          const r = await faceApi.expression(jpeg);
          const o = { t: performance.now(), state: r.face ? (r.state ?? 'neutral') : null, confidence: r.confidence ?? 0 };
          moodStore.set({ last: o, error: null });
          const next = tracker.current.push(o);
          if (next && !stop) applyMood(next);
        }
      } catch (e) {
        moodStore.set({ error: e instanceof Error ? e.message : String(e) });
      }
      if (!stop) timer = setTimeout(tick, MOOD_RULES.intervalMs);
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [active, stream]);

  // Leaving the learning pages or switching the helper off restores the normal interface.
  useEffect(() => {
    if (!active) {
      tracker.current = new MoodTracker();
      if (moodStore.get().mood !== 'neutral') applyMood('neutral');
    }
  }, [active]);

  // Calm colours for "sad": a data attribute that overrides the theme while it is set.
  useEffect(() => {
    const root = document.documentElement;
    if (active && mood === 'sad') root.dataset.mood = 'calm';
    else delete root.dataset.mood;
    return () => {
      delete root.dataset.mood;
    };
  }, [active, mood]);

  useEffect(() => {
    if (active && mood === 'happy' && settings.sounds) playSound('correct');
  }, [active, mood, settings.sounds]);

  if (!active || mood === 'neutral') return null;
  const ok = () => {
    tracker.current = new MoodTracker();
    applyMood('neutral');
  };
  return (
    <div
      role="status"
      data-testid="mood-banner"
      data-mood={mood}
      className="pointer-events-auto fixed bottom-6 left-1/2 z-40 flex max-w-[44rem] -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-[1.75rem] bg-white/95 px-6 py-4 shadow-xl"
    >
      <span className={mood === 'happy' ? 'animate-pop text-[2.5rem]' : 'text-[2.5rem]'} aria-hidden>
        {mood === 'happy' ? '🌟' : mood === 'sad' ? '💙' : '🤝'}
      </span>
      <p className="text-[1.4rem] font-bold text-ink">{MOOD_TEXT[mood]}</p>
      {mood === 'angry' && (
        <div className="flex flex-wrap gap-2">
          <DwellButton onSelect={() => (sendHelp('hint'), ok())} className="min-h-[3.5rem] rounded-2xl bg-sun px-5 text-[1.2rem] font-bold text-ink">
            💡 Hint
          </DwellButton>
          <DwellButton onSelect={() => (sendHelp('break'), ok())} className="min-h-[3.5rem] rounded-2xl bg-lavender px-5 text-[1.2rem] font-bold text-ink">
            ☕ Break
          </DwellButton>
          <DwellButton onSelect={ok} className="min-h-[3.5rem] rounded-2xl bg-mint px-5 text-[1.2rem] font-bold text-ink">
            👍 I’m OK
          </DwellButton>
        </div>
      )}
      <span className="w-full text-center text-[0.85rem] text-muted">Mood helper (camera guess, can be wrong) · turn off in ♿ Comfort</span>
    </div>
  );
}
