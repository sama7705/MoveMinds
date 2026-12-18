// Shared frame for the teacher and admin interfaces: PIN sign-in, navigation and sign-out.
// Adults use mouse and keyboard here (PACT: desk tasks), so these are normal buttons and forms,
// outside the gesture layout. Students never need this screen.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ApiError, getToken, staffApi, type Role, type UserRow } from '../api/staff';
import { Logo } from '../components/Logo';
import { cn } from '../lib/cn';

export interface StaffUser {
  userId: string;
  name: string;
  role: Role;
}

export const input =
  'h-11 rounded-xl border-2 border-lilac bg-white px-3 text-[1rem] text-ink outline-none focus:border-brand disabled:bg-panel';
export const btn = 'h-11 rounded-xl px-5 text-[1rem] font-semibold transition-colors disabled:opacity-50';
export const btnPrimary = cn(btn, 'bg-brand text-white hover:bg-brand-dark');
export const btnLight = cn(btn, 'bg-lavender text-ink hover:bg-lilac');
export const btnDanger = cn(btn, 'bg-rose text-[#8e2649] hover:bg-coral');

export function Notice({ kind, children }: { kind: 'ok' | 'error'; children: ReactNode }) {
  return (
    <p role={kind === 'error' ? 'alert' : 'status'} className={cn('rounded-xl px-4 py-3 text-[1rem]', kind === 'ok' ? 'bg-mint' : 'bg-rose')}>
      {kind === 'ok' ? '✓ ' : '⚠ '}
      {children}
    </p>
  );
}

export function errorMessage(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong';
}

function SignIn({ need, onSignedIn }: { need: Role; onSignedIn: (u: StaffUser) => void }) {
  const [staff, setStaff] = useState<UserRow[] | null>(null);
  const [userId, setUserId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    staffApi
      .staffList()
      .then((list) => {
        // The role this page is for comes first (teachers on the teacher page).
        const allowed = list
          .filter((u) => (need === 'admin' ? u.role === 'admin' : true))
          .sort((a, b) => Number(b.role === need) - Number(a.role === need) || a.name.localeCompare(b.name));
        setStaff(allowed);
        // ?user=MM-XXXX comes from face identification: it only preselects the name, the PIN is still required.
        const suggested = new URLSearchParams(window.location.search).get('user');
        if (suggested && allowed.some((u) => u.userId === suggested)) setUserId(suggested);
        else if (allowed.length) setUserId(allowed[0].userId);
      })
      .catch((e) => setError(errorMessage(e)));
  }, [need]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await staffApi.login(userId, pin);
      if (need === 'admin' && u.role !== 'admin') {
        await staffApi.logout();
        throw new Error('This page is for admins only');
      }
      onSignedIn(u);
    } catch (err) {
      setError(errorMessage(err));
      setPin('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-16 flex w-full max-w-[28rem] flex-col gap-4 rounded-3xl bg-white p-8 shadow-sm" data-testid="staff-signin">
      <h1 className="text-[1.8rem] font-bold text-ink">{need === 'admin' ? 'Admin sign-in' : 'Teacher sign-in'}</h1>
      <p className="text-[1rem] text-muted">Choose your name and enter your PIN. Face identification alone never opens this page.</p>
      {staff && staff.length === 0 && (
        <Notice kind="error">No {need} account exists yet. Create one with <code>python -m tools.init_db --admin "Name" --pin ####</code>.</Notice>
      )}
      <label className="flex flex-col gap-1 text-[0.95rem] font-semibold text-ink">
        Name
        <select className={input} value={userId} onChange={(e) => setUserId(e.target.value)} required>
          {(staff ?? []).map((u) => (
            <option key={u.userId} value={u.userId}>
              {u.avatar} {u.name} ({u.role})
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-[0.95rem] font-semibold text-ink">
        PIN
        <input className={input} type="password" inputMode="numeric" autoComplete="off" pattern="\d{4,8}" value={pin} onChange={(e) => setPin(e.target.value)} required />
      </label>
      {error && <Notice kind="error">{error}</Notice>}
      <button className={btnPrimary} disabled={busy || !userId}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
      <Link to="/" className="text-center text-[0.95rem] text-brand hover:underline">
        ← Back to the student app
      </Link>
    </form>
  );
}

/** Renders `children(user)` once a teacher (or admin) is signed in; `need="admin"` admits admins only. */
export function StaffShell({ need, children }: { need: Role; children: (user: StaffUser) => ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [checking, setChecking] = useState(Boolean(getToken()));
  const { pathname } = useLocation();

  // Staff pages always use the default colours, whatever the last student's theme was.
  useEffect(() => {
    const html = document.documentElement;
    const previous = html.dataset.theme;
    html.dataset.theme = 'default';
    return () => {
      html.dataset.theme = previous ?? 'default';
    };
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    staffApi
      .me()
      .then((u) => setUser(need === 'admin' && u.role !== 'admin' ? null : u))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, [need]);

  const nav = 'rounded-full px-4 py-2 text-[1rem] font-semibold';
  return (
    <div className="staff-area min-h-screen bg-canvas pb-16">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-white px-6 py-4 shadow-sm lg:px-12">
        <div className="flex items-center gap-4">
          <Logo />
          <span className="rounded-full bg-sun px-3 py-1 text-[0.9rem] font-bold text-ink">{need === 'admin' ? 'ADMIN' : 'TEACHER'}</span>
        </div>
        {user && (
          <nav className="flex flex-wrap items-center gap-2" aria-label="Staff">
            <Link to="/teacher" className={cn(nav, pathname === '/teacher' ? 'bg-brand text-white' : 'bg-lavender text-ink')}>
              Teacher
            </Link>
            {user.role === 'admin' && (
              <Link to="/admin" className={cn(nav, pathname === '/admin' ? 'bg-brand text-white' : 'bg-lavender text-ink')}>
                Admin
              </Link>
            )}
            <Link to="/" className={cn(nav, 'bg-lavender text-ink')}>
              Student app
            </Link>
            <span className="ml-2 text-[0.95rem] text-muted" data-testid="staff-user">
              {user.name} · {user.role}
            </span>
            <button
              className={btnLight}
              onClick={() => {
                void staffApi.logout().then(() => setUser(null));
              }}
            >
              Sign out
            </button>
          </nav>
        )}
      </header>
      <main className="px-6 pt-8 lg:px-12">
        {checking ? <p className="text-muted">Checking sign-in…</p> : user ? children(user) : <SignIn need={need} onSignedIn={setUser} />}
      </main>
    </div>
  );
}
