// Registered MoveMind players and which Bluetooth device belongs to whom. Stored in this browser
// (localStorage) so a device is recognised in future sessions. No server, no account, no real
// names required: a player is an avatar + a generated UserID.
import type { DeviceLink, PlayerProfile } from './types';

export const AVATARS = [
  { avatar: '🦊', name: 'Fox' },
  { avatar: '🐼', name: 'Panda' },
  { avatar: '🐸', name: 'Frog' },
  { avatar: '🦁', name: 'Lion' },
  { avatar: '🐙', name: 'Octopus' },
  { avatar: '🦉', name: 'Owl' },
];

export interface PlayerStore {
  players: PlayerProfile[];
  /** deviceKey → link */
  links: Record<string, DeviceLink>;
  /** Demo devices granted "permission" (demo mode only). */
  demoPermitted: string[];
  demoMode: boolean;
  /** Computer Bluetooth (server-side Bleak scanning) selected; wins over demoMode. */
  computerMode?: boolean;
  /** Device that was connected most recently: tried first when reconnecting after a reload. */
  lastDevice?: string;
}

export const EMPTY_STORE: PlayerStore = { players: [], links: {}, demoPermitted: [], demoMode: false };
export const STORE_KEY = 'movemind.players';

const ID_CHARS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no 0/O/1/I/L confusion

export function newUserId(taken: Iterable<string>, random: () => number = Math.random): string {
  const used = new Set(taken);
  for (;;) {
    const id = `MM-${Array.from({ length: 4 }, () => ID_CHARS[Math.floor(random() * ID_CHARS.length)]).join('')}`;
    if (!used.has(id)) return id;
  }
}

export function createPlayer(store: PlayerStore, avatar: string, name: string, now = new Date()): [PlayerStore, PlayerProfile] {
  const sameName = store.players.filter((p) => p.name === name || p.name.startsWith(`${name} `)).length;
  const player: PlayerProfile = {
    userId: newUserId(store.players.map((p) => p.userId)),
    name: sameName ? `${name} ${sameName + 1}` : name,
    avatar,
    createdAt: now.toISOString(),
    lastSeen: null,
    sessions: 0,
  };
  return [{ ...store, players: [...store.players, player] }, player];
}

/** One device belongs to one player; a player may own several devices. */
export function linkDevice(store: PlayerStore, deviceKey: string, deviceName: string, userId: string, now = new Date()): PlayerStore {
  if (!store.players.some((p) => p.userId === userId)) throw new Error(`Unknown UserID ${userId}`);
  return {
    ...store,
    links: { ...store.links, [deviceKey]: { userId, deviceName, demo: deviceKey.startsWith('demo:'), linkedAt: now.toISOString() } },
  };
}

export function unlinkDevice(store: PlayerStore, deviceKey: string): PlayerStore {
  const links = { ...store.links };
  delete links[deviceKey];
  return { ...store, links };
}

/** The player a device belongs to, or null if the device is not linked yet. */
export function playerForDevice(store: PlayerStore, deviceKey: string): PlayerProfile | null {
  const link = store.links[deviceKey];
  return (link && store.players.find((p) => p.userId === link.userId)) || null;
}

export function touchPlayer(store: PlayerStore, userId: string, patch: { sessionFinished?: boolean } = {}, now = new Date()): PlayerStore {
  return {
    ...store,
    players: store.players.map((p) =>
      p.userId === userId ? { ...p, lastSeen: now.toISOString(), sessions: p.sessions + (patch.sessionFinished ? 1 : 0) } : p,
    ),
  };
}

/** Defensive parse of whatever is in localStorage. */
export function parseStore(raw: unknown): PlayerStore {
  if (!raw || typeof raw !== 'object') return EMPTY_STORE;
  const r = raw as Partial<PlayerStore>;
  const players = Array.isArray(r.players) ? r.players.filter((p) => p && typeof p.userId === 'string' && typeof p.name === 'string') : [];
  const ids = new Set(players.map((p) => p.userId));
  const links = Object.fromEntries(
    Object.entries(r.links && typeof r.links === 'object' ? r.links : {}).filter(([, l]) => l && ids.has((l as DeviceLink).userId)),
  ) as Record<string, DeviceLink>;
  return {
    players,
    links,
    demoPermitted: Array.isArray(r.demoPermitted) ? r.demoPermitted.filter((x) => typeof x === 'string') : [],
    demoMode: r.demoMode === true,
    ...(r.computerMode === true && { computerMode: true }),
    ...(typeof r.lastDevice === 'string' && { lastDevice: r.lastDevice }),
  };
}
