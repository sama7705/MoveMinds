// Bluetooth player identification, framework-free so it can be unit-tested. Flow:
//   grown-up picks a device (browser chooser, needs a real click) → GATT connect →
//   device key looked up in the stored links → that player's profile becomes active.
// A dropped link is retried automatically; a device that comes back loads the same player.
import { createStore, type Store } from '../gesture/store';
import type { ComputerBluetoothAdapter, ScannedDevice } from './computerBluetooth';
import { DemoBluetoothAdapter } from './demoBluetooth';
import { createPlayer, linkDevice, playerForDevice, touchPlayer, unlinkDevice, type PlayerStore } from './players';
import type { BleAdapter, BleConnection, BtError, BtProblem, PlayerProfile } from './types';
import { toBtError } from './webBluetooth';

export type BtStatus = 'idle' | 'choosing' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export type BtMode = 'real' | 'demo' | 'computer';

export interface BtSnapshot {
  mode: BtMode;
  /** Why the current mode cannot work at all (null = usable). */
  problem: BtProblem | null;
  status: BtStatus;
  device: { key: string; name: string; demo: boolean } | null;
  battery: number | null;
  /** Last failed action, shown until the next attempt. */
  error: BtError | null;
  /** Active MoveMind player, loaded from the connected device's link. */
  player: PlayerProfile | null;
  players: PlayerStore;
  canRemember: boolean;
  panelOpen: boolean;
  /** Computer Bluetooth scan (started by a hand-hold; results are hand-hold cards). */
  scan: { running: boolean; devices: ScannedDevice[]; done: boolean };
}

interface Options {
  web: BleAdapter;
  demo: DemoBluetoothAdapter;
  /** Server-side Bleak scanning; optional so tests and builds without a backend still work. */
  computer?: ComputerBluetoothAdapter;
  load(): PlayerStore;
  save(store: PlayerStore): void;
  /** Automatic reconnect attempts after an unexpected disconnect (ms between tries). */
  retryDelaysMs?: number[];
}

export class BluetoothController {
  readonly store: Store<BtSnapshot>;
  private conn: BleConnection | null = null;
  /** Last device the grown-up picked, kept so a failed link can be retried without the chooser. */
  private last: BleConnection | null = null;
  private unsubscribe: (() => void) | null = null;
  private generation = 0;
  private initRun = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly delays: number[];

  constructor(private opts: Options) {
    const players = opts.load();
    opts.demo.permitted = new Set(players.demoPermitted);
    this.delays = opts.retryDelaysMs ?? [1000, 2000, 4000];
    this.store = createStore<BtSnapshot>({
      mode: players.computerMode && opts.computer ? 'computer' : players.demoMode ? 'demo' : 'real',
      problem: null,
      status: 'idle',
      device: null,
      battery: null,
      error: null,
      player: null,
      players,
      canRemember: false,
      panelOpen: false,
      scan: { running: false, devices: [], done: false },
    });
    for (const [key, link] of Object.entries(players.links)) {
      if (key.startsWith('bleak:')) opts.computer?.known.set(key.slice(6), link.deviceName);
    }
  }

  private get adapter(): BleAdapter {
    const { mode } = this.store.get();
    if (mode === 'computer' && this.opts.computer) return this.opts.computer;
    return mode === 'demo' ? this.opts.demo : this.opts.web;
  }

  private persist(players: PlayerStore) {
    this.opts.save(players);
    const s = this.store.get();
    const player = s.player && (players.players.find((p) => p.userId === s.player!.userId) ?? null);
    this.store.set({ players, player });
  }

  /** Checks support, then silently reconnects to an already-permitted, linked device if possible. */
  async init() {
    const run = ++this.initRun; // a newer init (or dispose) cancels this one
    const adapter = this.adapter;
    const problem = await adapter.problem();
    if (run !== this.initRun) return;
    this.store.set({ problem, canRemember: adapter.canRemember });
    if (problem) return;
    const { links, lastDevice } = this.store.get().players;
    const remembered = (await adapter.remembered()).sort((a, b) => Number(b.key === lastDevice) - Number(a.key === lastDevice));
    for (const c of remembered) {
      if (run !== this.initRun || this.conn) return;
      if (!links[c.key] || adapter !== this.adapter) continue;
      if (await this.attach(c, { quiet: true })) return;
    }
  }

