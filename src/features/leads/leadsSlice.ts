import { createAsyncThunk, createEntityAdapter, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Lead, LeadInput, OutcomeInput } from '../../../shared/types';
import { call } from '../../api/client';
import type { RootState } from '../../app/store';

const adapter = createEntityAdapter<Lead>({ sortComparer: (a, b) => b.updatedAt.localeCompare(a.updatedAt) });

/** Reads every page. On the first visit each page is shown as soon as it arrives. */
export const fetchLeads = createAsyncThunk('leads/fetch', async (_, { dispatch, getState }) => {
  const first = !(getState() as { leads: { complete: boolean } }).leads.complete;
  const all: Lead[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: Lead[]; cursor: string | null } = await call('listLeads', { cursor });
    all.push(...page.items);
    if (first) dispatch(pageLoaded(page.items));
    cursor = page.cursor;
  } while (cursor);
  return all;
});
export const saveLead = createAsyncThunk('leads/save', (input: LeadInput) => call('saveLead', input));
export const logOutcome = createAsyncThunk('leads/outcome', (input: OutcomeInput) => call('logOutcome', input));
export const deleteLead = createAsyncThunk('leads/delete', async (id: string) => { await call('deleteLead', { id }); return id; });

type Before = Pick<Lead, 'id' | 'stage' | 'nextFollowUpAt'>;
const slice = createSlice({
  name: 'leads',
  initialState: adapter.getInitialState({
    /** Something to show. */ loaded: false, /** Every page is in. */ complete: false, error: null as string | null,
    /** Leads as they were before an unconfirmed change. */ undo: {} as Record<string, Before>,
  }),
  reducers: {
    pageLoaded: (s, a: PayloadAction<Lead[]>) => { adapter.upsertMany(s, a.payload); s.loaded = true; },
  },
  extraReducers: (b) => b
    .addCase(fetchLeads.fulfilled, (s, a) => { adapter.setAll(s, a.payload); s.loaded = s.complete = true; s.error = null; })
    .addCase(fetchLeads.rejected, (s, a) => { s.error = a.error.message ?? 'Could not load leads'; })
    .addCase(saveLead.fulfilled, (s, a) => { adapter.upsertOne(s, a.payload); })
    // The change shows at once. If saving fails, the old values come back.
    .addCase(logOutcome.pending, (s, { meta }) => {
      const old = s.entities[meta.arg.leadId];
      if (!old) return;
      const { stage, nextFollowUpAt } = meta.arg;
      s.undo[meta.requestId] = { id: old.id, stage: old.stage, nextFollowUpAt: old.nextFollowUpAt };
      if (stage) old.stage = stage;
      if (nextFollowUpAt !== undefined) old.nextFollowUpAt = nextFollowUpAt;
    })
    .addCase(logOutcome.fulfilled, (s, { payload, meta }) => { delete s.undo[meta.requestId]; adapter.upsertOne(s, payload.lead); })
    .addCase(logOutcome.rejected, (s, { meta }) => {
      const old = s.undo[meta.requestId];
      if (old && s.entities[old.id]) Object.assign(s.entities[old.id]!, old);
      delete s.undo[meta.requestId];
    })
    .addCase(deleteLead.fulfilled, (s, a) => { adapter.removeOne(s, a.payload); }),
});
export const { pageLoaded } = slice.actions;
export const leadSelectors = adapter.getSelectors((s: RootState) => s.leads);
export default slice.reducer;
