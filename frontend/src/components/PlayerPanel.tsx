import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCamera } from '../camera/CameraContext';
import { captureJpeg } from '../face/capture';
import { faceApi, identifyMessage, type IdentifyResult } from '../face/faceApi';
import { DEV_TOOLS } from '../config';
import { useBluetooth, useBluetoothState } from '../bluetooth/BluetoothContext';
import { deviceLabel } from '../bluetooth/computerBluetooth';
import { DEMO_DEVICES } from '../bluetooth/demoBluetooth';
import { AVATARS, playerForDevice } from '../bluetooth/players';
import { classSelection, selectClassStudent, type ClassStudent } from '../learning/classSelection';
import { useClassList } from '../learning/useClassList';
import { useStoreSelector } from '../gesture/store';
import { PROBLEM_TEXT } from '../bluetooth/webBluetooth';
import { useGesture } from '../gesture/GestureContext';
import { cn } from '../lib/cn';
import { DwellButton } from './DwellButton';

function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-canvas px-6 py-4">
      <p className="text-[1.25rem] font-semibold text-ink">{title}</p>
      {hint && <p className="text-[0.95rem] text-muted">{hint}</p>}
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

function Choice({ active = false, label, onSelect, adultClick }: { active?: boolean; label: ReactNode; onSelect: () => void; adultClick?: boolean }) {
  return (
    <DwellButton
      onSelect={onSelect}
      adultClick={adultClick}
      aria-pressed={active}
      className={cn('min-h-[3.5rem] rounded-2xl px-5 text-[1.1rem] font-semibold', active ? 'bg-brand text-white' : 'bg-white text-ink')}
    >
      {label}
    </DwellButton>
  );
}

const STATUS_TEXT = {
  idle: 'No device connected',
  choosing: 'Waiting for the Bluetooth chooser…',
  connecting: 'Connecting…',
  connected: 'Connected',
  reconnecting: 'Connection lost, reconnecting…',
  disconnected: 'Disconnected',
} as const;

/**
 * Player identification by Bluetooth device (grown-up setup, like the camera permission).
 * Everything is a hand-hold target except opening the browser's Bluetooth chooser, which
 * browsers only allow after a physical click or tap. Computer Bluetooth (server-side Bleak scan)
 * avoids the chooser, so it is hand-hold only.
 */
/** "Look at the camera": face identification. Students open with their context; staff go to the PIN screen. */
function FaceSection({ onDone }: { onDone: () => void }) {
  const { stream } = useCamera();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<IdentifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function lookAtCamera() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const jpeg = await captureJpeg(stream);
      if (!jpeg) throw new Error('The camera is not ready yet.');
      const r = await faceApi.identify(jpeg);
      setResult(r);
      if (r.status === 'known' && !r.requiresPin) selectClassStudent({ userId: r.userId, name: r.name, avatar: r.avatar });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const staff = result?.status === 'known' && result.requiresPin ? result : null;
  return (
    <Section
      title="📷 Look at the camera"
      hint="Face identification runs on the school's own computer. It only finds students registered by a teacher with consent; teachers and admins still type their PIN."
    >
      <Choice label={busy ? '📷 Looking…' : '📷 Who am I?'} onSelect={() => !busy && void lookAtCamera()} />
      {result && (
        <p
          role="status"
          data-testid="face-result"
          className={cn('w-full rounded-2xl px-5 py-3 text-[1.25rem] font-bold text-ink', result.status === 'known' ? 'bg-mint' : 'bg-sun')}
        >
          {result.status === 'known' && `${result.avatar} `}
          {identifyMessage(result)}
        </p>
      )}
      {staff && (
        <Choice
          adultClick
          label={`🔒 Go to ${staff.role === 'admin' ? 'admin' : 'teacher'} sign-in`}
          onSelect={() => {
            onDone();
            navigate(`/${staff.role === 'admin' ? 'admin' : 'teacher'}?user=${staff.userId}`);
          }}
        />
      )}
      {error && (
        <p role="alert" className="w-full rounded-2xl bg-coral px-5 py-3 text-[1.05rem] text-ink">
          {error}
        </p>
      )}
    </Section>
  );
}

