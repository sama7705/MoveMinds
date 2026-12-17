import { useEffect, useRef } from 'react';
import handImg from '../assets/hand-cursor.png';
import { useGesture } from '../gesture/GestureContext';
import { useStoreSelector } from '../gesture/store';
import { cn } from '../lib/cn';
import { DwellProgress } from './DwellProgress';

const SIZE = 76;

/**
 * Yellow tracked-hand cursor (Figma). Green ring = tracking, purple arc = selection hold.
 * Scroll mode: a blue arc fills while the open palm is held still, then a small
 * “Scrolling” label shows the page is being dragged.
 */
export function HandCursor() {
  const { store } = useGesture();
  const el = useRef<HTMLDivElement>(null);
  const visible = useStoreSelector(store, (s) => s.pointer.visible);
  const progress = useStoreSelector(store, (s) => s.dwell.progress);
  const scrollMode = useStoreSelector(store, (s) => s.scroll.mode);
  const armProgress = useStoreSelector(store, (s) => s.scroll.progress);
  const direction = useStoreSelector(store, (s) => s.scroll.direction);

  // Position is written straight to the DOM every frame instead of re-rendering React.
  useEffect(() => {
    const place = () => {
      const { x, y } = store.get().pointer;
      if (el.current) el.current.style.transform = `translate3d(${x - SIZE / 2}px, ${y - SIZE / 2}px, 0)`;
    };
    place();
    return store.subscribe(place);
  }, [store]);

  const scrolling = scrollMode === 'scrolling';

  return (
    <div
      ref={el}
      aria-hidden
      data-scroll-mode={scrollMode}
      className="pointer-events-none fixed left-0 top-0 z-[100] transition-opacity duration-200"
      style={{ width: SIZE, height: SIZE, opacity: visible ? 1 : 0 }}
    >
      <div
        className={cn(
          'absolute inset-[8px] grid place-items-center rounded-full border-[5px] bg-sun shadow-lg',
          scrolling ? 'border-sky' : 'border-cursor-ring',
        )}
      >
        <img src={handImg} alt="" className="h-9 w-9 object-contain" draggable={false} />
      </div>
      {scrollMode === 'arming' && (
        <DwellProgress value={armProgress} size={SIZE} stroke={7} color="var(--color-sky)" className="absolute inset-0" />
      )}
      {scrollMode === 'idle' && <DwellProgress value={progress} size={SIZE} stroke={7} className="absolute inset-0" />}
      {scrolling && (
        <span className="absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-sky px-3 py-1 text-[0.9rem] font-bold text-ink shadow">
          {direction === 'up' ? '▲' : direction === 'down' ? '▼' : '↕'} Scrolling
        </span>
      )}
    </div>
  );
}
