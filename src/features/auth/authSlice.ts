import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { Employee } from '../../../shared/types';
import { backend, call } from '../../api/client';

interface AuthState { status: 'loading' | 'signedOut' | 'signedIn'; me: Employee | null; error: string | null; isDemo: boolean }
const initialState: AuthState = { status: 'loading', me: null, error: null, isDemo: false };

export const loadSession = createAsyncThunk('auth/load', async () => {
  const b = await backend;
  return { isDemo: b.isDemo, me: (await b.isSignedIn()) ? await call('me', undefined) : null };
});
export const signOut = createAsyncThunk('auth/signOut', async (_, { dispatch }) => {
  await (await backend).signOut();
  dispatch(signedOut());
  dispatch(loadSession());
});

const slice = createSlice({
  name: 'auth',
  initialState,
  reducers: { signedOut: () => initialState },
  extraReducers: (b) => b
    .addCase(loadSession.fulfilled, (_, { payload }) => ({ ...payload, error: null, status: payload.me ? 'signedIn' : 'signedOut' }))
    .addCase(loadSession.rejected, (s, { error }) => ({ ...s, status: 'signedOut', me: null, error: error.message ?? 'Could not sign in' })),
});
export const { signedOut } = slice.actions;
export default slice.reducer;