  setPanelOpen(panelOpen: boolean) {
    this.store.set({ panelOpen });
  }

  async setMode(mode: BtMode) {
    if (mode === this.store.get().mode || (mode === 'computer' && !this.opts.computer)) return;
    this.disconnect();
    this.persist({ ...this.store.get().players, demoMode: mode === 'demo', computerMode: mode === 'computer' });
    this.store.set({ mode, player: null, error: null, device: null, status: 'idle', scan: { running: false, devices: [], done: false } });
    await this.init();
  }

  /** Computer Bluetooth: scans for advertising devices (no chooser, so a hand-hold can start it). */
  async scanNearby(seconds = 5) {
    const computer = this.opts.computer;
    if (!computer || this.store.get().mode !== 'computer' || this.store.get().scan.running) return;
    this.store.set({ scan: { ...this.store.get().scan, running: true }, error: null });
    try {
      const devices = await computer.scan(seconds);
      for (const d of devices) {
        const key = `bleak:${d.address.toUpperCase()}`;
        // A linked device seen in the scan is recognised straight away.
        if (!this.conn && this.store.get().players.links[key]) {
          this.store.set({ scan: { running: false, devices, done: true } });
          this.attachSeen(computer.connection(d.address, this.store.get().players.links[key].deviceName));
          return;
        }
      }
      this.store.set({ scan: { running: false, devices, done: true } });
    } catch (err) {
      this.store.set({ scan: { running: false, devices: [], done: true }, error: toBtError(err) });
    }
  }

  /** The scan already proved the device is advertising, so skip the second presence check. */
  private attachSeen(conn: BleConnection) {
    if (this.conn && this.conn.key !== conn.key) this.release(true);
    const gen = ++this.generation;
    this.conn = conn;
    this.last = conn;
    this.unsubscribe?.();
    this.unsubscribe = conn.onDisconnected(() => this.onDrop(gen));
    this.store.set({ device: { key: conn.key, name: conn.name, demo: false } });
    this.recognise(conn.key, { battery: null });
  }

  /** Computer Bluetooth: picks a device from the scan results (it was just seen advertising). */
  pick(address: string, name: string) {
    if (!this.opts.computer || this.store.get().mode !== 'computer') return;
    this.attachSeen(this.opts.computer.connection(address, name));
  }

  /** Opens the device chooser (real: browser dialog, needs a physical click; demo: picks `demoId`). */
  async pair(demoId?: string) {
    this.store.set({ status: 'choosing', error: null });
    try {
      const conn = await this.adapter.choose(demoId);
      if (this.store.get().mode === 'demo') {
        this.persist({ ...this.store.get().players, demoPermitted: [...this.opts.demo.permitted] });
      }
      await this.attach(conn);
    } catch (err) {
      this.store.set({ status: this.conn ? 'connected' : 'idle', error: toBtError(err) });
    }
  }

  private async attach(conn: BleConnection, { quiet = false } = {}): Promise<boolean> {
    if (this.conn && this.conn.key !== conn.key) this.release(true);
    const gen = ++this.generation;
    this.store.set({ status: 'connecting', device: { key: conn.key, name: conn.name, demo: conn.demo } });
    try {
      const { battery } = await conn.connect();
      if (gen !== this.generation) return false;
      this.conn = conn;
      this.last = conn;
      this.unsubscribe?.();
      this.unsubscribe = conn.onDisconnected(() => this.onDrop(gen));
      this.recognise(conn.key, { battery });
      return true;
    } catch (err) {
      if (gen !== this.generation) return false;
      if (!quiet) this.last = conn;
      const status: BtStatus = this.conn ? 'connected' : this.last ? 'disconnected' : 'idle';
      const device = this.conn ?? this.last;
      this.store.set({ status, device: device && { key: device.key, name: device.name, demo: device.demo }, error: quiet ? null : toBtError(err) });
      return false;
    }
  }

