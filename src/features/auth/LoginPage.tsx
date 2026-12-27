import { useState, type FormEvent } from 'react';
import { APP_NAME } from '../../../shared/config';
import { backend, DEMO_USERS } from '../../api/client';
import { useAction, useAppDispatch, useAppSelector } from '../../app/hooks';
import { Room } from '../../components/Rooms';
import { Field } from '../../components/ui';
import { loadSession, signOut } from './authSlice';

type Mode = 'signIn' | 'newPassword' | 'forgot' | 'reset';
const TITLE: Record<Mode, string> = { signIn: 'Sign in', newPassword: 'Choose your password', forgot: 'Reset your password', reset: 'Enter the code' };

export function LoginPage() {
  const dispatch = useAppDispatch();
  const { isDemo, error } = useAppSelector((s) => s.auth);
  const { busy, run } = useAction();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const b = await backend;
      const user = email.trim().toLowerCase();
      if (mode === 'signIn') {
        if ((await b.signIn(user, password)) === 'NEW_PASSWORD') { setPassword(''); setMode('newPassword'); return; }
      } else if (mode === 'newPassword') await b.setNewPassword(password);
      else if (mode === 'forgot') { await b.requestReset(user); setPassword(''); setMode('reset'); return; }
      else { await b.confirmReset(user, code.trim(), password); await b.signIn(user, password); }
      await dispatch(loadSession());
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
          <h1 className="text-3xl leading-tight font-extrabold">{isDemo ? 'Try the demo' : TITLE[mode]}</h1>
          {error && (
            <div role="alert" className="mt-4 rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad">{error}{' '}
              <button className="font-semibold underline" onClick={() => dispatch(signOut())}>Use another account</button></div>
          )}
          {isDemo ? (
            <div className="mt-2 space-y-3">
              <p className="pb-2 text-sm text-muted">Everything here is made up. Pick a role to see what that person sees.</p>
              {DEMO_USERS.map((u, i) => (
                <button key={u.id} disabled={busy} className={`btn min-h-12 w-full ${i === 0 ? 'btn-primary' : ''}`}
                  onClick={() => run(async () => { await (await backend).signIn(u.id, ''); await dispatch(loadSession()); })}>Open as {u.label.toLowerCase()}</button>
              ))}
            </div>
          ) : (
            <form className="mt-6 space-y-4" onSubmit={submit}>
              {mode !== 'newPassword' && <Field label="Email"><input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
              {mode === 'reset' && <Field label="Code from your email"><input className="input" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></Field>}
              {mode !== 'forgot' && (
                <Field label={isNew ? 'New password' : 'Password'} hint={isNew ? 'At least 8 characters, with a capital letter, a number and a symbol.' : undefined}>
                  <input className="input" type="password" autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? 8 : undefined} required value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
              )}
              <button className="btn btn-primary min-h-12 w-full" disabled={busy}>{busy ? 'Please wait…' : { signIn: 'Sign in', newPassword: 'Save password', forgot: 'Email me a code', reset: 'Save password' }[mode]}</button>
              {mode === 'signIn' && <button type="button" className="text-sm font-semibold text-brand" onClick={() => setMode('forgot')}>Forgot password?</button>}
              {(mode === 'forgot' || mode === 'reset') && <button type="button" className="text-sm font-semibold text-brand" onClick={() => setMode('signIn')}>Back to sign in</button>}
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
