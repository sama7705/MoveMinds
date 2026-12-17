import { afterEach, describe, expect, it, vi } from 'vitest';
import { BluetoothController } from './BluetoothController';
import { ComputerBluetoothAdapter } from './computerBluetooth';
import { DemoBluetoothAdapter } from './demoBluetooth';
import { createPlayer, EMPTY_STORE, linkDevice, newUserId, parseStore, playerForDevice, type PlayerStore } from './players';
import { toBtError, WebBluetoothAdapter, type WebBluetooth, type WebBluetoothDevice } from './webBluetooth';

const flush = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
};

function memoryStorage(initial: PlayerStore = EMPTY_STORE) {
  let saved = initial;
  return { load: () => saved, save: (s: PlayerStore) => (saved = s), get: () => saved };
}

function controller(storage = memoryStorage(), web = new WebBluetoothAdapter(undefined)) {
  const demo = new DemoBluetoothAdapter();
  return { c: new BluetoothController({ web, demo, ...storage, retryDelaysMs: [100, 100] }), demo, storage };
}

afterEach(() => vi.useRealTimers());

describe('players store', () => {
  it('creates readable unique UserIDs', () => {
    const id = newUserId([]);
    expect(id).toMatch(/^MM-[A-Z2-9]{4}$/);
    expect(id.slice(3)).not.toMatch(/[01OIL]/);
    const seq = [0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5];
    expect(newUserId(['MM-AAAA'], () => seq.shift() ?? 0.1)).not.toBe('MM-AAAA');
  });

  it('links a device to a player and finds them again', () => {
    const [s1, fox] = createPlayer(EMPTY_STORE, '🦊', 'Fox');
    const [s2, fox2] = createPlayer(s1, '🦊', 'Fox');
    expect(fox2.name).toBe('Fox 2');
    const s3 = linkDevice(s2, 'ble:abc', 'Band', fox.userId);
    expect(playerForDevice(s3, 'ble:abc')?.userId).toBe(fox.userId);
    expect(playerForDevice(s3, 'ble:other')).toBeNull();
    expect(() => linkDevice(s3, 'ble:x', 'X', 'MM-NOPE')).toThrow();
  });

  it('ignores corrupt storage and drops links to missing players', () => {
    expect(parseStore('junk')).toEqual(EMPTY_STORE);
    const s = parseStore({ players: [{ userId: 'MM-AAAA', name: 'Fox' }], links: { a: { userId: 'MM-AAAA' }, b: { userId: 'MM-GONE' } }, demoMode: 'yes' });
    expect(Object.keys(s.links)).toEqual(['a']);
    expect(s.demoMode).toBe(false);
  });
});

