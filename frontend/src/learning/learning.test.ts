import { describe, expect, it, vi } from 'vitest';
import { BluetoothController } from '../bluetooth/BluetoothController';
import { DemoBluetoothAdapter } from '../bluetooth/demoBluetooth';
import { EMPTY_STORE, type PlayerStore } from '../bluetooth/players';
import { WebBluetoothAdapter } from '../bluetooth/webBluetooth';
import { CATEGORIES, QUESTIONS, type CategoryId } from '../data/content';
import { GUEST, LearningController, type KeyValue, type Learner, type ProgressApi, type StudentContext } from './LearningController';
import { applyRound, newSubjectProgress, pickForLevel } from './rules';

const FOX: Learner = { userId: 'MM-FOX2', name: 'Fox', avatar: '🦊', guest: false };
const OWL: Learner = { userId: 'MM-OWL2', name: 'Owl', avatar: '🦉', guest: false };

function memoryKV(): KeyValue & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    read: (kind, key) => structuredClone(data.get(`${kind}:${key}`) ?? null),
    write: (kind, key, value) => void data.set(`${kind}:${key}`, structuredClone(value)),
  };
}

/** Plays one round answering `correct` of the five questions right. */
function play(c: LearningController, cat: CategoryId, correct: number) {
  const { level, questions } = c.startRound(cat, 5);
  return { level, questions, ...c.finishRound(cat, { level, correct, total: 5, questionIds: questions.map((q) => q.id) }) };
}

describe('question bank', () => {
  it('has 8 questions per level per subject, all answerable', () => {
    for (const { id } of CATEGORIES) {
      for (const level of ['easy', 'medium', 'hard'] as const) expect(QUESTIONS[id].filter((q) => q.level === level)).toHaveLength(8);
      for (const q of QUESTIONS[id]) expect(q.choices).toContain(q.answer);
    }
  });
});

describe('adaptive rules', () => {
  it('a new player starts at Easy and gets five Easy questions', async () => {
    const c = new LearningController(memoryKV(), null);
    await c.setLearner(FOX);
    const { level, questions } = c.startRound('math', 5);
    expect(level).toBe('easy');
    expect(questions).toHaveLength(5);
    expect(questions.every((q) => q.level === 'easy')).toBe(true);
  });

  it('two great rounds in a row move up one level; one is not enough', () => {
    let p = newSubjectProgress();
    let r = applyRound(p, { correct: 5, total: 5, questionIds: [] });
    expect(r).toMatchObject({ change: 'same', progress: { level: 'easy', greatStreak: 1 } });
    expect(r.reason).toMatch(/one more great round to unlock Medium/);
    r = applyRound(r.progress, { correct: 4, total: 5, questionIds: [] });
    expect(r).toMatchObject({ change: 'up', progress: { level: 'medium', greatStreak: 0 } });
    expect(r.reason).toMatch(/Two great rounds in a row/);
    // A steady 3/5 in between resets the streak.
    p = applyRound(applyRound(newSubjectProgress(), { correct: 5, total: 5, questionIds: [] }).progress, { correct: 3, total: 5, questionIds: [] }).progress;
    expect(applyRound(p, { correct: 5, total: 5, questionIds: [] }).change).toBe('same');
  });

  it('two tough rounds in a row move down one level, never below Easy', () => {
    const medium = { ...newSubjectProgress(), level: 'medium' as const };
    const once = applyRound(medium, { correct: 2, total: 5, questionIds: [] });
    expect(once.change).toBe('same');
    const twice = applyRound(once.progress, { correct: 1, total: 5, questionIds: [] });
    expect(twice).toMatchObject({ change: 'down', progress: { level: 'easy' } });
    const floor = applyRound(applyRound(twice.progress, { correct: 0, total: 5, questionIds: [] }).progress, { correct: 0, total: 5, questionIds: [] });
    expect(floor.progress.level).toBe('easy');
    const top = applyRound(applyRound({ ...newSubjectProgress(), level: 'hard' }, { correct: 5, total: 5, questionIds: [] }).progress, { correct: 5, total: 5, questionIds: [] });
    expect(top.progress.level).toBe('hard');
  });

  it('keeps each subject separate', async () => {
    const c = new LearningController(memoryKV(), null);
    await c.setLearner(FOX);
    play(c, 'math', 5);
    play(c, 'math', 5);
    expect(c.store.get().progress.math.level).toBe('medium');
    expect(c.store.get().progress.words.level).toBe('easy');
    expect(c.startRound('words', 5).questions.every((q) => q.level === 'easy')).toBe(true);
    expect(c.startRound('math', 5).questions.every((q) => q.level === 'medium')).toBe(true);
  });

  it('avoids repeating recently answered questions when it can', () => {
    const first = pickForLevel('science', 'easy', [], 5, () => 0.3);
    const recent = first.map((q) => q.id).reverse();
    const second = pickForLevel('science', 'easy', recent, 5, () => 0.3);
    const overlap = second.filter((q) => recent.includes(q.id));
    expect(overlap).toHaveLength(2); // only 3 unseen Easy questions remain out of 8
    expect(overlap.map((q) => q.id)).toEqual([recent[4], recent[3]]); // the oldest ones are reused first
  });
});

