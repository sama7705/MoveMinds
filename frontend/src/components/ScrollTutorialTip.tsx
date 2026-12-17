import { useEffect, useState } from 'react';
import { useGesture } from '../gesture/GestureContext';
import { useTrackingState } from '../gesture/hooks';
import { useStoreSelector } from '../gesture/store';
import { readRaw, writeJSON } from '../lib/storage';

const KEY = 'movemind.scrollTutorialDone';

/**
 * Short scrolling tutorial for children, shown on long pages until the child has scrolled
 * with an open palm once. Not interactive; it blocks hand selection under itself so nothing
 * hidden behind it can be chosen by accident.
 */
export function ScrollTutorialTip({ pageScrolls }: { pageScrolls: boolean }) {
  const { store } = useGesture();
  const tracking = useTrackingState();
  const mode = useStoreSelector(store, (s) => s.scroll.mode);
  const [done, setDone] = useState(() => readRaw<boolean>('local', KEY) === true);

  useEffect(() => {
    if (mode === 'scrolling' && !done) {
      setDone(true);
      writeJSON('local', KEY, true);
    }
  }, [mode, done]);

  const handActive = tracking === 'detected' || tracking === 'looking' || tracking === 'lost';
  if (done || !pageScrolls || !handActive || mode !== 'idle') return null;

  return (
    <aside
      data-dwell-block
      aria-label="How to scroll"
      className="fixed bottom-4 left-4 z-40 w-[25rem] rounded-3xl border-2 border-sky bg-white p-5 text-ink shadow-lg"
    >
      <p className="text-[1.15rem] font-bold">✋ How to scroll</p>
      <ol className="mt-2 flex flex-col gap-1 text-[1.02rem] leading-snug">
        <li>1. Open your whole hand 🖐️</li>
        <li>2. Keep it still until the blue circle fills</li>
        <li>3. Move your hand up or down to move the page</li>
        <li>4. Point one finger ☝️ to choose again</li>
      </ol>
    </aside>
  );
}
