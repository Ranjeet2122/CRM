import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { APP_NAME } from '../../../shared/config';
import { ROLE_LABEL, ROLES, type Role } from '../../../shared/types';
import { backend, DEMO_EMAIL, DEMO_PASSWORD } from '../../api/client';
import { useAction, useAppDispatch, useAppSelector } from '../../app/hooks';
import { Room } from '../../components/Rooms';
import { Field } from '../../components/ui';
import { clearError, loadSession, signOut } from './authSlice';

type Mode = 'signIn' | 'newPassword' | 'forgot' | 'reset';
const TITLE: Record<Mode, string> = { signIn: 'Sign in', newPassword: 'Choose your password', forgot: 'Reset your password', reset: 'Enter the code' };

const ABOUT: Record<Role, string> = {
  ADMIN: 'Runs the CRM and adds people.',
  MANAGER: 'Follows the whole team, its calls and its leads.',
  EXECUTIVE: 'Works on their own leads and calls.',
};

export function LoginPage() {
  const dispatch = useAppDispatch();
  const { isDemo, error, wrongRole } = useAppSelector((s) => s.auth);
  const { busy, run } = useAction();
  const [role, setRole] = useState<Role>(() => ROLES.find((r) => r === localStorage.getItem('role')) ?? 'EXECUTIVE');
  const [show, setShow] = useState(false);
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [code, setCode] = useState('');

  // The demo has its own accounts. They are filled in until someone types something else.
  const mail = email ?? (isDemo ? DEMO_EMAIL[role] : '');
  const pass = password ?? (isDemo && mode === 'signIn' ? DEMO_PASSWORD : '');
  const choose = (r: Role) => {
    setRole(r);
    localStorage.setItem('role', r);
    if (isDemo) { setEmail(null); setPassword(null); }
    if (wrongRole) dispatch(clearError());
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const b = await backend;
      const user = mail.trim().toLowerCase();
      if (mode === 'signIn') {
        if ((await b.signIn(user, pass)) === 'NEW_PASSWORD') { setPassword(null); setMode('newPassword'); return; }
      } else if (mode === 'newPassword') await b.setNewPassword(pass);
      else if (mode === 'forgot') { await b.requestReset(user); setPassword(null); setMode('reset'); return; }
      else { await b.confirmReset(user, code.trim(), pass); await b.signIn(user, pass); }
      await dispatch(loadSession(role));
    });
  };
  const isNew = mode === 'newPassword' || mode === 'reset';

  return (
    <main className="login night grid min-h-dvh lg:grid-cols-[7fr_5fr]">
      <section className="flex min-w-0 flex-col p-6 lg:p-10">
        <p className="flex items-center gap-2.5 font-display text-xl font-bold"><img src="./icon.svg" alt="" width={36} height={36} className="rounded-xl ring-1 ring-white/20" />{APP_NAME}</p>
        <p className="mt-6 max-w-xl font-display text-4xl leading-[1.02] font-extrabold lg:mt-10 lg:text-6xl">From first call to <span className="text-sun">finished home.</span></p>
        <p className="mt-3 max-w-md text-white/75">Every call, lead and follow-up of the sales team in one place.</p>
        <Room level={5} assemble className="mx-auto mt-4 h-64 w-full max-w-160 sm:h-80 lg:h-auto lg:min-h-0 lg:flex-1" />
      </section>
      <section className="grid place-items-center rounded-t-[2rem] bg-white p-6 py-10 text-ink lg:my-4 lg:mr-4 lg:rounded-[2rem]">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl leading-tight font-extrabold">{TITLE[mode]}</h1>
          {error && (
            <div role="alert" className="mt-4 rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad">{error}{' '}
              {!wrongRole && <button className="font-semibold underline" onClick={() => dispatch(signOut())}>Use another account</button>}</div>
          )}
          {mode === 'signIn' && (
            <>
              <div role="group" aria-label="Sign in as" className="mt-5 grid grid-cols-3 gap-1 rounded-2xl bg-paper p-1">
                {ROLES.map((r) => (
                  <button key={r} type="button" aria-pressed={role === r} disabled={busy} onClick={() => choose(r)}
                    className={`min-h-11 rounded-xl px-1 text-sm font-semibold transition-colors ${role === r ? 'bg-night text-white' : 'hover:bg-white'}`}>{ROLE_LABEL[r]}</button>
                ))}
              </div>
              <p className="mt-3 text-sm text-muted">{ABOUT[role]}</p>
            </>
          )}
            <form className="mt-6 space-y-4" onSubmit={submit}>
              {mode !== 'newPassword' && <Field label="Email"><input className="input" type="email" autoComplete="username" required value={mail} onChange={(e) => setEmail(e.target.value)} /></Field>}
              {mode === 'reset' && <Field label="Code from your email"><input className="input" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></Field>}
              {mode !== 'forgot' && (
                <Field label={isNew ? 'New password' : 'Password'} hint={isNew ? 'At least 8 characters, with a capital letter, a number and a symbol.' : undefined}>
                  <span className="relative block">
                    <input className="input pr-12" type={show ? 'text' : 'password'} autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? 8 : undefined} required value={pass} onChange={(e) => setPassword(e.target.value)} />
                    <button type="button" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}</button>
                  </span>
                </Field>
              )}
              <button className="btn btn-primary min-h-12 w-full" disabled={busy}>{busy ? 'Please wait…' : { signIn: `Sign in as ${ROLE_LABEL[role].toLowerCase()}`, newPassword: 'Save password', forgot: 'Email me a code', reset: 'Save password' }[mode]}</button>
              {mode === 'signIn' && <button type="button" className="text-sm font-semibold text-brand" onClick={() => setMode('forgot')}>Forgot password?</button>}
              {(mode === 'forgot' || mode === 'reset') && <button type="button" className="text-sm font-semibold text-brand" onClick={() => setMode('signIn')}>Back to sign in</button>}
            </form>
            {isDemo && mode === 'signIn' && <p className="mt-6 rounded-xl bg-paper px-4 py-3 text-sm">This demo has made-up data, and its email and password are filled in. People you add on the Team page start with the password <b>{DEMO_PASSWORD}</b>.</p>}
        </div>
      </section>
    </main>
  );
}
