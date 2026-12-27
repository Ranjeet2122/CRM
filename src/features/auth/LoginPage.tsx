import { useState, type FormEvent } from 'react';
import { APP_NAME } from '../../../shared/config';
import { backend, DEMO_USERS } from '../../api/client';
import { useAction, useAppDispatch, useAppSelector } from '../../app/hooks';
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
    <main className="grid min-h-dvh lg:grid-cols-[5fr_6fr]">
      <section className="flex flex-col justify-between bg-night p-6 text-white lg:p-12">
        <p className="flex items-center gap-2.5 text-lg font-bold"><img src="/icon.svg" alt="" className="size-8 rounded-lg ring-1 ring-white/20" />{APP_NAME}</p>
        <p className="my-8 max-w-md text-3xl leading-tight font-bold tracking-tight lg:text-5xl">Every call, every lead, every follow-up in one place.</p>
        <p className="hidden text-sm text-white/65 lg:block">For the sales team and the people who run it.</p>
      </section>
      <section className="grid place-items-center bg-white p-6">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-bold tracking-tight">{isDemo ? 'Try the demo' : TITLE[mode]}</h1>
          {error && (
            <div role="alert" className="mt-4 rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad">{error}{' '}
              <button className="font-semibold underline" onClick={() => dispatch(signOut())}>Use another account</button></div>
          )}
          {isDemo ? (
            <div className="mt-2 space-y-3">
              <p className="pb-2 text-sm text-muted">Everything here is made up. Pick a role to see what that person sees.</p>
              {DEMO_USERS.map((u, i) => (
                <button key={u.id} disabled={busy} className={`btn w-full ${i === 0 ? 'btn-primary' : ''}`}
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
              <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : { signIn: 'Sign in', newPassword: 'Save password', forgot: 'Email me a code', reset: 'Save password' }[mode]}</button>
              {mode === 'signIn' && <button type="button" className="text-sm font-semibold text-brand" onClick={() => setMode('forgot')}>Forgot password?</button>}
              {(mode === 'forgot' || mode === 'reset') && <button type="button" className="text-sm font-semibold text-brand" onClick={() => setMode('signIn')}>Back to sign in</button>}
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