describe('players and persistence', () => {
  it('different players have different progress, and Fox keeps theirs after switching back', async () => {
    const kv = memoryKV();
    const c = new LearningController(kv, null);
    await c.setLearner(FOX);
    play(c, 'math', 5);
    play(c, 'math', 5);
    await c.setLearner(OWL);
    expect(c.store.get().progress.math.level).toBe('easy');
    play(c, 'math', 1);
    await c.setLearner(FOX);
    expect(c.store.get().progress.math).toMatchObject({ level: 'medium', rounds: 2 });
  });

  it('progress persists across a refresh (new controller, same storage)', async () => {
    const kv = memoryKV();
    const before = new LearningController(kv, null);
    await before.setLearner(FOX);
    play(before, 'shapes', 5);
    play(before, 'shapes', 4);
    const after = new LearningController(kv, null);
    await after.setLearner(FOX);
    expect(after.store.get().progress.shapes.level).toBe('medium');
    expect(after.store.get().progress.shapes.history.map((h) => h.correct)).toEqual([4, 5]);
  });

  it('guest progress stays in session storage and is never uploaded', async () => {
    const kv = memoryKV();
    const api: ProgressApi = { load: vi.fn(), savePlayer: vi.fn(), saveRound: vi.fn() };
    const c = new LearningController(kv, api);
    await c.setLearner(null);
    expect(c.store.get()).toMatchObject({ learner: GUEST, source: 'guest' });
    play(c, 'words', 5);
    expect([...kv.data.keys()]).toEqual(['session:movemind.learning.GUEST']);
    expect(api.load).not.toHaveBeenCalled();
    expect(api.saveRound).not.toHaveBeenCalled();
  });

  it('uses the server copy when it is newer, uploads rounds, and works offline', async () => {
    const serverMath = { ...newSubjectProgress(), level: 'hard' as const, rounds: 9, updatedAt: '2030-01-01T00:00:00.000Z' };
    const api: ProgressApi = {
      load: vi.fn(async () => ({ progress: { math: serverMath }, comfort: { dwellMs: 3000, largeTargets: true, sounds: true, mirror: true, smoothing: 0.6 } })),
      savePlayer: vi.fn(async () => undefined),
      saveRound: vi.fn(async () => undefined),
    };
    const c = new LearningController(memoryKV(), api);
    await c.setLearner(FOX);
    expect(c.store.get()).toMatchObject({ source: 'server', progress: { math: { level: 'hard' } }, comfort: { dwellMs: 3000 } });
    play(c, 'math', 5);
    expect(api.saveRound).toHaveBeenCalledWith(FOX, expect.objectContaining({ categoryId: 'math', level: 'hard', correct: 5 }));

    const offline = new LearningController(memoryKV(), { ...api, load: vi.fn(async () => Promise.reject(new Error('offline'))) });
    await offline.setLearner(FOX);
    expect(offline.store.get()).toMatchObject({ source: 'local', progress: { math: { level: 'easy' } } });
  });

  it('the Bluetooth device’s UserID selects whose progress is loaded', async () => {
    vi.useFakeTimers();
    try {
      let saved: PlayerStore = EMPTY_STORE;
      const bt = new BluetoothController({ web: new WebBluetoothAdapter(undefined), demo: new DemoBluetoothAdapter(), load: () => saved, save: (s) => (saved = s) });
      const learning = new LearningController(memoryKV(), null);
      const identify = () => {
        const p = bt.store.get().player;
        return learning.setLearner(p && { userId: p.userId, name: p.name, avatar: p.avatar, guest: false });
      };
      await bt.setMode('demo');
      for (const [device, name] of [['wristband-red', 'Fox'], ['wristband-blue', 'Owl']] as const) {
        const pairing = bt.pair(device);
        await vi.advanceTimersByTimeAsync(400);
        await pairing;
        bt.createAndLink('🦊', name);
      }
      // Fox's wristband: Fox's progress.
      let pairing = bt.pair('wristband-red');
      await vi.advanceTimersByTimeAsync(400);
      await pairing;
      await identify();
      expect(learning.store.get().learner.name).toBe('Fox');
      play(learning, 'math', 5);
      play(learning, 'math', 5);
      // Owl's wristband: a different player, starting at Easy.
      pairing = bt.pair('wristband-blue');
      await vi.advanceTimersByTimeAsync(400);
      await pairing;
      await identify();
      expect(learning.store.get()).toMatchObject({ learner: { name: 'Owl' }, progress: { math: { level: 'easy' } } });
      // Fox reconnects: back to Medium.
      pairing = bt.pair('wristband-red');
      await vi.advanceTimersByTimeAsync(400);
      await pairing;
      await identify();
      expect(learning.store.get()).toMatchObject({ learner: { name: 'Fox' }, progress: { math: { level: 'medium' } } });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('individual student context (teacher assignments)', () => {
  const ctxA: StudentContext = {
    userId: 'MM-STDA',
    name: 'Student A',
    role: 'student',
    teacherName: 'Demo Teacher',
    preferences: { theme: 'mint', dwellMs: 1500, largeTargets: false, sounds: true },
    subjects: ['shapes'],
    levels: {},
    questions: [{ id: 't7', subject: 'shapes', level: 'easy', prompt: 'Which shape has 3 sides?', choices: ['Triangle', 'Square'], answer: 'Triangle' }],
    assignedByTeacher: true,
  };
  const ctxB: StudentContext = { ...ctxA, userId: 'MM-STDB', name: 'Student B', preferences: { ...ctxA.preferences, theme: 'sun' }, subjects: ['math'], levels: { math: 'hard' }, questions: [] };
  const A: Learner = { userId: 'MM-STDA', name: 'Student A', avatar: '🦊', guest: false };
  const B: Learner = { userId: 'MM-STDB', name: 'Student B', avatar: '🐼', guest: false };
  const api = (byId: Record<string, StudentContext>): ProgressApi => ({
    load: vi.fn(async () => null),
    savePlayer: vi.fn(async () => undefined),
    saveRound: vi.fn(async () => undefined),
    loadContext: vi.fn(async (id: string) => byId[id] ?? null),
  });

  it('assigned questions come first, then the level pool fills the round', async () => {
    const c = new LearningController(memoryKV(), api({ 'MM-STDA': ctxA }));
    await c.setLearner(A);
    expect(c.store.get().context?.preferences.theme).toBe('mint');
    const r = c.startRound('shapes', 5);
    expect(r.assigned).toBe(1);
    expect(r.questions).toHaveLength(5);
    expect(r.questions[0]).toMatchObject({ id: 't7', prompt: 'Which shape has 3 sides?', choices: ['Triangle', 'Square'] });
    expect(r.questions.slice(1).every((q) => q.level === 'easy' && !q.id.startsWith('t'))).toBe(true);
    // the teacher question is only used in its own subject
    expect(c.startRound('math', 5).assigned).toBe(0);
  });

  it("a teacher's fixed level overrides the adaptive level, per student", async () => {
    const c = new LearningController(memoryKV(), api({ 'MM-STDA': ctxA, 'MM-STDB': ctxB }));
    await c.setLearner(B);
    expect(c.levelFor('math')).toEqual({ level: 'hard', byTeacher: true });
    const r = c.startRound('math', 5);
    expect(r.level).toBe('hard');
    expect(r.questions.every((q) => q.level === 'hard')).toBe(true);
    await c.setLearner(A);
    expect(c.levelFor('math')).toEqual({ level: 'easy', byTeacher: false });
    expect(c.store.get().context?.subjects).toEqual(['shapes']);
  });

  it('keeps the last context offline and has none for guests', async () => {
    const kv = memoryKV();
    const online = new LearningController(kv, api({ 'MM-STDA': ctxA }));
    await online.setLearner(A);
    const offline = new LearningController(kv, { ...api({}), loadContext: vi.fn(async () => Promise.reject(new Error('offline'))) });
    await offline.setLearner(A);
    expect(offline.store.get().context?.questions[0].id).toBe('t7');
    await offline.setLearner(null);
    expect(offline.store.get().context).toBeNull();
  });

  it('refreshContext picks up a teacher change', async () => {
    const byId = { 'MM-STDA': ctxA };
    const c = new LearningController(memoryKV(), api(byId));
    await c.setLearner(A);
    byId['MM-STDA'] = { ...ctxA, questions: [{ ...ctxA.questions[0], prompt: 'Which shape has 4 equal sides?' }] };
    await c.refreshContext();
    expect(c.startRound('shapes', 5).questions[0].prompt).toBe('Which shape has 4 equal sides?');
  });

  it('never recreates a class-list student the server no longer knows', async () => {
    const a = api({});
    const c = new LearningController(memoryKV(), a);
    expect(await c.setLearner(A, { registeredOnly: true })).toBe('unknown');
    expect(a.savePlayer).not.toHaveBeenCalled();
    // a Bluetooth player is still registered on first use, as before
    expect(await c.setLearner(B)).toBe('ok');
    expect(a.savePlayer).toHaveBeenCalledTimes(1);
  });
});