  /** Device connected: load the player it is linked to (or none, so the grown-up can link it). */
  private recognise(key: string, extra: { battery: number | null }) {
    let players: PlayerStore = { ...this.store.get().players, lastDevice: key };
    const player = playerForDevice(players, key);
    if (player) players = touchPlayer(players, player.userId);
    this.opts.save(players);
    this.store.set({ ...extra, status: 'connected', error: null, players, player: player && players.players.find((p) => p.userId === player.userId)! });
  }

  private onDrop(gen: number) {
    if (gen !== this.generation || !this.conn) return;
    // The player stays active (a game in progress is not interrupted); we try to get the link back.
    this.store.set({ status: 'reconnecting' });
    this.retry(gen, 0);
  }

  private retry(gen: number, attempt: number) {
    if (attempt >= this.delays.length) {
      this.store.set({ status: 'disconnected', error: toBtError(Object.assign(new Error(''), { name: 'NetworkError' })) });
      return;
    }
    this.retryTimer = setTimeout(async () => {
      const conn = this.conn;
      if (gen !== this.generation || !conn) return;
      try {
        const { battery } = await conn.connect();
        if (gen === this.generation) this.recognise(conn.key, { battery });
      } catch {
        if (gen === this.generation) this.retry(gen, attempt + 1);
      }
    }, this.delays[attempt]);
  }

  /** Manual reconnect to the last device (no chooser needed, so a dwell selection is fine). */
  async reconnect() {
    const conn = this.conn ?? this.last;
    if (!conn) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.conn = null;
    await this.attach(conn);
  }

  private release(silent: boolean) {
    this.generation++;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.unsubscribe?.();
    this.unsubscribe = null;
    const conn = this.conn;
    this.conn = null;
    this.last = null;
    conn?.disconnect();
    if (!silent) this.store.set({ status: 'idle', device: null, battery: null, player: null });
  }

  /** Grown-up disconnects on purpose: the player is signed out. */
  disconnect() {
    this.release(false);
  }

  /** Registers a new player (avatar + generated UserID) and links the connected device to them. */
  createAndLink(avatar: string, name: string) {
    const [players, player] = createPlayer(this.store.get().players, avatar, name);
    this.persist(players);
    this.link(player.userId);
  }

  /** Links the connected device to a student registered on the server (class list). */
  linkClassStudent(student: { userId: string; name: string; avatar: string }) {
    let players = this.store.get().players;
    if (!players.players.some((p) => p.userId === student.userId)) {
      players = {
        ...players,
        players: [...players.players, { ...student, createdAt: new Date().toISOString(), lastSeen: null, sessions: 0 }],
      };
      this.persist(players);
    }
    this.link(student.userId);
  }

  link(userId: string) {
    const device = this.store.get().device;
    if (!device || this.store.get().status !== 'connected') return;
    this.persist(linkDevice(this.store.get().players, device.key, device.name, userId));
    this.recognise(device.key, { battery: this.store.get().battery });
  }

  unlink() {
    const device = this.store.get().device;
    if (!device) return;
    this.persist(unlinkDevice(this.store.get().players, device.key));
    this.store.set({ player: null });
  }

  /** Called when a game round finishes, so the profile counts sessions. */
  finishSession() {
    const p = this.store.get().player;
    if (p) this.persist(touchPlayer(this.store.get().players, p.userId, { sessionFinished: true }));
  }

  /** Demo only: drop / restore the link as if the device left range or was switched off. */
  demoSwitch(id: string, on: boolean) {
    if (on) this.opts.demo.switchOn(id);
    else this.opts.demo.switchOff(id);
  }

  dispose() {
    this.initRun++;
    this.release(true);
  }
}
