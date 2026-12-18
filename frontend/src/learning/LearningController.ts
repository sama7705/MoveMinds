// Learning context for the identified player: profile, per-subject progress and comfort settings.
// Storage: the FastAPI backend (SQLite) when it is reachable, with a localStorage copy per UserID
// so the app keeps working offline. The guest profile (no Bluetooth device) lives in
// sessionStorage only and is never sent to the server.
import { createStore, type Store } from '../gesture/store';
import type { CategoryId, Level, Question } from '../data/content';
import type { ComfortSettings } from '../settings/ComfortContext';
import { applyRound, newLearnerProgress, newSubjectProgress, pickForLevel, type LearnerProgress, type LevelChange, type SubjectProgress } from './rules';

export const GUEST_ID = 'GUEST';

export interface Learner {
  userId: string;
  name: string;
  avatar: string;
  guest: boolean;
}

export type SavedComfort = Omit<ComfortSettings, 'devMode'>;

export interface LearnerRecord {
  progress: LearnerProgress;
  comfort: SavedComfort | null;
}

export type Theme = 'default' | 'mint' | 'sun' | 'sky' | 'rose';

/**
 * Individual context of the identified user, stored in SQLite by the backend (app/context.py) and
 * set by their teacher: what the student interface shows (subjects, level, assigned questions,
 * theme, comfort preferences). Loaded every time the learner changes.
 */
export interface StudentContext {
  userId: string;
  name: string;
  role: 'student' | 'teacher' | 'admin';
  teacherName: string | null;
  preferences: { theme: Theme; dwellMs: number; largeTargets: boolean; sounds: boolean };
  /** Subjects this student may open (all four unless the teacher assigned specific ones). */
  subjects: CategoryId[];
  /** Level fixed by the teacher per subject (overrides the adaptive level while set). */
  levels: Partial<Record<CategoryId, Level>>;
  /** Teacher-written questions assigned to this student; played first in their subject. */
  questions: (Question & { subject: CategoryId })[];
  assignedByTeacher: boolean;
}

export interface ProgressApi {
  load(userId: string): Promise<{ progress: Partial<LearnerProgress>; comfort: SavedComfort | null } | null>;
  /** Optional: individual context (null = unknown user on this server). */
  loadContext?(userId: string): Promise<StudentContext | null>;
  savePlayer(learner: Learner, record: LearnerRecord): Promise<void>;
  saveRound(learner: Learner, round: RoundUpload): Promise<void>;
}

export interface RoundUpload {
  categoryId: CategoryId;
  level: Level;
  correct: number;
  total: number;
  questionIds: string[];
  progress: SubjectProgress;
}

export interface KeyValue {
  read(kind: 'local' | 'session', key: string): unknown;
  write(kind: 'local' | 'session', key: string, value: unknown): void;
}

export interface LearningSnapshot {
  learner: Learner;
  progress: LearnerProgress;
  comfort: SavedComfort | null;
  /** Individual context from the server (null: guest, offline with no cached copy, or unknown on the server). */
  context: StudentContext | null;
  /** Where the progress came from: SQLite backend, this browser, or guest (this tab only). */
  source: 'server' | 'local' | 'guest';
}

export const GUEST: Learner = { userId: GUEST_ID, name: 'Guest', avatar: '🙂', guest: true };
const key = (userId: string) => `movemind.learning.${userId}`;
const contextKey = (userId: string) => `movemind.context.${userId}`;

function parseRecord(raw: unknown): LearnerRecord {
  const base = newLearnerProgress();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<LearnerRecord>;
  const progress = { ...base };
  for (const cat of Object.keys(base) as CategoryId[]) {
    const p = r.progress?.[cat];
    if (p && typeof p === 'object' && ['easy', 'medium', 'hard'].includes(p.level)) progress[cat] = { ...newSubjectProgress(), ...p };
  }
  return { progress, comfort: r.comfort && typeof r.comfort === 'object' ? r.comfort : null };
}

/** Newest wins, per subject (so offline rounds are not lost when the server copy is older). */
export function mergeProgress(a: LearnerProgress, b: Partial<LearnerProgress>): LearnerProgress {
  const out = { ...a };
  for (const [cat, p] of Object.entries(b) as [CategoryId, SubjectProgress][]) {
    if (p && (!out[cat] || p.updatedAt > out[cat].updatedAt)) out[cat] = { ...newSubjectProgress(), ...p };
  }
  return out;
}

export class LearningController {
  readonly store: Store<LearningSnapshot>;
  private loadToken = 0;

  constructor(
    private kv: KeyValue,
    private api: ProgressApi | null,
  ) {
    this.store = createStore<LearningSnapshot>({ learner: GUEST, ...this.readLocal(GUEST), context: null, source: 'guest' });
  }

