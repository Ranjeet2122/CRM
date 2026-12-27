import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword, confirmSignIn, getCurrentUser, resetPassword, signIn, signOut,
} from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/api';
import type { Backend } from './client';

const RPC = /* GraphQL */ `mutation Rpc($op: String!, $input: AWSJSON) { rpc(op: $op, input: $input) }`;

function friendly(e: unknown): Error {
  const err = e as Error;
  const messages: Record<string, string> = {
    NotAuthorizedException: 'Wrong email or password',
    UserNotFoundException: 'Wrong email or password',
    CodeMismatchException: 'That code is not right. Check the email and try again.',
    ExpiredCodeException: 'That code has expired. Ask for a new one.',
    LimitExceededException: 'Too many attempts. Wait a few minutes and try again.',
    NetworkError: 'No internet connection',
  };
  return new Error(messages[err.name] ?? err.message ?? 'Something went wrong');
}
const guard = async <T>(p: Promise<T>) => p.catch((e) => { throw friendly(e); });

export function createAmplifyBackend(outputs: object): Backend {
  Amplify.configure(outputs as Parameters<typeof Amplify.configure>[0]);
  const client = generateClient();
  return {
    isDemo: false,
    async call(op, input) {
      let out: unknown;
      try {
        const r = await client.graphql({ query: RPC, variables: { op, input: JSON.stringify(input ?? null) } }) as { data: { rpc: unknown } };
        out = r.data.rpc;
      } catch (e) {
        const g = e as { errors?: { message: string }[] };
        throw new Error(g.errors?.[0]?.message ?? friendly(e).message);
      }
      while (typeof out === 'string') out = JSON.parse(out);
      const res = out as { ok: boolean; data: never; error?: string };
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    isSignedIn: () => getCurrentUser().then(() => true, () => false),
    async signIn(email, password) {
      const { nextStep } = await guard(signIn({ username: email, password }));
      if (nextStep.signInStep === 'DONE') return 'DONE';
      if (nextStep.signInStep === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') return 'NEW_PASSWORD';
      throw new Error('Reset your password to continue');
    },
    async setNewPassword(password) { await guard(confirmSignIn({ challengeResponse: password })); },
    async requestReset(email) { await guard(resetPassword({ username: email })); },
    async confirmReset(email, confirmationCode, newPassword) {
      await guard(confirmResetPassword({ username: email, confirmationCode, newPassword }));
    },
    async signOut() { await signOut(); },
  };
}
