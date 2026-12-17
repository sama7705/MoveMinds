/** Why Bluetooth cannot be used right now (shown to the grown-up in plain words). */
export type BtProblem =
  | 'no-api' // browser has no Web Bluetooth (Firefox, Safari, most iOS browsers)
  | 'insecure' // page is not https / localhost
  | 'adapter-off' // computer has no Bluetooth adapter, or it is switched off
  | 'policy' // blocked by browser/enterprise policy or permissions policy
  | 'needs-click' // the chooser was requested without a real click/tap (dwell cannot open it)
  | 'cancelled' // grown-up closed the browser chooser without picking a device
  | 'denied' // permission refused
  | 'connect-failed' // device picked but the GATT connection failed / it is out of range
  | 'no-backend' // computer Bluetooth: MoveMind server not configured / not reachable
  | 'no-bleak' // computer Bluetooth: server runs without the Bleak library
  | 'busy' // computer Bluetooth: a scan is already running
  | 'unknown';

export interface BtError {
  problem: BtProblem;
  message: string;
}

/** A Bluetooth device the app may talk to, real or demo. */
export interface BleConnection {
  /** Stable key used to associate the device with a player: `ble:<device.id>`, `bleak:<address>` or `demo:<id>`. */
  key: string;
  name: string;
  demo: boolean;
  /** Opens the GATT connection. Returns the battery level when the device exposes one. */
  connect(): Promise<{ battery: number | null }>;
  disconnect(): void;
  /** Fires when the link drops (out of range, switched off, disconnect()). Returns unsubscribe. */
  onDisconnected(cb: () => void): () => void;
}

export interface BleAdapter {
  readonly kind: 'web' | 'demo' | 'computer';
  /** null = usable; otherwise why not. */
  problem(): Promise<BtProblem | null>;
  /** Shows the device chooser. Real browsers require a user activation (a physical click/tap/key). */
  choose(demoId?: string): Promise<BleConnection>;
  /** Devices this site already has permission for (reconnect without the chooser), when supported. */
  remembered(): Promise<BleConnection[]>;
  /** Whether remembered() can return anything in this browser. */
  readonly canRemember: boolean;
}

export interface PlayerProfile {
  /** MoveMind UserID, e.g. MM-7KQ2. */
  userId: string;
  name: string;
  avatar: string;
  createdAt: string;
  lastSeen: string | null;
  sessions: number;
}

export interface DeviceLink {
  userId: string;
  deviceName: string;
  demo: boolean;
  linkedAt: string;
}
