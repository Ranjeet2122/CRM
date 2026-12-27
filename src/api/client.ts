import type { OpName, Ops } from '../../shared/types';

export type SignInStep = 'DONE' | 'NEW_PASSWORD';

/** What the screens need from a backend. AWS and demo mode both implement it. */
export interface Backend {
  isDemo: boolean;
  call<K extends OpName>(op: K, input: Ops[K]['in']): Promise<Ops[K]['out']>;
  isSignedIn(): Promise<boolean>;
  signIn(email: string, password: string): Promise<SignInStep>;
  setNewPassword(password: string): Promise<void>;
  requestReset(email: string): Promise<void>;
  confirmReset(email: string, code: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

export const DEMO_USERS = [
  { id: 'demo-admin', label: 'Admin' },
  { id: 'demo-manager', label: 'Manager' },
  { id: 'demo-asha', label: 'Sales executive' },
];

// Amplify writes this file when the backend is deployed. Without it, the CRM runs on sample data.
const found = import.meta.glob('../../amplify_outputs.json', { import: 'default' });
const load = Object.values(found)[0];

export const backend: Promise<Backend> = load
  ? Promise.all([load(), import('./amplify')]).then(([outputs, m]) => m.createAmplifyBackend(outputs as object))
  : import('./demo').then((m) => m.createDemoBackend());

export const call: Backend['call'] = async (op, input) => (await backend).call(op, input);
