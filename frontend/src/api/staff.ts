// REST client for the teacher and admin interfaces (backend/app/context.py).
// The PIN sign-in token is kept for this browser tab only (sessionStorage).
import { API_URL } from '../config';
import type { CategoryId, Level } from '../data/content';
import type { Theme } from '../learning/LearningController';

export type Role = 'student' | 'teacher' | 'admin';

export interface UserRow {
  userId: string;
  name: string;
  avatar: string;
  role: Role;
  teacherId: string | null;
  teacherName: string | null;
  theme: Theme;
  consent: boolean;
  hasPin: boolean;
}

export interface Preferences {
  theme: Theme;
  dwellMs: number;
  largeTargets: boolean;
  sounds: boolean;
}

export interface StudentRow extends UserRow {
  preferences: Preferences;
  progress: Partial<Record<CategoryId, { level: Level; rounds: number; reason: string }>>;
  recentRounds: { category: CategoryId; level: Level; correct: number; total: number; at: string }[];
}

export interface ContentInput {
  subject: CategoryId;
  level: Level;
  prompt: string;
  visual?: string | null;
  choices: string[];
  answer: string;
}

export interface ContentRow extends ContentInput {
  id: number;
  createdBy: string;
  createdByName: string | null;
  updatedAt: string | null;
}

export interface AssignmentRow {
  id: number;
  teacherId: string;
  studentId: string;
  studentName: string;
  subject: CategoryId;
  level: Level | null;
  contentId: number | null;
  contentPrompt: string | null;
  active: boolean;
}

export interface Settings {
  allowGuest: boolean;
  schoolName: string;
}

const TOKEN_KEY = 'movemind.staffToken';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function getToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

function setToken(token: string | null) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

/** Turns FastAPI errors (string or validation list) into one readable sentence. */
function errorText(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((d: { msg?: string }) => (d.msg ?? '').replace(/^Value error, /, ''))
      .filter(Boolean)
      .join('. ');
  }
  return `Request failed (${status})`;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!API_URL) throw new ApiError(0, 'The MoveMinds server is not configured (start the backend).');
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(getToken() && { Authorization: `Bearer ${getToken()}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the MoveMinds server. Is the backend running on port 8000?');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) setToken(null);
    throw new ApiError(res.status, errorText(data, res.status));
  }
  return data as T;
}

export const staffApi = {
  staffList: () => call<UserRow[]>('GET', '/api/staff'),
  async login(userId: string, pin: string) {
    const r = await call<{ token: string; user: UserRow }>('POST', '/api/auth/login', { userId, pin });
    setToken(r.token);
    return r.user;
  },
  me: () => call<{ userId: string; name: string; role: Role }>('GET', '/api/auth/me'),
  async logout() {
    await call('POST', '/api/auth/logout').catch(() => undefined);
    setToken(null);
  },

  students: () => call<StudentRow[]>('GET', '/api/teacher/students'),
  setPreferences: (userId: string, p: Preferences) => call<Preferences>('PUT', `/api/teacher/students/${userId}/preferences`, p),

  content: () => call<ContentRow[]>('GET', '/api/content'),
  createContent: (c: ContentInput) => call<ContentRow>('POST', '/api/content', c),
  updateContent: (id: number, c: ContentInput) => call<ContentRow>('PUT', `/api/content/${id}`, c),
  deleteContent: (id: number) => call<void>('DELETE', `/api/content/${id}`),

  assignments: () => call<AssignmentRow[]>('GET', '/api/assignments'),
  createAssignment: (a: { studentId: string; subject?: CategoryId; level?: Level | null; contentId?: number }) =>
    call<AssignmentRow>('POST', '/api/assignments', a),
  updateAssignment: (id: number, a: { subject?: CategoryId; level?: Level; clearLevel?: boolean; contentId?: number; active?: boolean }) =>
    call<AssignmentRow>('PUT', `/api/assignments/${id}`, a),
  deleteAssignment: (id: number) => call<void>('DELETE', `/api/assignments/${id}`),

  users: () => call<UserRow[]>('GET', '/api/users'),
  createUser: (u: { name: string; avatar: string; role: Role; teacherId?: string | null; pin?: string; consent: boolean }) =>
    call<UserRow>('POST', '/api/users', u),
  updateUser: (id: string, u: Partial<{ name: string; avatar: string; role: Role; teacherId: string | null; pin: string; consent: boolean }>) =>
    call<UserRow>('PUT', `/api/users/${id}`, u),
  deleteUser: (id: string) => call<void>('DELETE', `/api/users/${id}`),

  // Face registration (teacher/admin, with consent). Images stay on this school's server.
  registerFace: (userId: string, jpeg: string, consent: boolean) =>
    call<{ saved: boolean; images: number; role: Role }>('POST', '/api/face/register', { userId, jpeg, consent }),
  forgetFace: (userId: string) => call<void>('DELETE', `/api/face/${userId}`),
  registeredFaces: () => call<Record<string, number>>('GET', '/api/face/registered'),

  settings: () => call<Settings>('GET', '/api/settings'),
  saveSettings: (s: Settings) => call<Settings>('PUT', '/api/settings', s),
};
