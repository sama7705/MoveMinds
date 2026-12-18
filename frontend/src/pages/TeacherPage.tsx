// Teacher interface: the teacher's students with progress and preferences, the teacher's own
// questions (create / edit / delete) and assignments of content to individual students.
// What is saved here becomes each student's stored context (backend/app/context.py).
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { staffApi, type AssignmentRow, type ContentInput, type ContentRow, type Preferences, type StudentRow } from '../api/staff';
import { CATEGORIES, getCategory, type CategoryId, type Level } from '../data/content';
import { FaceRegistration, useRegisteredFaces } from '../face/FaceRegistration';
import { selectClassStudent } from '../learning/classSelection';
import type { Theme } from '../learning/LearningController';
import { LEVEL_LABEL, LEVELS } from '../learning/rules';
import { cn } from '../lib/cn';
import { btnDanger, btnLight, btnPrimary, errorMessage, input, Notice, StaffShell, type StaffUser } from '../staff/StaffShell';

const THEMES: { id: Theme; label: string; swatch: string }[] = [
  { id: 'default', label: 'Purple (default)', swatch: '#7c5bff' },
  { id: 'mint', label: 'Mint', swatch: '#13805c' },
  { id: 'sun', label: 'Sun', swatch: '#a35a00' },
  { id: 'sky', label: 'Sky', swatch: '#1769a6' },
  { id: 'rose', label: 'Rose', swatch: '#b8355f' },
];

const subjectName = (id: CategoryId) => getCategory(id)?.title ?? id;
type Tab = 'students' | 'questions' | 'assignments';

export function TeacherPage() {
  return <StaffShell need="teacher">{(user) => <TeacherHome user={user} />}</StaffShell>;
}

function TeacherHome({ user }: { user: StaffUser }) {
  const [tab, setTab] = useState<Tab>('students');
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [content, setContent] = useState<ContentRow[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [s, c, a] = await Promise.all([staffApi.students(), staffApi.content(), staffApi.assignments()]);
      setStudents(s);
      setContent(c);
      setAssignments(a);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const tabBtn = (id: Tab, label: string) => (
    <button
      key={id}
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={cn('rounded-full px-5 py-2 text-[1.05rem] font-semibold', tab === id ? 'bg-brand text-white' : 'bg-white text-ink')}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto flex max-w-[78rem] flex-col gap-6">
      <div>
        <h1 className="text-[2.2rem] font-bold text-ink">Hello, {user.name}</h1>
        <p className="text-[1.05rem] text-muted">
          {user.role === 'admin' ? 'As admin you see every student.' : 'Your class.'} Give each student their own activities, follow their progress and set their preferences.
        </p>
      </div>
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabBtn('students', `Students (${students.length})`)}
        {tabBtn('questions', `My questions (${content.filter((c) => c.createdBy === user.userId).length})`)}
        {tabBtn('assignments', `Assignments (${assignments.length})`)}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {tab === 'students' && <Students students={students} onChanged={reload} />}
      {tab === 'questions' && <Questions user={user} content={content} assignments={assignments} onChanged={reload} />}
      {tab === 'assignments' && <Assignments students={students} content={content} assignments={assignments} onChanged={reload} />}
    </div>
  );
}

// ---- Students ---------------------------------------------------------------------------------

