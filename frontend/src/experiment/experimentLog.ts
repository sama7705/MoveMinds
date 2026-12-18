// Automatic logging for the technique experiment. Active only when the page is opened with an
// anonymous participant ID: /?participant=P01&technique=object (the ID stays for this tab).
// Events are sent to POST /api/experiment/log every 2 s. No names, user IDs or images are sent.
import { API_URL } from '../config';
import { interactionStore } from '../interaction/commands';
import { readRaw, writeJSON } from '../lib/storage';

const KEY = 'movemind.experiment';

interface ExperimentState {
  participant: string;
  session: string;
}

function initial(): ExperimentState | null {
  const fromUrl = new URLSearchParams(window.location.search).get('participant');
  if (fromUrl === 'off') {
    writeJSON('session', KEY, null);
    return null;
  }
  if (fromUrl && /^P\d{2}$/.test(fromUrl)) {
    const state = { participant: fromUrl, session: `${fromUrl}-${Date.now().toString(36)}` };
    writeJSON('session', KEY, state);
    return state;
  }
  return readRaw<ExperimentState>('session', KEY);
}

let state: ExperimentState | null = typeof window === 'undefined' ? null : initial();
let queue: { type: string; t: number; at: string; data: Record<string, unknown> }[] = [];
let timer: ReturnType<typeof setInterval> | null = null;

export function experimentParticipant(): string | null {
  return state?.participant ?? null;
}

export function logExperiment(type: string, data: Record<string, unknown> = {}) {
  if (!state) return;
  queue.push({ type, t: performance.now(), at: new Date().toISOString(), data });
  timer ??= setInterval(() => void flush(), 2000);
}

export async function flush() {
  if (!state || !queue.length || !API_URL) return;
  const events = queue.splice(0, 500);
  const body = { participant: state.participant, session: state.session, technique: interactionStore.get().technique, events };
  try {
    const res = await fetch(`${API_URL}/api/experiment/log`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
    if (!res.ok) throw new Error(String(res.status));
  } catch {
    queue = [...events, ...queue].slice(-2000); // keep them for the next try
  }
}

export function resetExperimentForTest(s: ExperimentState | null) {
  state = s;
  queue = [];
}
