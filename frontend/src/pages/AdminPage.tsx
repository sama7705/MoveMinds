// Admin interface: registered users and their roles, authorised registration (with guardian
// consent for students and a PIN for teachers/admins) and system settings.
import { FaceRegistration, useRegisteredFaces } from '../face/FaceRegistration';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { staffApi, type Role, type Settings, type UserRow } from '../api/staff';
import { AVATARS } from '../bluetooth/players';
import { cn } from '../lib/cn';
import { btnDanger, btnLight, btnPrimary, errorMessage, input, Notice, StaffShell, type StaffUser } from '../staff/StaffShell';

const ROLES: Role[] = ['student', 'teacher', 'admin'];
const AVATAR_CHOICES = [...AVATARS.map((a) => a.avatar), '🍎', '🙂'];

export function AdminPage() {
  return <StaffShell need="admin">{(user) => <AdminHome user={user} />}</StaffShell>;
}

function AdminHome({ user }: { user: StaffUser }) {
  const [faces, refreshFaces] = useRegisteredFaces();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setUsers(await staffApi.users());
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const teachers = users.filter((u) => u.role === 'teacher');

  return (
    <div className="mx-auto flex max-w-[78rem] flex-col gap-6">
      <div>
        <h1 className="text-[2.2rem] font-bold text-ink">Administration</h1>
        <p className="text-[1.05rem] text-muted">Register users, manage roles and system settings. Unknown users never receive privileges automatically.</p>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[26rem_1fr]">
        <div className="flex flex-col gap-6">
          <RegisterForm teachers={teachers} onCreated={reload} />
          <SettingsForm />
        </div>
        <section className="flex flex-col gap-3">
          <h2 className="text-[1.4rem] font-bold text-ink">Registered users ({users.length})</h2>
          {users.map((u) => (
            <UserCard key={u.userId} u={u} self={u.userId === user.userId} teachers={teachers} onChanged={reload} faces={faces} refreshFaces={refreshFaces} />
          ))}
        </section>
      </div>
    </div>
  );
}

