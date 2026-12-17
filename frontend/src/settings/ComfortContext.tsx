import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEV_TOOLS, SIMULATION } from '../config';
import { readJSON, writeJSON } from '../lib/storage';

export interface ComfortSettings {
  /** How long the hand must rest on a target to select it. */
  dwellMs: number;
  largeTargets: boolean;
  sounds: boolean;
  /** Show the camera like a mirror (moving right moves the cursor right). */
  mirror: boolean;
  /** 0 = raw, 1 = very smooth. */
  smoothing: number;
  /** Temporary developer fallback: mouse drives the hand cursor; clicks and keys are accepted. */
  devMode: boolean;
}

export const DWELL_OPTIONS = [1000, 1500, 2000, 3000];

const DEFAULTS: ComfortSettings = {
  dwellMs: 1500,
  largeTargets: false,
  sounds: true,
  mirror: true,
  smoothing: 0.6,
  devMode: false,
};

const KEY = 'movemind.comfort';

interface ComfortContextValue {
  settings: ComfortSettings;
  update(patch: Partial<ComfortSettings>): void;
  panelOpen: boolean;
  setPanelOpen(open: boolean): void;
}

const ComfortContext = createContext<ComfortContextValue | null>(null);

function initialSettings(): ComfortSettings {
  const stored = readJSON('local', KEY, DEFAULTS);
  // Developer mouse mode never exists in production builds, and never during hand simulation.
  if (!DEV_TOOLS || SIMULATION) return { ...stored, devMode: false };
  const params = new URLSearchParams(window.location.search);
  if (params.get('dev') === '1') stored.devMode = true;
  if (params.get('dev') === '0') stored.devMode = false;
  return stored;
}

export function ComfortProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(initialSettings);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    writeJSON('local', KEY, settings);
    const root = document.documentElement;
    root.dataset.largeTargets = String(settings.largeTargets);
    root.dataset.devPointer = String(settings.devMode);
  }, [settings]);

  // Ctrl+Shift+D toggles developer mouse mode (development builds only).
  useEffect(() => {
    if (!DEV_TOOLS) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setSettings((s) => ({ ...s, devMode: !s.devMode }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const value = useMemo(
    () => ({
      settings,
      update: (patch: Partial<ComfortSettings>) => setSettings((s) => ({ ...s, ...patch })),
      panelOpen,
      setPanelOpen,
    }),
    [settings, panelOpen],
  );

  return <ComfortContext.Provider value={value}>{children}</ComfortContext.Provider>;
}

export function useComfort() {
  const ctx = useContext(ComfortContext);
  if (!ctx) throw new Error('useComfort must be used inside ComfortProvider');
  return ctx;
}
