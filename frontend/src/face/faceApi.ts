// Face identification / expression endpoints (backend/app/face_routes.py).
// Identification only suggests who is there: students open with their context; teachers and
// admins still sign in with their PIN. Unknown faces get nothing.
import { API_URL } from '../config';
import type { Role } from '../api/staff';

export type IdentifyResult =
  | { status: 'known'; userId: string; name: string; avatar: string; role: Role; requiresPin: boolean; distance: number }
  | { status: 'unknown'; label: 'Unknown User'; distance: number | null }
  | { status: 'no_face' }
  | { status: 'several_faces'; faces: number };

export interface ExpressionResult {
  face: boolean;
  raw?: string;
  state?: 'happy' | 'sad' | 'angry' | 'neutral';
  confidence?: number;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  if (!API_URL) throw new Error('The MoveMinds server is not configured (start the backend).');
  const res = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && typeof data.detail === 'string' && data.detail) || `Request failed (${res.status})`);
  return data as T;
}

export const faceApi = {
  identify: (jpeg: string) => post<IdentifyResult>('/api/face/identify', { jpeg }),
  expression: (jpeg: string) => post<ExpressionResult>('/api/face/expression', { jpeg }),
};

export function identifyMessage(r: IdentifyResult): string {
  switch (r.status) {
    case 'known':
      return r.requiresPin ? `Hello ${r.name}! Please sign in with your PIN.` : `Hello ${r.name}! Your activities are ready.`;
    case 'unknown':
      return 'Unknown User. Ask your teacher to register you.';
    case 'no_face':
      return 'I cannot see a face. Look at the camera, close enough, in good light.';
    case 'several_faces':
      return 'I can see more than one face. One person at a time, please.';
  }
}
