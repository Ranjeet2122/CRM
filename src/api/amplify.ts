import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword, confirmSignIn, getCurrentUser, resetPassword, signIn, signOut,
} from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/api';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';
import { CookieStorage } from 'aws-amplify/utils';
import type { Backend } from './client';
import { ApiDownError } from './resilience';

const RPC = /* GraphQL */ `mutation Rpc($op: String!, $input: AWSJSON, $key: String) { rpc(op: $op, input: $input, key: $key) }`;
const TIMEOUT_MS = 20_000;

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
  // Sign-in is kept in cookies that only travel over HTTPS and never to another site.
  cognitoUserPoolsTokenProvider.setKeyValueStorage(new CookieStorage({ path: '/', expires: 30, sameSite: 'strict', secure: location.protocol === 'https:' }));
  const client = generateClient();
  return {
    isDemo: false,
    async call(op, input, retryKey) {
      let out: unknown;
      const request = client.graphql({ query: RPC, variables: { op, input: JSON.stringify(input ?? null), key: retryKey } }) as Promise<{ data: { rpc: unknown } }>;
      let late = false;
      const timer = setTimeout(() => { late = true; client.cancel(request as never, 'timeout'); }, TIMEOUT_MS);
      try { out = (await request).data.rpc; } catch (e) {
        if (late) throw new ApiDownError('The CRM took too long to answer. Try again.');
        const g = e as Error & { errors?: { message: string; errorType?: string }[] };
        const first = g.errors?.[0];
        if (g.name === 'NetworkError' || /network/i.test(first?.message ?? g.message ?? '')) throw new ApiDownError('No internet connection');
        if (/Lambda|ExecutionTimeout|Internal/i.test(first?.errorType ?? '')) throw new ApiDownError('The CRM had a problem. Try again.');
        throw new Error(first?.message ?? friendly(e).message);
      } finally { clearTimeout(timer); }
      while (typeof out === 'string') out = JSON.parse(out);
      const res = out as { ok: boolean; data: never; error?: string; code?: string };
      if (res.ok) return res.data;
      if (['INTERNAL', 'UNAVAILABLE', 'BUSY'].includes(res.code ?? '')) throw new ApiDownError(res.error ?? 'Something went wrong');
      throw new Error(res.error);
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
