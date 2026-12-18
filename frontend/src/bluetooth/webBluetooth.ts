// Web Bluetooth (BLE GATT) adapter for Chromium browsers. Security model, unchanged by this code:
// - requestDevice() opens the browser's own chooser and only works during a user activation
//   (a physical click, tap or key press). A dwell selection is a synthetic event, so it cannot.
// - The page only ever sees the device the grown-up picks, never a list of nearby devices.
// - device.id is an opaque per-origin identifier, not the hardware address.
import type { BleAdapter, BleConnection, BtError, BtProblem } from './types';

// Minimal typings for the parts of the Web Bluetooth API used here (not in lib.dom yet).
interface GattCharacteristic {
  readValue(): Promise<DataView>;
}
interface GattService {
  getCharacteristic(name: string): Promise<GattCharacteristic>;
}
interface GattServer {
  connected: boolean;
  connect(): Promise<GattServer>;
  disconnect(): void;
  getPrimaryService(name: string): Promise<GattService>;
}
export interface WebBluetoothDevice extends EventTarget {
  id: string;
  name?: string;
  gatt?: GattServer;
}
export interface WebBluetooth {
  getAvailability?(): Promise<boolean>;
  requestDevice(options: { acceptAllDevices: boolean; optionalServices: string[] }): Promise<WebBluetoothDevice>;
  getDevices?(): Promise<WebBluetoothDevice[]>;
}

/** Standard services read when present. Any BLE device can be chosen; these are optional extras. */
const OPTIONAL_SERVICES = ['battery_service', 'device_information'];

export function webBluetooth(): WebBluetooth | undefined {
  return (navigator as Navigator & { bluetooth?: WebBluetooth }).bluetooth;
}

/** Maps DOMExceptions from requestDevice()/connect() to something a grown-up can act on. */
export function toBtError(err: unknown): BtError {
  const name = err instanceof Error || (err && typeof err === 'object' && 'name' in err) ? String((err as { name: string }).name) : '';
  const msg = err instanceof Error ? err.message : String(err);
  const table: Record<string, BtProblem> = {
    // Chrome uses NotFoundError both for "User cancelled the chooser" and "adapter not available".
    NotFoundError: /adapter/i.test(msg) ? 'adapter-off' : 'cancelled',
    SecurityError: /gesture|activation/i.test(msg) ? 'needs-click' : 'policy',
    NotAllowedError: 'denied',
    NetworkError: 'connect-failed',
    NotSupportedError: 'no-api',
    InvalidStateError: 'connect-failed',
    NoBackendError: 'no-backend',
    AdapterError: 'adapter-off',
    BusyError: 'busy',
  };
  const problem = table[name] ?? 'unknown';
  return { problem, message: msg || name || 'Bluetooth error' };
}

export const PROBLEM_TEXT: Record<BtProblem, string> = {
  'no-api': 'This browser has no Web Bluetooth. Use Chrome or Edge on Windows, macOS, ChromeOS or Android.',
  insecure: 'Bluetooth only works on a secure page (https or localhost).',
  'adapter-off': 'No Bluetooth adapter found, or Bluetooth is switched off on this computer.',
  policy: 'Bluetooth is blocked by a browser or school policy for this site.',
  'needs-click': 'Chrome only opens its Bluetooth chooser after a real click, tap or key press, not a hand-hold. To stay hands-free, choose Computer Bluetooth below.',
  cancelled: 'No device was chosen.',
  denied: 'Bluetooth permission was refused. Allow it in the site settings (lock icon) and try again.',
  'connect-failed': 'Could not connect. Make sure the device is switched on and close by.',
  'no-backend': 'Computer Bluetooth needs the MoveMinds server running on this computer (backend on port 8000).',
  'no-bleak': 'The MoveMinds server is missing the Bleak library: run pip install bleak in the backend folder.',
  busy: 'A Bluetooth scan is already running. Wait a few seconds and try again.',
  unknown: 'Something went wrong with Bluetooth.',
};

class WebConnection implements BleConnection {
  readonly key: string;
  readonly name: string;
  readonly demo = false;
  constructor(private device: WebBluetoothDevice) {
    this.key = `ble:${device.id}`;
    this.name = device.name || 'Unnamed Bluetooth device';
  }

  async connect() {
    const gatt = this.device.gatt;
    if (!gatt) throw Object.assign(new Error('Device has no GATT server'), { name: 'NetworkError' });
    const server = gatt.connected ? gatt : await gatt.connect();
    let battery: number | null = null;
    try {
      const value = await (await (await server.getPrimaryService('battery_service')).getCharacteristic('battery_level')).readValue();
      battery = value.getUint8(0);
    } catch {
      /* most devices do not expose a battery service: fine */
    }
    return { battery };
  }

  disconnect() {
    if (this.device.gatt?.connected) this.device.gatt.disconnect();
  }

  onDisconnected(cb: () => void) {
    this.device.addEventListener('gattserverdisconnected', cb);
    return () => this.device.removeEventListener('gattserverdisconnected', cb);
  }
}

export class WebBluetoothAdapter implements BleAdapter {
  readonly kind = 'web' as const;
  constructor(private bt: WebBluetooth | undefined = webBluetooth()) {}

  get canRemember() {
    return typeof this.bt?.getDevices === 'function';
  }

  async problem(): Promise<BtProblem | null> {
    if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure';
    if (!this.bt) return 'no-api';
    try {
      if (this.bt.getAvailability && !(await this.bt.getAvailability())) return 'adapter-off';
    } catch {
      return 'policy';
    }
    return null;
  }

  async choose(): Promise<BleConnection> {
    if (!this.bt) throw Object.assign(new Error('Web Bluetooth not available'), { name: 'NotSupportedError' });
    // Checked first so we can explain the rule instead of surfacing a raw SecurityError.
    const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
    if (activation && !activation.isActive) throw Object.assign(new Error('Must be handling a user gesture'), { name: 'SecurityError' });
    const device = await this.bt.requestDevice({ acceptAllDevices: true, optionalServices: OPTIONAL_SERVICES });
    return new WebConnection(device);
  }

  /**
   * Previously permitted devices. Chrome only implements getDevices() with the "new permissions
   * backend" (chrome://flags/#enable-web-bluetooth-new-permissions-backend); without it this is
   * empty and the grown-up re-picks the device after a reload, which is then recognised by id.
   */
  async remembered(): Promise<BleConnection[]> {
    if (!this.bt?.getDevices) return [];
    try {
      return (await this.bt.getDevices()).map((d) => new WebConnection(d));
    } catch {
      return [];
    }
  }
}
