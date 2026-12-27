import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { ROLE_LABEL, type Employee, type Role } from '../../../shared/types';
import { backend, call } from '../../api/client';

interface AuthState { status: 'loading' | 'signedOut' | 'signedIn'; me: Employee | null; error: string | null; wrongRole: boolean; isDemo: boolean }
const initialState: AuthState = { status: 'loading', me: null, error: null, wrongRole: false, isDemo: false };

export const loadSession = createAsyncThunk('auth/load', async (as: Role | undefined) => {
  const b = await backend;
  const me = (await b.isSignedIn()) ? await call('me', undefined) : null;
  // What a person may see is decided by the role on the server. This only keeps each sign-in for its own people.
  if (me && as && me.role !== as) {
    await b.signOut();
    throw Object.assign(new Error(`This account can't use the ${ROLE_LABEL[as].toLowerCase()} sign-in. Choose ${ROLE_LABEL[me.role]} instead.`), { code: 'WRONG_ROLE' });
  }
  return { isDemo: b.isDemo, me };
});
export const signOut = createAsyncThunk('auth/signOut', async (_, { dispatch }) => {
  await (await backend).signOut();
  dispatch(signedOut());
  dispatch(loadSession(undefined));
});

const slice = createSlice({
  name: 'auth',
  initialState,
  reducers: { signedOut: () => initialState, clearError: (s) => { s.error = null; } },
  extraReducers: (b) => b
    .addCase(loadSession.fulfilled, (_, { payload }) => ({ ...payload, error: null, wrongRole: false, status: payload.me ? 'signedIn' : 'signedOut' }))
    .addCase(loadSession.rejected, (s, { error }) => ({ ...s, status: 'signedOut', me: null, error: error.message ?? 'Could not sign in', wrongRole: error.code === 'WRONG_ROLE' })),
});
export const { signedOut, clearError } = slice.actions;
export default slice.reducer;