describe('Web Bluetooth adapter', () => {
  it('reports unsupported browsers', async () => {
    expect(await new WebBluetoothAdapter(undefined).problem()).toBe('no-api');
    const off: WebBluetooth = { getAvailability: async () => false, requestDevice: vi.fn() };
    expect(await new WebBluetoothAdapter(off).problem()).toBe('adapter-off');
  });

  it('maps browser errors to actionable problems', () => {
    const e = (name: string, message: string) => Object.assign(new Error(message), { name });
    expect(toBtError(e('NotFoundError', 'User cancelled the requestDevice() chooser.')).problem).toBe('cancelled');
    expect(toBtError(e('NotFoundError', 'Bluetooth adapter not available.')).problem).toBe('adapter-off');
    expect(toBtError(e('SecurityError', 'Must be handling a user gesture to show a permission request.')).problem).toBe('needs-click');
    expect(toBtError(e('SecurityError', 'Origin is not allowed')).problem).toBe('policy');
    expect(toBtError(e('NotAllowedError', 'Permission denied')).problem).toBe('denied');
    expect(toBtError(e('NetworkError', 'GATT Server is disconnected.')).problem).toBe('connect-failed');
  });

  it('never opens the chooser without a real user activation', async () => {
    const requestDevice = vi.fn();
    const nav = globalThis.navigator as unknown as { userActivation?: { isActive: boolean } };
    const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: { ...nav, userActivation: { isActive: false } }, configurable: true });
    try {
      const err = await new WebBluetoothAdapter({ requestDevice }).choose().catch((x) => x);
      expect(toBtError(err).problem).toBe('needs-click');
      expect(requestDevice).not.toHaveBeenCalled();
    } finally {
      if (had) Object.defineProperty(globalThis, 'navigator', had);
    }
  });

  it('connects a chosen device, reads battery when present and recognises it by device.id', async () => {
    const target = new EventTarget() as WebBluetoothDevice;
    const server = {
      connected: false,
      connect: vi.fn(async () => server),
      disconnect: vi.fn(() => target.dispatchEvent(new Event('gattserverdisconnected'))),
      getPrimaryService: vi.fn(async () => ({ getCharacteristic: async () => ({ readValue: async () => new DataView(new Uint8Array([57]).buffer) }) })),
    };
    Object.assign(target, { id: 'opaque-id-1', name: 'Heart band', gatt: server });
    const bt: WebBluetooth = { requestDevice: vi.fn(async () => target) };
    const storage = memoryStorage();
    const { c } = controller(storage, new WebBluetoothAdapter(bt));
    await c.init();
    await c.pair();
    expect(c.store.get()).toMatchObject({ status: 'connected', battery: 57, device: { key: 'ble:opaque-id-1', name: 'Heart band', demo: false }, player: null });
    c.createAndLink('🐼', 'Panda');
    const panda = c.store.get().player!;
    expect(storage.get().links['ble:opaque-id-1'].userId).toBe(panda.userId);

    // New page load, browser without getDevices(): grown-up picks the same device again → same player.
    const { c: later } = controller(storage, new WebBluetoothAdapter(bt));
    await later.init();
    await later.pair();
    expect(later.store.get().player?.userId).toBe(panda.userId);
  });
});

describe('BluetoothController (demo adapter)', () => {
  it('pairs, links a new player and reloads them on the next visit without the chooser', async () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const { c } = controller(storage);
    await c.setMode('demo');
    const pairing = c.pair('wristband-red');
    await flush(400);
    await pairing;
    expect(c.store.get().status).toBe('connected');
    c.createAndLink('🦊', 'Fox');
    const fox = c.store.get().player!;
    expect(fox.userId).toMatch(/^MM-/);

    const { c: next } = controller(storage);
    expect(next.store.get().mode).toBe('demo');
    const init = next.init();
    await flush(400);
    await init;
    expect(next.store.get()).toMatchObject({ status: 'connected', player: { userId: fox.userId } });
    expect(next.store.get().player!.lastSeen).not.toBeNull();
  });

  it('keeps the player through a short drop and reconnects automatically', async () => {
    vi.useFakeTimers();
    const { c } = controller();
    await c.setMode('demo');
    const p = c.pair('wristband-blue');
    await flush(400);
    await p;
    c.createAndLink('🐸', 'Frog');
    c.demoSwitch('wristband-blue', false);
    expect(c.store.get()).toMatchObject({ status: 'reconnecting', player: { name: 'Frog' } });
    c.demoSwitch('wristband-blue', true);
    await flush(500);
    expect(c.store.get()).toMatchObject({ status: 'connected', player: { name: 'Frog' } });
  });

  it('gives up after the retries, then a manual reconnect (no chooser) works', async () => {
    vi.useFakeTimers();
    const { c } = controller();
    await c.setMode('demo');
    const p = c.pair('badge-green');
    await flush(400);
    await p;
    c.createAndLink('🦁', 'Lion');
    c.demoSwitch('badge-green', false);
    await flush(2000);
    expect(c.store.get()).toMatchObject({ status: 'disconnected', error: { problem: 'connect-failed' }, player: { name: 'Lion' } });
    c.demoSwitch('badge-green', true);
    const r = c.reconnect();
    await flush(400);
    await r;
    expect(c.store.get()).toMatchObject({ status: 'connected', error: null, player: { name: 'Lion' } });
  });

  it('a different device loads a different player; disconnect signs out', async () => {
    vi.useFakeTimers();
    const { c, storage } = controller();
    await c.setMode('demo');
    for (const [id, name] of [['wristband-red', 'Fox'], ['wristband-blue', 'Owl']] as const) {
      const p = c.pair(id);
      await flush(400);
      await p;
      c.createAndLink('🦉', name);
    }
    const p = c.pair('wristband-red');
    await flush(400);
    await p;
    expect(c.store.get().player?.name).toBe('Fox');
    // After a reload the most recently used device (Fox's) is reconnected first.
    const reload = controller({ load: () => storage.get(), save: storage.save, get: storage.get });
    const init = reload.c.init();
    await flush(800);
    await init;
    expect(reload.c.store.get().player?.name).toBe('Fox');
    c.finishSession();
    expect(c.store.get().player?.sessions).toBe(1);
    c.disconnect();
    expect(c.store.get()).toMatchObject({ status: 'idle', player: null, device: null });
  });
});