export function PlayerPanel() {
  const bt = useBluetooth();
  const s = useBluetoothState((x) => x);
  const classStudent = useStoreSelector(classSelection, (x) => x.student);
  const classList = useClassList(s.panelOpen);
  const { engine } = useGesture();

  useEffect(() => {
    engine.reset();
    if (!s.panelOpen || !DEV_TOOLS) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && bt.setPanelOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s.panelOpen, engine, bt]);

  if (!s.panelOpen) return null;
  const demo = s.mode === 'demo';
  const computer = s.mode === 'computer';
  const connected = s.status === 'connected';
  const linked = s.device ? playerForDevice(s.players, s.device.key) : null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-6" role="dialog" aria-modal aria-labelledby="player-title" data-testid="player-panel">
      <div className="flex max-h-[92vh] w-full max-w-[56rem] flex-col rounded-[2rem] bg-white p-8 shadow-2xl">
        <div className="mb-4 flex shrink-0 items-center justify-between gap-4">
          <h2 id="player-title" className="text-[2.25rem] font-bold text-ink">
            👤 Player &amp; device
          </h2>
          <DwellButton onSelect={() => bt.setPanelOpen(false)} className="min-h-[3.75rem] rounded-2xl bg-brand px-8 text-[1.25rem] font-bold text-white">
            ✓ Done
          </DwellButton>
        </div>
        {demo && (
          <p className="mb-3 shrink-0 rounded-2xl bg-sun px-5 py-3 text-[1.05rem] font-semibold text-ink" data-testid="bt-demo-banner">
            DEMO MODE: simulated Bluetooth devices for testing. No real device or radio is used.
          </p>
        )}

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <section className="flex items-center gap-5 rounded-3xl bg-lavender px-6 py-4" data-testid="bt-status">
            <span className="text-[3rem]" aria-hidden>
              {classStudent?.avatar ?? s.player?.avatar ?? '❔'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[1.5rem] font-bold text-ink">
                {classStudent
                  ? `${classStudent.name} · ${classStudent.userId} (class list)`
                  : s.player
                    ? `${s.player.name} · ${s.player.userId}`
                    : 'No player yet'}
              </p>
              <p className="text-[1rem] text-muted">
                {computer && connected ? 'Seen nearby (identified)' : STATUS_TEXT[s.status]}
                {s.device && ` · ${s.device.name}${s.device.demo ? ' (demo)' : ''}`}
                {connected && s.battery !== null && ` · battery ${s.battery}%`}
                {s.player && ` · ${s.player.sessions} game${s.player.sessions === 1 ? '' : 's'} played`}
              </p>
            </div>
            {(s.status === 'disconnected' || s.status === 'reconnecting') && <Choice label="↻ Reconnect" onSelect={() => void bt.reconnect()} />}
            {connected && <Choice label="Disconnect" onSelect={() => bt.disconnect()} />}
          </section>

          {(classList.length > 0 || classStudent) && (
            <Section
              title={classStudent ? `Playing as ${classStudent.avatar} ${classStudent.name} (class list)` : 'Who are you? (class list)'}
              hint="Students registered by the school. Hold your own name. Your teacher's activities and your colours load for you."
            >
              {classStudent ? (
                <Choice label="Stop playing as this student" onSelect={() => selectClassStudent(null)} />
              ) : (
                classList.map((c) => <Choice key={c.userId} label={`${c.avatar} ${c.name}`} onSelect={() => selectClassStudent(c)} />)
              )}
            </Section>
          )}

          <FaceSection onDone={() => bt.setPanelOpen(false)} />

          {s.error && (
            <p role="alert" className="rounded-2xl bg-coral px-5 py-3 text-[1.05rem] text-ink" data-testid="bt-error">
              {PROBLEM_TEXT[s.error.problem]}
            </p>
          )}

          {connected && s.device && (
            <Section
              title={linked ? `This device belongs to ${linked.avatar} ${linked.name}` : 'Who is this device for?'}
              hint={linked ? `UserID ${linked.userId}. It will load this player every time it connects.` : 'Pick a player, or make a new one. A UserID is created for them.'}
            >
              {linked ? (
                <Choice label="Unlink device" onSelect={() => bt.unlink()} />
              ) : (
                <>
                  {classList
                    .filter((c: ClassStudent) => !s.players.players.some((p) => p.userId === c.userId))
                    .map((c: ClassStudent) => (
                      <Choice key={c.userId} label={`${c.avatar} ${c.name} (class)`} onSelect={() => bt.linkClassStudent(c)} />
                    ))}
                  {s.players.players.map((p) => (
                    <Choice key={p.userId} label={`${p.avatar} ${p.name}`} onSelect={() => bt.link(p.userId)} />
                  ))}
                  {AVATARS.map((a) => (
                    <Choice key={a.name} label={`＋ ${a.avatar} New ${a.name}`} onSelect={() => bt.createAndLink(a.avatar, a.name)} />
                  ))}
                </>
              )}
            </Section>
          )}

          {computer ? (
            <Section
              title="Computer Bluetooth (hand-hold scan)"
              hint={
                s.problem
                  ? PROBLEM_TEXT[s.problem]
                  : 'This computer listens for nearby Bluetooth devices. Hold your hand on Scan, then on a device. A linked device is recognised when it is seen nearby. Devices that need pairing must be paired once in the computer’s Bluetooth settings.'
              }
            >
              {!s.problem && (
                <Choice label={s.scan.running ? '📡 Scanning… (5 s)' : '📡 Scan for devices'} onSelect={() => void bt.scanNearby()} />
              )}
              {s.scan.done && !s.scan.running && s.scan.devices.length === 0 && !s.error && (
                <p className="w-full text-[0.95rem] text-muted">No devices found. Switch the device on, bring it close, and scan again.</p>
              )}
              <div className="flex w-full flex-wrap gap-2" data-testid="bt-scan-results">
                {s.scan.devices.map((d) => {
                  const key = `bleak:${d.address.toUpperCase()}`;
                  const owner = playerForDevice(s.players, key);
                  return (
                    <Choice
                      key={d.address}
                      active={s.device?.key === key && connected}
                      label={`${deviceLabel(d)}${d.rssi !== null ? ` · ${d.rssi} dBm` : ''}${owner ? ` · ${owner.avatar} ${owner.name}` : ''}`}
                      onSelect={() => bt.pick(d.address, deviceLabel(d))}
                    />
                  );
                })}
              </div>
            </Section>
          ) : demo ? (
            <Section title="Demo devices" hint="Pretend devices. Switch one off to test disconnection, then on again.">
              {DEMO_DEVICES.map((d) => {
                const owner = playerForDevice(s.players, `demo:${d.id}`);
                const isThis = s.device?.key === `demo:${d.id}`;
                return (
                  <div key={d.id} className="flex flex-wrap items-center gap-2">
                    <Choice
                      active={isThis && connected}
                      label={`${d.name}${owner ? ` · ${owner.avatar} ${owner.name}` : ''}`}
                      onSelect={() => void bt.pair(d.id)}
                    />
                    {isThis && <Choice label="Switch off" onSelect={() => bt.demoSwitch(d.id, false)} />}
                    {isThis && <Choice label="Switch on" onSelect={() => bt.demoSwitch(d.id, true)} />}
                  </div>
                );
              })}
            </Section>
          ) : (
            <Section
              title="Find a Bluetooth device (grown-up)"
              hint={
                s.problem
                  ? PROBLEM_TEXT[s.problem]
                  : 'Opens Chrome’s own Bluetooth list. For security Chrome needs a real click, tap or key press here; a hand-hold cannot open it. For hands-free pairing use Computer Bluetooth below.'
              }
            >
              {!s.problem && <Choice adultClick label="🔍 Find device…" onSelect={() => void bt.pair()} />}
              {!s.problem && !s.canRemember && (
                <p className="w-full text-[0.9rem] text-muted">
                  This browser cannot reconnect by itself after a reload: pick the same device again and its player loads automatically.
                </p>
              )}
            </Section>
          )}

          <Section title="Bluetooth mode">
            <Choice active={s.mode === 'real'} label="Browser Bluetooth" onSelect={() => void bt.setMode('real')} />
            <Choice active={computer} label="Computer Bluetooth" onSelect={() => void bt.setMode('computer')} />
            <Choice active={demo} label="Demo (no hardware)" onSelect={() => void bt.setMode('demo')} />
          </Section>

          {s.players.players.length > 0 && (
            <Section title="Registered players">
              {s.players.players.map((p) => {
                const devices = Object.values(s.players.links).filter((l) => l.userId === p.userId);
                return (
                  <p key={p.userId} className="w-full text-[1rem] text-ink">
                    {p.avatar} <b>{p.name}</b> · {p.userId} · {devices.length ? devices.map((d) => d.deviceName).join(', ') : 'no device'}
                  </p>
                );
              })}
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
