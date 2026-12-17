import type { TrackingFrame } from '../gesture/LandmarkFeed';
import type { HandPose } from '../gesture/handPose';

/** Must match backend/app/realtime_schemas.py PROTOCOL_VERSION. */
export const PROTOCOL_VERSION = 1;
export const MAX_FRAMES_PER_MESSAGE = 30;

/** One analysed frame as sent over the wire: numbers only, no images. */
export interface CompactFrame {
  t: number;
  /** 21 × [x, y, z] in raw camera space. */
  hand?: [number, number, number][];
  pose?: HandPose;
  /** 33 × [x, y, z, visibility]. */
  body?: [number, number, number, number][];
  /** False when the body result is repeated from an earlier frame (body inference is throttled). */
  bodyFresh?: boolean;
}

export type EventData = Record<string, string | number | boolean | null>;

export type ClientMessage =
  | { type: 'hello'; sessionId: string; protocol: number; context: Record<string, string> }
  | { type: 'frames'; sessionId: string; seq: number; frames: CompactFrame[] }
  | { type: 'event'; sessionId: string; name: string; t: number; data: EventData }
  | { type: 'ping'; t: number };

/**
 * A recognised gesture. Names: wave_left, wave_right, draw_circle (DollarPy trajectories) and
 * raise_hand (posture rule). `score` is the classifier's own similarity (DollarPy: 0..1,
 * 1 = identical to a template); it is not a probability. Rules send null.
 */
export interface GestureEventMessage {
  type: 'gesture';
  sessionId: string;
  name: string;
  score: number | null;
  classifier: string;
  t: number;
  details: Record<string, string | number>;
}

/** Developer diagnostics: one segmented movement and what the DollarPy classifier decided. */
export interface MovementMessage {
  type: 'movement';
  sessionId: string;
  classifier: string;
  result: 'recognized' | 'rejected' | 'suppressed' | 'ignored';
  reason: string | null;
  side: 'left' | 'right';
  gesture: string | null;
  label: string | null;
  score: number | null;
  distance: number | null;
  runnerUp: string | null;
  margin: number | null;
  reversals: number | null;
  durationMs: number;
  points: number;
  end: 'rest' | 'lost' | 'split';
  t: number;
}

export type ServerMessage =
  | {
      type: 'welcome';
      sessionId: string;
      protocol: number;
      heartbeatMs: number;
      idleTimeoutMs: number;
      maxFramesPerMessage: number;
      classifiers: { name: string; implemented: boolean }[];
    }
  | { type: 'ack'; sessionId: string; seq?: number; received?: number; totalFrames?: number; duplicate?: boolean; event?: string }
  | { type: 'pong'; t: number; serverTime: number }
  | { type: 'error'; code: string; message: string; details?: string[] }
  | GestureEventMessage
  | MovementMessage;

const SERVER_TYPES = new Set(['welcome', 'ack', 'pong', 'error', 'gesture', 'movement']);

/** Parses a server message; anything unexpected returns null instead of throwing. */
export function parseServerMessage(raw: unknown): ServerMessage | null {
  if (typeof raw !== 'string') return null;
  try {
    const msg = JSON.parse(raw) as { type?: unknown };
    return msg && typeof msg === 'object' && typeof msg.type === 'string' && SERVER_TYPES.has(msg.type) ? (msg as ServerMessage) : null;
  } catch {
    return null;
  }
}

// 4 decimals ≈ 0.1 px on a 640 px frame: far below tracking noise, and roughly halves the payload.
const r = (v: number) => Math.round(v * 1e4) / 1e4;

/** TrackingFrame (LandmarkFeed) → compact wire frame. */
export function compactFrame(frame: TrackingFrame): CompactFrame {
  const out: CompactFrame = { t: Math.round(frame.t) };
  if (frame.hand) {
    out.hand = frame.hand.landmarks.map((l) => [r(l.x), r(l.y), r(l.z)]);
    if (frame.hand.pose) out.pose = frame.hand.pose;
  }
  if (frame.body) {
    out.body = frame.body.landmarks.map((l) => [r(l.x), r(l.y), r(l.z), r(Math.min(1, Math.max(0, l.visibility)))]);
    out.bodyFresh = frame.body.fresh;
  }
  return out;
}

/** Random session id accepted by the backend (8–64 chars of [A-Za-z0-9_-]). */
export function newSessionId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}