describe('Computer Bluetooth (server-side Bleak scan, fake server)', () => {
  function server(nearby: { address: string; name: string | null; rssi: number }[]) {
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
      if (url.endsWith('/api/ble/status')) return json({ available: true });
      if (url.endsWith('/api/ble/scan')) return json({ devices: nearby });
      if (url.endsWith('/api/ble/seen')) {
        const { address } = JSON.parse(String(init?.body));
        return json({ seen: nearby.some((d) => d.address === address) });
      }
      return json({}, 404);
    });
    return fetchFn;
  }

  it('scans without a chooser, links a picked device and recognises it on the next visit', async () => {
    const nearby = [{ address: 'AA:BB:CC:DD:EE:01', name: 'Band', rssi: -50 }];
    const storage = memoryStorage();
    const make = () =>
      new BluetoothController({ web: new WebBluetoothAdapter(undefined), demo: new DemoBluetoothAdapter(), computer: new ComputerBluetoothAdapter('http://api', server(nearby)), ...storage });
    const c = make();
    await c.setMode('computer');
    expect(c.store.get().problem).toBeNull();
    await c.scanNearby();
    expect(c.store.get().scan.devices).toHaveLength(1);
    c.pick('AA:BB:CC:DD:EE:01', 'Band');
    c.createAndLink('🐙', 'Octopus');
    const octopus = c.store.get().player!;
    expect(storage.get().links['bleak:AA:BB:CC:DD:EE:01'].userId).toBe(octopus.userId);

    // Reload: the linked device is still advertising → same UserID, no input at all.
    const later = make();
    expect(later.store.get().mode).toBe('computer');
    await later.init();
    expect(later.store.get()).toMatchObject({ status: 'connected', player: { userId: octopus.userId } });

    // Out of range: not recognised, so nobody is signed in by mistake.
    nearby.length = 0;
    const away = make();
    await away.init();
    expect(away.store.get().player).toBeNull();
  });

  it('reports a missing server in plain words', async () => {
    const c = new BluetoothController({ web: new WebBluetoothAdapter(undefined), demo: new DemoBluetoothAdapter(), computer: new ComputerBluetoothAdapter(undefined), ...memoryStorage() });
    await c.setMode('computer');
    expect(c.store.get().problem).toBe('no-backend');
    const failing = new ComputerBluetoothAdapter('http://api', async () => new Response(JSON.stringify({ detail: 'adapter is off' }), { status: 503 }));
    expect(toBtError(await failing.scan().catch((e) => e))).toMatchObject({ problem: 'adapter-off', message: 'adapter is off' });
  });
});
