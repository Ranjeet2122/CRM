import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { getCurrentUser, signOut as cognitoSignOut } from 'aws-amplify/auth';
import { CONSENT_VERSION } from '../../../shared/config';
import type { Employee } from '../../../shared/types';
import { call, deviceSyncUrl, isConfigured } from '../api/client';
import Tracker from '../native/NativeTracker';

type TrackerStatus = Awaited<ReturnType<typeof Tracker.status>>;
interface Session { phase: 'loading' | 'signedOut' | 'ready'; me: Employee | null; tracker: TrackerStatus | null; error: string | null }
const initialState: Session = { phase: 'loading', me: null, tracker: null, error: null };

export const refreshTracker = createAsyncThunk('session/tracker', () => Tracker.status());

export const loadSession = createAsyncThunk('session/load', async () => {
  const signedIn = isConfigured && await getCurrentUser().then(() => true, () => false);
  if (!signedIn) return { me: null, tracker: null };
  const me = await call('me', undefined);
  let tracker = await Tracker.status();
  // Android stops the duty service after a restart. Opening the app brings it back.
  if (tracker.connected && tracker.onDuty !== me.onDuty) {
    await Tracker.setDuty(me.onDuty);
    tracker = await Tracker.status();
  } else if (tracker.connected && me.onDuty) await Tracker.setDuty(true);
  return { me, tracker };
});

/** Records consent, then links this phone to the account. */
export const connectPhone = createAsyncThunk('session/connect', async (_, { dispatch }) => {
  if (!deviceSyncUrl) throw new Error('This app was built without a sync address');
  const { model } = await Tracker.status();
  const { token } = await call('registerDevice', { model, consentVersion: CONSENT_VERSION });
  await Tracker.configure(deviceSyncUrl, token);
  Tracker.syncNow();
  await dispatch(loadSession()).unwrap();
});

export const setDuty = createAsyncThunk('session/duty', async (on: boolean) => {
  // Stop on the phone first, so location ends even if there is no internet.
  if (!on) await Tracker.setDuty(false);
  const me = await call('setDuty', { on });
  if (on) await Tracker.setDuty(true);
  return { me, tracker: await Tracker.status() };
});

export const signOut = createAsyncThunk('session/signOut', async (_, { dispatch }) => {
  await call('setDuty', { on: false }).catch(() => {});
  await Tracker.signOut();
  await cognitoSignOut();
  dispatch(cleared());
});

const slice = createSlice({
  name: 'session',
  initialState,
  reducers: { cleared: () => ({ ...initialState, phase: 'signedOut' as const }) },
  extraReducers: (b) => b
    .addCase(refreshTracker.fulfilled, (s, a) => { s.tracker = a.payload; })
    .addCase(loadSession.fulfilled, (_, { payload }) => ({ ...payload, phase: payload.me ? 'ready' : 'signedOut', error: null }))
    .addCase(loadSession.rejected, (s, { error }) => {
      s.error = error.message ?? 'Could not open the CRM';
      if (!s.me) s.phase = 'signedOut';
    })
    .addCase(setDuty.fulfilled, (s, { payload }) => { s.me = payload.me; s.tracker = payload.tracker; }),
});
export const { cleared } = slice.actions;
export default slice.reducer;