  private readLocal(l: Learner): LearnerRecord {
    return parseRecord(this.kv.read(l.guest ? 'session' : 'local', key(l.userId)));
  }

  private writeLocal(l: Learner, record: LearnerRecord) {
    this.kv.write(l.guest ? 'session' : 'local', key(l.userId), record);
  }

  /** Switches the learning context to the identified player (null → guest) and loads their history. */
  /**
   * Switches to a learner. `registeredOnly` is for students picked from the school's class list:
   * if the server no longer knows them (deleted, or a different database) nothing is uploaded and
   * 'unknown' is returned, so the caller can clear the selection instead of recreating the student.
   */
  async setLearner(learner: Learner | null, opts: { registeredOnly?: boolean } = {}): Promise<'ok' | 'unknown'> {
    const l = learner ?? GUEST;
    const token = ++this.loadToken;
    const local = this.readLocal(l);
    const cachedContext = l.guest ? null : ((this.kv.read('local', contextKey(l.userId)) as StudentContext | null) ?? null);
    this.store.set({ learner: l, ...local, context: cachedContext, source: l.guest ? 'guest' : 'local' });
    if (l.guest || !this.api) return 'ok';
    const context = await this.refreshContext(token);
    if (token !== this.loadToken) return 'ok';
    if (opts.registeredOnly && context === null) return 'unknown';
    try {
      const remote = await this.api.load(l.userId);
      if (token !== this.loadToken) return 'ok';
      if (!remote) {
        await this.api.savePlayer(l, local); // first time on this server: upload what this browser has
        return 'ok';
      }
      const record = { progress: mergeProgress(local.progress, remote.progress), comfort: remote.comfort ?? local.comfort };
      this.writeLocal(l, record);
      this.store.set({ ...record, source: 'server' });
    } catch {
      /* backend offline: keep the local copy */
    }
    return 'ok';
  }

  /** Reloads the learner's context from the server (teacher changes appear without a restart). */
  async refreshContext(token = this.loadToken): Promise<StudentContext | null | undefined> {
    const l = this.store.get().learner;
    if (l.guest || !this.api?.loadContext) return undefined;
    try {
      const context = await this.api.loadContext(l.userId);
      if (token !== this.loadToken) return undefined;
      this.kv.write('local', contextKey(l.userId), context);
      this.store.set({ context });
      return context; // null = the server does not know this user
    } catch {
      return undefined; // backend offline: keep the cached context
    }
  }

  /** Level used for a subject: the teacher's fixed level if set, otherwise the adaptive level. */
  levelFor(categoryId: CategoryId): { level: Level; byTeacher: boolean } {
    const s = this.store.get();
    const fixed = s.context?.levels[categoryId];
    return fixed ? { level: fixed, byTeacher: true } : { level: s.progress[categoryId].level, byTeacher: false };
  }

  /**
   * The questions for a new round. Questions the teacher assigned to this student in this subject
   * come first; the rest are chosen by the player's level (or the teacher's fixed level).
   */
  startRound(categoryId: CategoryId, count: number, random?: () => number): { level: Level; questions: Question[]; assigned: number } {
    const s = this.store.get();
    const p = s.progress[categoryId];
    const { level } = this.levelFor(categoryId);
    const assigned: Question[] = (s.context?.questions ?? [])
      .filter((q) => q.subject === categoryId)
      .slice(0, count)
      .map(({ subject: _subject, ...q }) => q);
    const rest = pickForLevel(categoryId, level, p.recent, count - assigned.length, random);
    return { level, questions: [...assigned, ...rest], assigned: assigned.length };
  }

  finishRound(categoryId: CategoryId, round: { level: Level; correct: number; total: number; questionIds: string[] }): { change: LevelChange; reason: string; nextLevel: Level } {
    const s = this.store.get();
    const { progress, change, reason } = applyRound(s.progress[categoryId], round);
    const record: LearnerRecord = { progress: { ...s.progress, [categoryId]: progress }, comfort: s.comfort };
    this.writeLocal(s.learner, record);
    this.store.set({ progress: record.progress });
    if (!s.learner.guest && this.api) {
      void this.api.saveRound(s.learner, { categoryId, ...round, progress }).catch(() => undefined);
    }
    return { change, reason, nextLevel: progress.level };
  }

  /** Remembers the identified player's comfort settings (restored when their device connects). */
  saveComfort(comfort: SavedComfort) {
    const s = this.store.get();
    if (s.learner.guest || JSON.stringify(comfort) === JSON.stringify(s.comfort)) return;
    const record = { progress: s.progress, comfort };
    this.writeLocal(s.learner, record);
    this.store.set({ comfort });
    if (this.api) void this.api.savePlayer(s.learner, record).catch(() => undefined);
  }
}
