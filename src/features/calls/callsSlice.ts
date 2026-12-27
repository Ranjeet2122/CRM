import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { addDays, dayOf } from '../../../shared/time';
import type { Call } from '../../../shared/types';
import { call } from '../../api/client';
import { logOutcome } from '../leads/leadsSlice';

export interface Range { from: string; to: string }
interface Saved { items: Call[]; at: number }

const FULL_RELOAD_MS = 10 * 60_000;
const KEEP_RANGES = 4;
const name = (r: Range) => `${r.from}/${r.to}`;

async function loadAll(range: Range) {
  const items: Call[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: Call[]; cursor: string | null } = await call('listCallsPage', { ...range, cursor });
    items.push(...page.items);
    cursor = page.cursor;
  } while (cursor);
  return items;
}

/**
 * Loads a period a week at a time, weeks in parallel. Once a period is on screen, the minute-by-minute
 * refresh only asks for today, and everything again every ten minutes.
 */
export const fetchCalls = createAsyncThunk('calls/fetch', async ({ from, to }: Range, { getState }) => {
  const today = dayOf(Date.now());
  const saved = (getState() as { calls: { saved: Record<string, Saved> } }).calls.saved[name({ from, to })];
  if (saved && to === today && from < to && Date.now() - saved.at < FULL_RELOAD_MS) {
    return { at: saved.at, items: [...await loadAll({ from: today, to: today }), ...saved.items.filter((c) => c.day !== today)] };
  }
  const weeks: Range[] = [];
  for (let end = to; end >= from; end = addDays(end, -7)) {
    const start = addDays(end, -6);
    weeks.push({ from: start < from ? from : start, to: end });
  }
  return { at: Date.now(), items: (await Promise.all(weeks.map(loadAll))).flat() };
});

const initialState = {
  items: [] as Call[], range: '', wanted: '', error: null as string | null,
  /** Periods already loaded, so switching back to one is instant. */
  saved: {} as Record<string, Saved>,
  /** Calls as they were before an unconfirmed change. */
  undo: {} as Record<string, Call>,
};
function replace(s: typeof initialState, row: Call) {
  for (const list of [s.items, ...Object.values(s.saved).map((x) => x.items)]) {
    const i = list.findIndex((c) => c.id === row.id);
    if (i >= 0) list[i] = row;
  }
}

const slice = createSlice({
  name: 'calls',
  initialState,
  reducers: {},
  extraReducers: (b) => b
    .addCase(fetchCalls.pending, (s, { meta }) => {
      s.wanted = meta.requestId;
      const saved = s.saved[name(meta.arg)];
      if (saved) { s.items = saved.items; s.range = name(meta.arg); }
    })
    .addCase(fetchCalls.fulfilled, (s, { payload, meta }) => {
      if (s.wanted !== meta.requestId) return; // a newer request is on its way
      const key = name(meta.arg);
      s.items = payload.items;
      s.range = key;
      s.error = null;
      s.saved[key] = payload;
      const extra = Object.keys(s.saved).filter((k) => k !== key).slice(0, -KEEP_RANGES);
      for (const k of extra) delete s.saved[k];
    })
    .addCase(fetchCalls.rejected, (s, { error, meta }) => {
      if (s.wanted === meta.requestId) s.error = error.message ?? 'Could not load calls';
    })
    // The change shows at once. If saving fails, the old row comes back.
    .addCase(logOutcome.pending, (s, { meta }) => {
      const old = s.items.find((c) => c.id === meta.arg.callId);
      if (!old) return;
      s.undo[meta.requestId] = { ...old };
      replace(s, { ...old, disposition: meta.arg.disposition ?? old.disposition, note: meta.arg.note || old.note });
    })
    .addCase(logOutcome.fulfilled, (s, { payload, meta }) => {
      delete s.undo[meta.requestId];
      if (payload.call) replace(s, payload.call);
    })
    .addCase(logOutcome.rejected, (s, { meta }) => {
      const old = s.undo[meta.requestId];
      if (old) replace(s, old);
      delete s.undo[meta.requestId];
    }),
});
export default slice.reducer;
