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

export interface ProgressApi {
  load(userId: string): Promise<{ progress: Partial<LearnerProgress>; comfort: SavedComfort | null } | null>;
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
  /** Where the progress came from: SQLite backend, this browser, or guest (this tab only). */
  source: 'server' | 'local' | 'guest';
}

export const GUEST: Learner = { userId: GUEST_ID, name: 'Guest', avatar: '🙂', guest: true };
const key = (userId: string) => `movemind.learning.${userId}`;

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
    this.store = createStore<LearningSnapshot>({ learner: GUEST, ...this.readLocal(GUEST), source: 'guest' });
  }

  private readLocal(l: Learner): LearnerRecord {
    return parseRecord(this.kv.read(l.guest ? 'session' : 'local', key(l.userId)));
  }

  private writeLocal(l: Learner, record: LearnerRecord) {
    this.kv.write(l.guest ? 'session' : 'local', key(l.userId), record);
  }

  /** Switches the learning context to the identified player (null → guest) and loads their history. */
  async setLearner(learner: Learner | null) {
    const l = learner ?? GUEST;
    const token = ++this.loadToken;
    const local = this.readLocal(l);
    this.store.set({ learner: l, ...local, source: l.guest ? 'guest' : 'local' });
    if (l.guest || !this.api) return;
    try {
      const remote = await this.api.load(l.userId);
      if (token !== this.loadToken) return;
      if (!remote) {
        await this.api.savePlayer(l, local); // first time on this server: upload what this browser has
        return;
      }
      const record = { progress: mergeProgress(local.progress, remote.progress), comfort: remote.comfort ?? local.comfort };
      this.writeLocal(l, record);
      this.store.set({ ...record, source: 'server' });
    } catch {
      /* backend offline: keep the local copy */
    }
  }

  /** The five questions for a new round, chosen by the player's level in that subject. */
  startRound(categoryId: CategoryId, count: number, random?: () => number): { level: Level; questions: Question[] } {
    const p = this.store.get().progress[categoryId];
    return { level: p.level, questions: pickForLevel(categoryId, p.level, p.recent, count, random) };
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
