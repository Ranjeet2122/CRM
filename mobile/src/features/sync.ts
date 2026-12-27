import { createAsyncThunk } from '@reduxjs/toolkit';
import Tracker from '../native/NativeTracker';
import { refreshTracker } from './sessionSlice';
import { loadWork } from './workSlice';

/** Sends new calls from the phone, then reloads, so a call shows up right after it ends. */
export const syncAndLoad = createAsyncThunk('sync', async (_, { dispatch }) => {
  await Tracker.syncNow();
  await Promise.all([dispatch(loadWork()), dispatch(refreshTracker())]);
});
