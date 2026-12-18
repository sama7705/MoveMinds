import { clearGazeMap, exportGazePoints, gazeStore, setEyeHelper } from '../gaze/gazeStore';
import { moodStore, setMoodHelper } from '../face/mood';
import { useEffect, type ReactNode } from 'react';
import { DEV_TOOLS } from '../config';
import { useCamera } from '../camera/CameraContext';
import { DWELL_OPTIONS, useComfort, type ComfortSettings } from '../settings/ComfortContext';
import { useGesture } from '../gesture/GestureContext';
import { cn } from '../lib/cn';
import { DwellButton } from './DwellButton';
import { useStoreSelector } from '../gesture/store';
import { interactionStore, setTechnique, TECHNIQUE_INFO, type Technique } from '../interaction/commands';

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

function Choice({ active = false, label, onSelect }: { active?: boolean; label: string; onSelect: () => void }) {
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
  const moodEnabled = useStoreSelector(moodStore, (m) => m.enabled);
  const eye = useStoreSelector(gazeStore, (g) => g);
  const { engine } = useGesture();
  const technique = useStoreSelector(interactionStore, (s) => s.technique);
  const camera = useCamera();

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
          <div className="rounded-3xl bg-sun-soft px-6 py-4" data-testid="technique-switch">
            <p className="text-[1.25rem] font-semibold text-ink">How do you want to play?</p>
            <p className="text-[0.95rem] text-muted">
              Hand hold always works. Body and object moves add swipes: 👈👉 pick an answer, 👆 choose / next, 👇 scroll, 🔄 hear the question again.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {(Object.keys(TECHNIQUE_INFO) as Technique[]).map((t) => (
                <DwellButton
                  key={t}
                  onSelect={() => setTechnique(t)}
                  aria-pressed={technique === t}
                  className={cn('min-h-[4.5rem] rounded-2xl px-3 text-left', technique === t ? 'bg-brand text-white' : 'bg-white text-ink')}
                >
                  <span className="block text-[1.2rem] font-bold">{TECHNIQUE_INFO[t].icon} {TECHNIQUE_INFO[t].label}</span>
                  <span className={cn('block text-[0.9rem]', technique === t ? 'text-white/85' : 'text-muted')}>{TECHNIQUE_INFO[t].hint}</span>
                </DwellButton>
              ))}
            </div>
          </div>
          {/* Requirement 10: camera start/stop. Off stops every camera feature at once (privacy / a break).
              Turning it on again also accepts a mouse or touch click, because hand control needs the camera. */}
          <Row
            title="Camera"
            hint={
              camera.status === 'active'
                ? 'On. Turn it off for a break or for privacy: hand, body, object, mood and eye features all stop.'
                : 'Off. A grown-up can turn it on again with the mouse or by touch.'
            }
          >
            {camera.status === 'active' ? (
              <Choice label="⏸ Turn off" onSelect={camera.stop} />
            ) : (
              <DwellButton
                onSelect={() => void camera.start()}
                adultClick
                data-testid="camera-on"
                className="min-h-[3.5rem] min-w-[5rem] rounded-2xl bg-brand px-4 text-[1.1rem] font-semibold text-white"
              >
                ▶ Turn on
              </DwellButton>
            )}
          </Row>
          <Row
            title="Mood helper (camera)"
            hint="Optional. The camera guesses your expression and the screen can cheer you on, calm down or offer help. It can be wrong, keeps nothing and never changes your score."
          >
            <Choice active={moodEnabled} label="On" onSelect={() => setMoodHelper(true)} />
            <Choice active={!moodEnabled} label="Off" onSelect={() => setMoodHelper(false)} />
          </Row>
          <Row
            title="Eye helper (camera)"
            hint={`Optional. After a 9-star calibration the camera estimates roughly where you look; the part of the screen you look at most in 10 s glows softly. ${
              eye.enabled ? (eye.calibration ? `Calibrated (error ≈ ${Math.round(eye.calibration.error * 100)}% of the screen).` : 'Not calibrated yet.') : ''
            }${eye.status === 'error' ? ` Problem: ${eye.error}` : ''}`}
          >
            <Choice active={eye.enabled} label="On" onSelect={() => setEyeHelper(true)} />
            <Choice active={!eye.enabled} label="Off" onSelect={() => setEyeHelper(false)} />
            {eye.enabled && <Choice label="⭐ Calibrate" onSelect={() => (setPanelOpen(false), gazeStore.set({ calibrating: true }))} />}
            {eye.enabled && <Choice active={eye.showMap} label="🗺️ Gaze map" onSelect={() => gazeStore.set({ showMap: !eye.showMap })} />}
            {eye.enabled && eye.showMap && <Choice label="Clear map" onSelect={clearGazeMap} />}
            {eye.enabled && DEV_TOOLS && <Choice label="Save map data" onSelect={exportGazePoints} />}
          </Row>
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
