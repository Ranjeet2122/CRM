import { WRITE_OPS, type OpName, type Ops, type Role } from '../../shared/types';
import { createResilience } from './resilience';

export type SignInStep = 'DONE' | 'NEW_PASSWORD';

/** What the screens need from a backend. AWS and demo mode both implement it. */
export interface Backend {
  isDemo: boolean;
  call<K extends OpName>(op: K, input: Ops[K]['in'], retryKey?: string): Promise<Ops[K]['out']>;
  isSignedIn(): Promise<boolean>;
  signIn(email: string, password: string): Promise<SignInStep>;
  setNewPassword(password: string): Promise<void>;
  requestReset(email: string): Promise<void>;
  confirmReset(email: string, code: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

/** Made-up accounts that only exist in demo mode. Real accounts and passwords live in Amazon Cognito. */
export const DEMO_PASSWORD = 'Demo@1234';
export const DEMO_EMAIL: Record<Role, string> = { ADMIN: 'admin@example.com', MANAGER: 'manager@example.com', EXECUTIVE: 'asha@example.com' };

// Amplify writes this file when the backend is deployed. Without it, the CRM runs on sample data.
const found = import.meta.glob('../../amplify_outputs.json', { import: 'default' });
const load = Object.values(found)[0];

export const backend: Promise<Backend> = load
  ? Promise.all([load(), import('./amplify')]).then(([outputs, m]) => m.createAmplifyBackend(outputs as object))
  : import('./demo').then((m) => m.createDemoBackend());

const resilient = createResilience();

/** Every request goes through here. Changes carry a key, so a retry after a lost connection can't save twice. */
export async function call<K extends OpName>(op: K, input: Ops[K]['in']): Promise<Ops[K]['out']> {
  const b = await backend;
  const retryKey = WRITE_OPS.has(op) ? crypto.randomUUID() : undefined;
  return resilient(() => b.call(op, input, retryKey));
}