function Students({ students, onChanged }: { students: StudentRow[]; onChanged: () => Promise<void> }) {
  const navigate = useNavigate();
  const [faces, refreshFaces] = useRegisteredFaces();
  if (!students.length) return <p className="rounded-2xl bg-white p-6 text-muted">No students in your class yet. An admin registers students and assigns them to you.</p>;
  return (
    <div className="flex flex-col gap-4">
      {students.map((s) => (
        <section key={s.userId} className="rounded-3xl bg-white p-6 shadow-sm" data-testid={`student-${s.userId}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-[1.5rem] font-bold text-ink">
              {s.avatar} {s.name} <span className="text-[1rem] font-normal text-muted">{s.userId}</span>
            </h2>
            <button
              className={btnPrimary}
              onClick={() => {
                selectClassStudent({ userId: s.userId, name: s.name, avatar: s.avatar });
                navigate('/');
              }}
            >
              Open student view →
            </button>
          </div>
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="font-semibold text-ink">Progress</h3>
              <ul className="mt-2 grid grid-cols-2 gap-2 text-[0.95rem]">
                {CATEGORIES.map((c) => {
                  const p = s.progress[c.id];
                  return (
                    <li key={c.id} className="rounded-xl bg-canvas px-3 py-2">
                      {c.icon} {c.title}: <b>{p ? LEVEL_LABEL[p.level].name : 'Easy'}</b>
                      <span className="text-muted"> · {p?.rounds ?? 0} rounds</span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-[0.95rem] text-muted">
                Last rounds:{' '}
                {s.recentRounds.length
                  ? s.recentRounds.map((r) => `${subjectName(r.category)} ${r.correct}/${r.total}`).join(' · ')
                  : 'none yet'}
              </p>
            </div>
            <PreferencesForm student={s} onSaved={onChanged} />
          </div>
          <FaceRegistration userId={s.userId} name={s.name} registered={faces[s.userId] ?? 0} onChanged={refreshFaces} />
        </section>
      ))}
    </div>
  );
}

function PreferencesForm({ student, onSaved }: { student: StudentRow; onSaved: () => Promise<void> }) {
  const [p, setP] = useState<Preferences>(student.preferences);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  useEffect(() => setP(student.preferences), [student.preferences]);

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      await staffApi.setPreferences(student.userId, p);
      setMsg({ kind: 'ok', text: 'Preferences saved. They load the next time this student plays.' });
      await onSaved();
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <h3 className="font-semibold text-ink">Learning preferences</h3>
      <label className="flex items-center gap-3 text-[0.95rem]">
        <span className="w-40">Interface colours</span>
        <select className={input} value={p.theme} onChange={(e) => setP({ ...p, theme: e.target.value as Theme })} aria-label={`Theme for ${student.name}`}>
          {THEMES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <span aria-hidden className="h-6 w-6 rounded-full" style={{ background: THEMES.find((t) => t.id === p.theme)?.swatch }} />
      </label>
      <label className="flex items-center gap-3 text-[0.95rem]">
        <span className="w-40">Hold time to select</span>
        {/* Heuristic evaluation H2: teachers think in seconds, not milliseconds (stored as ms). */}
        <input
          className={cn(input, 'w-24')}
          type="number"
          min={0.3}
          max={10}
          step={0.1}
          value={p.dwellMs / 1000}
          onChange={(e) => setP({ ...p, dwellMs: Math.round(Number(e.target.value) * 1000) })}
          aria-label="Hold time to select, in seconds"
        />{' '}
        seconds
      </label>
      <label className="flex items-center gap-3 text-[0.95rem]">
        <input type="checkbox" checked={p.largeTargets} onChange={(e) => setP({ ...p, largeTargets: e.target.checked })} /> Bigger targets (accessibility)
      </label>
      <label className="flex items-center gap-3 text-[0.95rem]">
        <input type="checkbox" checked={p.sounds} onChange={(e) => setP({ ...p, sounds: e.target.checked })} /> Feedback sounds
      </label>
      <div>
        <button className={btnPrimary}>Save preferences</button>
      </div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </form>
  );
}

// ---- Questions (CRUD) -------------------------------------------------------------------------

const EMPTY: ContentInput = { subject: 'math', level: 'easy', prompt: '', visual: '', choices: ['', '', ''], answer: '' };

function Questions({
  user,
  content,
  assignments,
  onChanged,
}: {
  user: StaffUser;
  content: ContentRow[];
  assignments: AssignmentRow[];
  onChanged: () => Promise<void>;
}) {
  const [form, setForm] = useState<ContentInput>(EMPTY);
  const [editing, setEditing] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const mine = content.filter((c) => c.createdBy === user.userId || user.role === 'admin');

  const choices = form.choices;
  const setChoice = (i: number, v: string) => {
    const next = [...choices];
    const wasAnswer = form.answer === choices[i];
    next[i] = v;
    setForm({ ...form, choices: next, answer: wasAnswer ? v : form.answer });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = { ...form, visual: form.visual?.trim() || null, choices: choices.map((c) => c.trim()).filter(Boolean) };
    try {
      if (editing) await staffApi.updateContent(editing, body);
      else await staffApi.createContent(body);
      setMsg({ kind: 'ok', text: editing ? 'Question updated. Students it is assigned to see the new version.' : 'Question saved. Assign it to a student in Assignments.' });
      setForm(EMPTY);
      setEditing(null);
      await onChanged();
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    }
  }

  async function remove(c: ContentRow) {
    const uses = assignments.filter((a) => a.contentId === c.id).length;
    if (!window.confirm(`Delete "${c.prompt}"?${uses ? ` It is assigned to ${uses} student(s); those assignments are removed too.` : ''} This cannot be undone.`)) return;
    try {
      await staffApi.deleteContent(c.id);
      setMsg({ kind: 'ok', text: 'Question deleted.' });
      if (editing === c.id) {
        setEditing(null);
        setForm(EMPTY);
      }
      await onChanged();
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[28rem_1fr]">
      <form onSubmit={submit} className="flex flex-col gap-3 rounded-3xl bg-white p-6 shadow-sm" data-testid="question-form">
        <h2 className="text-[1.4rem] font-bold text-ink">{editing ? 'Edit question' : 'New question'}</h2>
        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1 text-[0.95rem] font-semibold">
            Subject
            <select className={input} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value as CategoryId })}>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-1 flex-col gap-1 text-[0.95rem] font-semibold">
            Level
            <select className={input} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value as Level })}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABEL[l].name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
          Question
          <input className={input} value={form.prompt} maxLength={200} onChange={(e) => setForm({ ...form, prompt: e.target.value })} required placeholder="Which shape has 3 sides?" />
        </label>
        <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
          Picture (optional emoji)
          <input className={input} value={form.visual ?? ''} maxLength={40} onChange={(e) => setForm({ ...form, visual: e.target.value })} placeholder="🔺" />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[0.95rem] font-semibold">Answers (2–4). Select the correct one.</legend>
          {choices.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name="answer"
                aria-label={`Answer ${i + 1} is correct`}
                checked={Boolean(c) && form.answer === c}
                onChange={() => setForm({ ...form, answer: c })}
                disabled={!c}
              />
              <input className={cn(input, 'flex-1')} value={c} maxLength={60} onChange={(e) => setChoice(i, e.target.value)} placeholder={`Answer ${i + 1}`} aria-label={`Answer ${i + 1}`} />
              {choices.length > 2 && (
                <button type="button" className={btnLight} aria-label={`Remove answer ${i + 1}`} onClick={() => setForm({ ...form, choices: choices.filter((_, j) => j !== i), answer: form.answer === c ? '' : form.answer })}>
                  ✕
                </button>
              )}
            </div>
          ))}
          {choices.length < 4 && (
            <button type="button" className={btnLight} onClick={() => setForm({ ...form, choices: [...choices, ''] })}>
              + Add answer
            </button>
          )}
        </fieldset>
        <div className="flex gap-2">
          <button className={btnPrimary} disabled={!form.answer}>
            {editing ? 'Save changes' : 'Create question'}
          </button>
          {editing && (
            <button
              type="button"
              className={btnLight}
              onClick={() => {
                setEditing(null);
                setForm(EMPTY);
              }}
            >
              Cancel
            </button>
          )}
        </div>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </form>

      <div className="flex flex-col gap-3">
        {mine.length === 0 && <p className="rounded-2xl bg-white p-6 text-muted">No questions yet. Create one with the form.</p>}
        {mine.map((c) => {
          const uses = assignments.filter((a) => a.contentId === c.id);
          return (
            <article key={c.id} className={cn('rounded-2xl bg-white p-5 shadow-sm', editing === c.id && 'ring-2 ring-brand')} data-testid={`content-${c.id}`}>
              <p className="text-[0.9rem] text-muted">
                #{c.id} · {subjectName(c.subject)} · {LEVEL_LABEL[c.level].name}
                {c.createdBy !== user.userId && ` · by ${c.createdByName ?? c.createdBy}`}
              </p>
              <p className="mt-1 text-[1.2rem] font-semibold text-ink">
                {c.prompt} {c.visual}
              </p>
              <p className="mt-1 text-[1rem]">
                {c.choices.map((ch) => (
                  <span key={ch} className={cn('mr-2 inline-block rounded-lg px-2 py-0.5', ch === c.answer ? 'bg-mint font-semibold' : 'bg-canvas')}>
                    {ch === c.answer && '✓ '}
                    {ch}
                  </span>
                ))}
              </p>
              <p className="mt-2 text-[0.9rem] text-muted">{uses.length ? `Assigned to: ${uses.map((u) => u.studentName).join(', ')}` : 'Not assigned'}</p>
              <div className="mt-3 flex gap-2">
                <button
                  className={btnLight}
                  onClick={() => {
                    setEditing(c.id);
                    setForm({ subject: c.subject, level: c.level, prompt: c.prompt, visual: c.visual ?? '', choices: [...c.choices], answer: c.answer });
                    setMsg(null);
                  }}
                >
                  Edit
                </button>
                <button className={btnDanger} onClick={() => void remove(c)}>
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ---- Assignments ------------------------------------------------------------------------------

function Assignments({
  students,
  content,
  assignments,
  onChanged,
}: {
  students: StudentRow[];
  content: ContentRow[];
  assignments: AssignmentRow[];
  onChanged: () => Promise<void>;
}) {
  const [studentId, setStudentId] = useState('');
  const [kind, setKind] = useState<'question' | 'subject'>('question');
  const [contentId, setContentId] = useState<number | ''>('');
  const [subject, setSubject] = useState<CategoryId>('math');
  const [level, setLevel] = useState<Level | ''>('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!studentId && students.length) setStudentId(students[0].userId);
  }, [students, studentId]);
  useEffect(() => {
    if (contentId === '' && content.length) setContentId(content[content.length - 1].id);
  }, [content, contentId]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      setMsg({ kind: 'ok', text: ok });
      await onChanged();
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    }
  };

  async function assign(e: FormEvent) {
    e.preventDefault();
    const name = students.find((s) => s.userId === studentId)?.name ?? studentId;
    if (kind === 'question') {
      if (contentId === '') return;
      await run(() => staffApi.createAssignment({ studentId, contentId }), `Question assigned to ${name}.`);
    } else {
      await run(() => staffApi.createAssignment({ studentId, subject, level: level || null }), `${subjectName(subject)} assigned to ${name}.`);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[28rem_1fr]">
      <form onSubmit={assign} className="flex flex-col gap-3 rounded-3xl bg-white p-6 shadow-sm" data-testid="assign-form">
        <h2 className="text-[1.4rem] font-bold text-ink">Assign content</h2>
        <p className="text-[0.95rem] text-muted">
          A student with assignments sees only the assigned subjects. Assigned questions come first in their subject.
        </p>
        <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
          Student
          <select className={input} value={studentId} onChange={(e) => setStudentId(e.target.value)} required>
            {students.map((s) => (
              <option key={s.userId} value={s.userId}>
                {s.avatar} {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-4 text-[0.95rem]" role="radiogroup" aria-label="What to assign">
          <label className="flex items-center gap-2">
            <input type="radio" checked={kind === 'question'} onChange={() => setKind('question')} /> One of my questions
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={kind === 'subject'} onChange={() => setKind('subject')} /> A whole subject
          </label>
        </div>
        {kind === 'question' ? (
          <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
            Question
            <select className={input} value={contentId} onChange={(e) => setContentId(Number(e.target.value))} required>
              {content.length === 0 && <option value="">No questions yet</option>}
              {content.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.id} {c.prompt} ({subjectName(c.subject)})
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="flex gap-3">
            <label className="flex flex-1 flex-col gap-1 text-[0.95rem] font-semibold">
              Subject
              <select className={input} value={subject} onChange={(e) => setSubject(e.target.value as CategoryId)}>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-1 flex-col gap-1 text-[0.95rem] font-semibold">
              Level
              <select className={input} value={level} onChange={(e) => setLevel(e.target.value as Level | '')}>
                <option value="">Adaptive (app decides)</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    Fixed: {LEVEL_LABEL[l].name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div>
          <button className={btnPrimary} disabled={!studentId || (kind === 'question' && contentId === '')}>
            Assign
          </button>
        </div>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </form>

      <div className="flex flex-col gap-4">
        {students.map((s) => {
          const rows = assignments.filter((a) => a.studentId === s.userId);
          return (
            <section key={s.userId} className="rounded-2xl bg-white p-5 shadow-sm" data-testid={`assignments-${s.userId}`}>
              <h3 className="text-[1.15rem] font-bold text-ink">
                {s.avatar} {s.name}
              </h3>
              {rows.length === 0 && <p className="mt-1 text-[0.95rem] text-muted">No assignments: sees all subjects at their adaptive level.</p>}
              <ul className="mt-2 flex flex-col gap-2">
                {rows.map((a) => (
                  <li key={a.id} className={cn('flex flex-wrap items-center gap-3 rounded-xl bg-canvas px-3 py-2 text-[0.95rem]', !a.active && 'opacity-60')}>
                    <span className="min-w-[14rem] flex-1">
                      {a.contentId ? (
                        <>
                          📝 <b>{a.contentPrompt}</b> ({subjectName(a.subject)})
                        </>
                      ) : (
                        <>
                          📚 <b>{subjectName(a.subject)}</b>
                        </>
                      )}
                      {!a.active && ' · paused'}
                    </span>
                    {a.contentId ? (
                      <select
                        className={cn(input, 'h-9')}
                        aria-label="Change question"
                        value={a.contentId}
                        onChange={(e) => void run(() => staffApi.updateAssignment(a.id, { contentId: Number(e.target.value) }), 'Assignment updated.')}
                      >
                        {content.map((c) => (
                          <option key={c.id} value={c.id}>
                            #{c.id} {c.prompt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        className={cn(input, 'h-9')}
                        aria-label="Change level"
                        value={a.level ?? ''}
                        onChange={(e) =>
                          void run(
                            () => staffApi.updateAssignment(a.id, e.target.value ? { level: e.target.value as Level } : { clearLevel: true }),
                            'Level updated.',
                          )
                        }
                      >
                        <option value="">Adaptive</option>
                        {LEVELS.map((l) => (
                          <option key={l} value={l}>
                            {LEVEL_LABEL[l].name}
                          </option>
                        ))}
                      </select>
                    )}
                    <button className={btnLight} onClick={() => void run(() => staffApi.updateAssignment(a.id, { active: !a.active }), a.active ? 'Paused.' : 'Resumed.')}>
                      {a.active ? 'Pause' : 'Resume'}
                    </button>
                    <button className={btnDanger} onClick={() => void run(() => staffApi.deleteAssignment(a.id), 'Unassigned.')}>
                      Unassign
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