function RegisterForm({ teachers, onCreated }: { teachers: UserRow[]; onCreated: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATAR_CHOICES[0]);
  const [role, setRole] = useState<Role>('student');
  const [teacherId, setTeacherId] = useState('');
  const [pin, setPin] = useState('');
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const staffRole = role !== 'student';

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const u = await staffApi.createUser({
        name: name.trim(),
        avatar,
        role,
        teacherId: role === 'student' && teacherId ? teacherId : null,
        ...(staffRole && { pin }),
        consent: role === 'student' ? consent : false,
      });
      setMsg({ kind: 'ok', text: `${u.name} registered as ${u.role} (${u.userId}).` });
      setName('');
      setPin('');
      setConsent(false);
      await onCreated();
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-3xl bg-white p-6 shadow-sm" data-testid="register-form">
      <h2 className="text-[1.4rem] font-bold text-ink">Register a user</h2>
      <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
        Name (a first name or nickname is enough)
        <input className={input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required />
      </label>
      <div className="flex gap-3">
        <label className="flex flex-1 flex-col gap-1 text-[0.95rem] font-semibold">
          Role
          <select className={input} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
          Avatar
          <select className={input} value={avatar} onChange={(e) => setAvatar(e.target.value)}>
            {AVATAR_CHOICES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      </div>
      {role === 'student' ? (
        <>
          <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
            Teacher
            <select className={input} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">(none yet)</option>
              {teachers.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-2 text-[0.95rem]">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            A parent or guardian has given written consent for this child to use MoveMinds.
          </label>
        </>
      ) : (
        <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
          PIN (4–8 digits, needed to open the {role} interface)
          <input className={input} type="password" inputMode="numeric" autoComplete="new-password" pattern="\d{4,8}" value={pin} onChange={(e) => setPin(e.target.value)} required />
        </label>
      )}
      <p className="text-[0.85rem] text-muted">Face sign-in is optional: after registering, open “Register face” on the user’s card below. It asks for consent again and never replaces the PIN.</p>
      <div>
        <button className={btnPrimary} disabled={role === 'student' && !consent}>
          Register
        </button>
      </div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </form>
  );
}

function UserCard({ u, self, teachers, onChanged, faces, refreshFaces }: { u: UserRow; self: boolean; teachers: UserRow[]; onChanged: () => Promise<void>; faces: Record<string, number>; refreshFaces: () => void }) {
  const [role, setRole] = useState<Role>(u.role);
  const [teacherId, setTeacherId] = useState(u.teacherId ?? '');
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  useEffect(() => {
    setRole(u.role);
    setTeacherId(u.teacherId ?? '');
  }, [u.role, u.teacherId]);
  const dirty = role !== u.role || (role === 'student' && teacherId !== (u.teacherId ?? '')) || pin !== '';

  async function save() {
    try {
      await staffApi.updateUser(u.userId, { role, ...(role === 'student' && { teacherId: teacherId || null }), ...(pin && { pin }) });
      setPin('');
      setMsg({ kind: 'ok', text: 'Saved.' });
      await onChanged();
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${u.name} (${u.userId})? Their progress and assignments are deleted too. This cannot be undone.`)) return;
    try {
      await staffApi.deleteUser(u.userId);
      await onChanged();
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    }
  }

  return (
    <article className="rounded-2xl bg-white p-4 shadow-sm" data-testid={`user-${u.userId}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[1.6rem]" aria-hidden>
          {u.avatar}
        </span>
        <span className="min-w-[12rem] flex-1">
          <b className="text-[1.1rem] text-ink">{u.name}</b> <span className="text-muted">{u.userId}</span>
          {self && <span className="ml-2 rounded-full bg-sun px-2 py-0.5 text-[0.8rem] font-bold">you</span>}
          <br />
          <span className="text-[0.85rem] text-muted">
            {u.role === 'student' ? (u.consent ? 'Guardian consent recorded' : 'No consent recorded') : u.hasPin ? 'PIN set' : 'No PIN'}
          </span>
        </span>
        <select className={cn(input, 'h-10')} aria-label={`Role of ${u.name}`} value={role} disabled={self} onChange={(e) => setRole(e.target.value as Role)}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        {role === 'student' && (
          <select className={cn(input, 'h-10')} aria-label={`Teacher of ${u.name}`} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="">(no teacher)</option>
            {teachers.map((t) => (
              <option key={t.userId} value={t.userId}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        {role !== 'student' && (
          <input
            className={cn(input, 'h-10 w-32')}
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            placeholder={u.hasPin ? 'New PIN' : 'PIN required'}
            aria-label={`New PIN for ${u.name}`}
            pattern="\d{4,8}"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
          />
        )}
        <button className={btnPrimary} disabled={!dirty} onClick={() => void save()}>
          Save
        </button>
        <button className={btnDanger} disabled={self} onClick={() => void remove()}>
          Delete
        </button>
      </div>
      {msg && (
        <div className="mt-2">
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </div>
      )}
      <FaceRegistration userId={u.userId} name={u.name} registered={faces[u.userId] ?? 0} onChanged={refreshFaces} />
    </article>
  );
}

function SettingsForm() {
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  useEffect(() => {
    staffApi.settings().then(setS).catch((e) => setMsg({ kind: 'error', text: errorMessage(e) }));
  }, []);
  if (!s) return null;

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      setS(await staffApi.saveSettings(s!));
      setMsg({ kind: 'ok', text: 'Settings saved.' });
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3 rounded-3xl bg-white p-6 shadow-sm" data-testid="settings-form">
      <h2 className="text-[1.4rem] font-bold text-ink">System settings</h2>
      <label className="flex flex-col gap-1 text-[0.95rem] font-semibold">
        School name
        <input className={input} value={s.schoolName} maxLength={60} onChange={(e) => setS({ ...s, schoolName: e.target.value })} required />
      </label>
      <label className="flex items-start gap-2 text-[0.95rem]">
        <input type="checkbox" className="mt-1" checked={s.allowGuest} onChange={(e) => setS({ ...s, allowGuest: e.target.checked })} />
        Allow Guest play (unregistered children may play; nothing is saved for them)
      </label>
      <div>
        <button className={btnLight}>Save settings</button>
      </div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </form>
  );
}
