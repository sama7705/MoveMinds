import { useEffect, type ReactNode } from 'react';
import { DEV_TOOLS } from '../config';
import { DWELL_OPTIONS, useComfort, type ComfortSettings } from '../settings/ComfortContext';
import { useGesture } from '../gesture/GestureContext';
import { cn } from '../lib/cn';
import { DwellButton } from './DwellButton';

function Row({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 rounded-3xl bg-canvas px-6 py-4">
      <div>
        <p className="text-[1.25rem] font-semibold text-ink">{title}</p>
        <p className="text-[0.95rem] text-muted">{hint}</p>
      </div>
      <div className="flex shrink-0 gap-2">{children}</div>
    </div>
  );
}

function Choice({ active, label, onSelect }: { active: boolean; label: string; onSelect: () => void }) {
  return (
    <DwellButton
      onSelect={onSelect}
      aria-pressed={active}
      className={cn(
        'min-h-[3.5rem] min-w-[5rem] rounded-2xl px-4 text-[1.1rem] font-semibold',
        active ? 'bg-brand text-white' : 'bg-white text-ink',
      )}
    >
      {label}
    </DwellButton>
  );
}

function Toggle({ k, on, update }: { k: keyof ComfortSettings; on: boolean; update: (p: Partial<ComfortSettings>) => void }) {
  return (
    <>
      <Choice active={on} label="On" onSelect={() => update({ [k]: true })} />
      <Choice active={!on} label="Off" onSelect={() => update({ [k]: false })} />
    </>
  );
}

/** Comfort settings (Flexibility & Efficiency): every control is itself a hold-to-select target. */
export function ComfortPanel() {
  const { settings, update, panelOpen, setPanelOpen } = useComfort();
  const { engine } = useGesture();

  // Opening or closing the dialog cancels any dwell so nothing behind/inside it fires by accident.
  useEffect(() => {
    engine.reset();
    if (!panelOpen || !DEV_TOOLS) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPanelOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelOpen, engine, setPanelOpen]);

  if (!panelOpen) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-6" role="dialog" aria-modal aria-labelledby="comfort-title">
      <div className="flex max-h-[92vh] w-full max-w-[56rem] flex-col rounded-[2rem] bg-white p-8 shadow-2xl">
        <div className="mb-6 flex shrink-0 items-center justify-between">
          <h2 id="comfort-title" className="text-[2.25rem] font-bold text-ink">
            ♿ Comfort settings
          </h2>
          <DwellButton
            onSelect={() => setPanelOpen(false)}
            className="min-h-[3.75rem] rounded-2xl bg-brand px-8 text-[1.25rem] font-bold text-white"
          >
            ✓ Done
          </DwellButton>
        </div>

        {/* Scrolls with the open-palm gesture when it does not fit (small screens / bigger buttons). */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <Row title="Hold time" hint="How long to hold your hand still to choose.">
            {DWELL_OPTIONS.map((ms) => (
              <Choice key={ms} active={settings.dwellMs === ms} label={`${ms / 1000}s`} onSelect={() => update({ dwellMs: ms })} />
            ))}
          </Row>
          <Row title="Bigger buttons" hint="Larger text and a more forgiving hand target.">
            <Toggle k="largeTargets" on={settings.largeTargets} update={update} />
          </Row>
          <Row title="Sounds" hint="Little sounds when you choose or answer.">
            <Toggle k="sounds" on={settings.sounds} update={update} />
          </Row>
          <Row title="Mirror camera" hint="Move right and the hand moves right, like a mirror.">
            <Toggle k="mirror" on={settings.mirror} update={update} />
          </Row>
          <Row title="Steady hand" hint="More smoothing makes the cursor calmer but slower.">
            {[
              { v: 0.3, l: 'Low' },
              { v: 0.6, l: 'Medium' },
              { v: 0.85, l: 'High' },
            ].map((o) => (
              <Choice key={o.l} active={settings.smoothing === o.v} label={o.l} onSelect={() => update({ smoothing: o.v })} />
            ))}
          </Row>
          {DEV_TOOLS && (
            <Row title="Developer mouse mode" hint="Development builds only — mouse moves the hand cursor; clicks work. Not part of the real app.">
              <Toggle k="devMode" on={settings.devMode} update={update} />
            </Row>
          )}
        </div>
      </div>
    </div>
  );
}
