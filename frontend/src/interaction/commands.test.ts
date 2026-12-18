import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COOLDOWN_MS, dispatch, interactionStore, onCommand, registerHandlers, resetCommandsForTest, setTechnique } from './commands';

const ev = (name: string, technique: 'skeleton' | 'object' = 'skeleton') => ({
  name,
  technique,
  score: 0.9,
  details: { templateClass: 'line_h', distance: 0.2 },
});

describe('shared gesture command dispatcher', () => {
  beforeEach(() => resetCommandsForTest());

  it('acts only on the selected technique (hand mode ignores both)', () => {
    const swipe = vi.fn(() => 'moved');
    registerHandlers({ swipe_right: swipe });
    expect(dispatch(ev('swipe_right'), 10_000)).toBeNull();
    setTechnique('object');
    expect(dispatch(ev('swipe_right', 'skeleton'), 20_000)).toBeNull();
    expect(dispatch(ev('swipe_right', 'object'), 30_000)?.action).toBe('moved');
    expect(swipe).toHaveBeenCalledTimes(1);
  });

  it('the same commands drive the page for both techniques', () => {
    const seen: string[] = [];
    registerHandlers({ swipe_up: () => 'chose', circle: () => 'repeated' });
    setTechnique('skeleton');
    seen.push(dispatch(ev('swipe_up', 'skeleton'), 1_000)!.action!);
    setTechnique('object');
    seen.push(dispatch(ev('circle', 'object'), 5_000)!.action!);
    expect(seen).toEqual(['chose', 'repeated']);
  });

  it('a cooldown stops one movement from firing two actions', () => {
    setTechnique('skeleton');
    const h = vi.fn(() => 'x');
    registerHandlers({ swipe_left: h, swipe_right: h });
    expect(dispatch(ev('swipe_left'), 1_000)).not.toBeNull();
    expect(dispatch(ev('swipe_right'), 1_000 + COOLDOWN_MS - 1)).toBeNull();
    expect(interactionStore.get().ignored).toBe(1);
    expect(dispatch(ev('swipe_right'), 1_000 + COOLDOWN_MS)).not.toBeNull();
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('the most recent page gets the commands; unknown names are ignored', () => {
    setTechnique('skeleton');
    const a = vi.fn(() => 'a');
    const b = vi.fn(() => 'b');
    registerHandlers({ swipe_up: a });
    const top = registerHandlers({ swipe_up: b });
    expect(dispatch(ev('swipe_up'), 1_000)?.action).toBe('b');
    top.remove();
    expect(dispatch(ev('swipe_up'), 5_000)?.action).toBe('a');
    expect(dispatch(ev('wave_right'), 9_000)).toBeNull();
  });

  it('records the DollarPy evidence and notifies listeners (feedback, experiment log)', () => {
    setTechnique('object');
    const got = vi.fn();
    onCommand(got);
    const rec = dispatch(ev('swipe_down', 'object'), 1_000)!;
    expect(rec).toMatchObject({ command: 'swipe_down', technique: 'object', templateClass: 'line_h', distance: 0.2 });
    expect(rec.action === null || rec.action === 'Scrolled down').toBe(true); // default scroll (jsdom has no scrollBy)
    expect(got).toHaveBeenCalledWith(rec);
  });
});
