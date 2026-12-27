// Each role signs in through its own sign-in, against the demo backend that runs the real CRM rules.
import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, expect, it, vi } from 'vitest';
import { ROLES, type Role } from '../../../shared/types';
import { backend, call, DEMO_EMAIL, DEMO_PASSWORD } from '../../api/client';
import auth, { loadSession } from './authSlice';

const signInAs = async (role: Role, email = DEMO_EMAIL[role]) => {
  const store = configureStore({ reducer: { auth } });
  await (await backend).signIn(email, DEMO_PASSWORD);
  await store.dispatch(loadSession(role));
  return store.getState().auth;
};

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
});

it.each(ROLES)('lets a %s in through their own sign-in only', async (role) => {
  expect(await signInAs(role)).toMatchObject({ status: 'signedIn', me: { role } });
  for (const other of ROLES.filter((r) => r !== role)) {
    expect(await signInAs(other, DEMO_EMAIL[role])).toMatchObject({ status: 'signedOut', me: null, wrongRole: true });
    expect(await (await backend).isSignedIn()).toBe(false);
  }
});

it('refuses a wrong password and an unknown email with the same message', async () => {
  const b = await backend;
  await expect(b.signIn(DEMO_EMAIL.ADMIN, 'nope')).rejects.toThrow('Wrong email or password');
  await expect(b.signIn('nobody@example.com', DEMO_PASSWORD)).rejects.toThrow('Wrong email or password');
});

it('lets only an admin add people, and asks new people to choose their own password', async () => {
  const b = await backend;
  const person = { name: 'New Manager', email: 'new@example.com', role: 'MANAGER' as const };
  for (const role of ['MANAGER', 'EXECUTIVE'] as const) {
    await signInAs(role);
    await expect(call('createEmployee', person)).rejects.toThrow('Only admins');
  }
  await signInAs('ADMIN');
  const { id } = await call('createEmployee', person);
  await b.signOut();
  expect(await b.signIn(person.email, DEMO_PASSWORD)).toBe('NEW_PASSWORD');
  expect(await b.isSignedIn()).toBe(false);
  await b.setNewPassword('Mine@5678');
  expect(await call('me', undefined)).toMatchObject({ role: 'MANAGER' });

  await signInAs('ADMIN');
  await call('updateEmployee', { id, active: false });
  await b.signIn(person.email, 'Mine@5678');
  await expect(call('me', undefined)).rejects.toThrow('turned off');
});
