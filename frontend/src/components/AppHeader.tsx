import { TechniquePill } from '../interaction/TechniquePill';
import { useNavigate } from 'react-router-dom';
import { useBluetooth, useBluetoothState } from '../bluetooth/BluetoothContext';
import { useLearningState } from '../learning/LearningContext';
import { useComfort } from '../settings/ComfortContext';
import { DwellButton } from './DwellButton';
import { Logo } from './Logo';
import { StatusPill } from './StatusPill';

/** `showHome` adds a gesture “Home” pill for screens that otherwise have no way back. */
export function AppHeader({ showHome = false }: { showHome?: boolean }) {
  const { setPanelOpen } = useComfort();
  const navigate = useNavigate();
  const bt = useBluetooth();
  const learner = useLearningState((s) => s.learner);
  const demo = useBluetoothState((s) => s.mode === 'demo');
  const pill = 'h-[3.25rem] rounded-full bg-white px-6 text-[1.1rem] font-medium text-ink shadow-sm';
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 px-6 lg:px-[4.25rem] pt-8">
      <Logo />
      <div className="flex items-center gap-5">
        <StatusPill />
        <TechniquePill />
        {showHome && (
          <DwellButton onSelect={() => navigate('/')} aria-label="Back to home" className={pill}>
            ⌂ Home
          </DwellButton>
        )}
        <DwellButton onSelect={() => bt.setPanelOpen(true)} aria-label="Player and Bluetooth device" className={pill} data-testid="player-pill">
          {learner.guest ? '👤 Player' : `${learner.avatar} ${learner.name}`}
          {demo && <span className="ml-2 rounded-full bg-sun px-2 py-0.5 text-[0.8rem] font-bold">DEMO</span>}
        </DwellButton>
        <DwellButton onSelect={() => setPanelOpen(true)} aria-label="Open comfort settings" className={pill}>
          ♿ Comfort
        </DwellButton>
      </div>
    </header>
  );
}
