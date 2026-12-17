// DEMO MODE: pretend BLE devices for testing the flow without hardware. Nothing here touches the
// radio; the UI labels everything from this adapter "Demo". Devices can be "switched off" and back
// on to exercise disconnection and reconnection.
import type { BleAdapter, BleConnection } from './types';

export const DEMO_DEVICES = [
  { id: 'wristband-red', name: 'Demo Wristband (red)' },
  { id: 'wristband-blue', name: 'Demo Wristband (blue)' },
  { id: 'badge-green', name: 'Demo Badge (green)' },
];

class DemoConnection implements BleConnection {
  readonly key: string;
  readonly demo = true;
  private listeners = new Set<() => void>();
  connected = false;
  constructor(
    readonly id: string,
    readonly name: string,
    private adapter: DemoBluetoothAdapter,
  ) {
    this.key = `demo:${id}`;
  }

  async connect() {
    await new Promise((r) => setTimeout(r, 300));
    if (!this.adapter.inRange(this.id)) throw Object.assign(new Error('Demo device is switched off'), { name: 'NetworkError' });
    this.connected = true;
    return { battery: 80 };
  }

  disconnect() {
    if (!this.connected) return;
    this.connected = false;
    this.listeners.forEach((cb) => cb());
  }

  onDisconnected(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

export class DemoBluetoothAdapter implements BleAdapter {
  readonly kind = 'demo' as const;
  readonly canRemember = true;
  private connections = new Map(DEMO_DEVICES.map((d) => [d.id, new DemoConnection(d.id, d.name, this)]));
  private off = new Set<string>();
  /** Demo devices the "browser" has granted permission for (persisted by the caller). */
  permitted = new Set<string>();

  async problem() {
    return null;
  }

  inRange(id: string) {
    return !this.off.has(id);
  }

  async choose(demoId = DEMO_DEVICES[0].id) {
    const c = this.connections.get(demoId);
    if (!c) throw Object.assign(new Error('Unknown demo device'), { name: 'NotFoundError' });
    this.permitted.add(demoId);
    return c;
  }

  async remembered() {
    return [...this.permitted].map((id) => this.connections.get(id)!).filter(Boolean);
  }

  /** Simulates the device being switched off / walking out of range (drops the link). */
  switchOff(id: string) {
    this.off.add(id);
    this.connections.get(id)?.disconnect();
  }

  switchOn(id: string) {
    this.off.delete(id);
  }
}
