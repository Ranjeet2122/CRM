import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { addDays } from '../../../shared/time';
import type { Call } from '../../../shared/types';
import { call } from '../../api/client';
import { logOutcome } from '../leads/leadsSlice';

export interface Range { from: string; to: string }

/** The API answers a week at a time, so longer ranges are loaded in parallel pieces. */
export const fetchCalls = createAsyncThunk('calls/fetch', async ({ from, to }: Range) => {
  const weeks: Range[] = [];
  for (let end = to; end >= from; end = addDays(end, -7)) {
    const start = addDays(end, -6);
    weeks.push({ from: start < from ? from : start, to: end });
  }
  return (await Promise.all(weeks.map((w) => call('listCalls', w)))).flat();
});

const slice = createSlice({
  name: 'calls',
  initialState: { items: [] as Call[], range: '', wanted: '', error: null as string | null },
  reducers: {},
  extraReducers: (b) => b
    .addCase(fetchCalls.pending, (s, { meta }) => { s.wanted = meta.requestId; })
    .addCase(fetchCalls.fulfilled, (s, { payload, meta }) => {
      if (s.wanted !== meta.requestId) return; // a newer request is on its way
      s.items = payload;
      s.range = `${meta.arg.from}/${meta.arg.to}`;
      s.error = null;
    })
    .addCase(fetchCalls.rejected, (s, { error, meta }) => {
      if (s.wanted === meta.requestId) s.error = error.message ?? 'Could not load calls';
    })
    .addCase(logOutcome.fulfilled, (s, { payload }) => {
      const i = s.items.findIndex((c) => c.id === payload.call?.id);
      if (i >= 0) s.items[i] = payload.call!;
    }),
});
export default slice.reducer;
