// COMPUTER BLUETOOTH: the MoveMinds server scans with Bleak (backend/app/ble.py), so no browser
// chooser and no physical click are needed. Identification is by presence: a linked device is
// recognised when its address is seen advertising. Nothing is paired here; devices that need OS
// pairing must be paired in the computer's Bluetooth settings beforehand.
import type { BleAdapter, BleConnection } from './types';

export interface ScannedDevice {
  address: string;
  name: string | null;
  rssi: number | null;
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

async function post<T>(fetchFn: Fetch, url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error('MoveMinds server is not reachable'), { name: 'NoBackendError' });
  }
  if (res.ok) return (await res.json()) as T;
  const detail = await res.json().then((b: { detail?: unknown }) => String(b.detail ?? ''), () => '');
  if (res.status === 409) throw Object.assign(new Error(detail || 'A scan is already running'), { name: 'BusyError' });
  throw Object.assign(new Error(detail || `Bluetooth scan failed (${res.status})`), { name: res.status === 503 ? 'AdapterError' : 'NetworkError' });
}

export const deviceLabel = (d: { address: string; name: string | null }) => d.name || `Unnamed device (…${d.address.slice(-5)})`;

class ComputerConnection implements BleConnection {
  readonly key: string;
  readonly demo = false;
  private listeners = new Set<() => void>();
  constructor(
    readonly address: string,
    readonly name: string,
    private adapter: ComputerBluetoothAdapter,
  ) {
    this.key = `bleak:${address.toUpperCase()}`;
  }

  /** "Connect" = check the device is advertising nearby right now. */
  async connect() {
    const r = await post<{ seen: boolean }>(this.adapter.fetchFn, `${this.adapter.baseUrl}/api/ble/seen`, { address: this.address, seconds: 4 });
    if (!r.seen) throw Object.assign(new Error('Device not seen nearby'), { name: 'NetworkError' });
    return { battery: null };
  }

  disconnect() {
    this.listeners.forEach((cb) => cb());
  }

  onDisconnected(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

export class ComputerBluetoothAdapter implements BleAdapter {
  readonly kind = 'computer' as const;
  readonly canRemember = true;
  /** Addresses of devices linked to players (filled by the controller), for reconnect after reload. */
  readonly known = new Map<string, string>();

  constructor(
    readonly baseUrl: string | undefined,
    readonly fetchFn: Fetch = (u, i) => fetch(u, i),
  ) {}

  async problem() {
    if (!this.baseUrl) return 'no-backend' as const;
    try {
      const res = await this.fetchFn(`${this.baseUrl}/api/ble/status`);
      if (!res.ok) return 'no-backend' as const;
      const s = (await res.json()) as { available: boolean };
      return s.available ? null : ('no-bleak' as const);
    } catch {
      return 'no-backend' as const;
    }
  }

  async scan(seconds = 5): Promise<ScannedDevice[]> {
    if (!this.baseUrl) throw Object.assign(new Error('No MoveMinds server configured'), { name: 'NoBackendError' });
    return (await post<{ devices: ScannedDevice[] }>(this.fetchFn, `${this.baseUrl}/api/ble/scan`, { seconds })).devices;
  }

  connection(address: string, name: string) {
    this.known.set(address.toUpperCase(), name);
    return new ComputerConnection(address.toUpperCase(), name, this);
  }

  /** `id` is the device address picked from the scan results. */
  async choose(id?: string) {
    if (!id) throw Object.assign(new Error('Pick a device from the scan first'), { name: 'NotFoundError' });
    return this.connection(id, this.known.get(id.toUpperCase()) ?? id);
  }

  async remembered() {
    return [...this.known].map(([address, name]) => new ComputerConnection(address, name, this));
  }
}
