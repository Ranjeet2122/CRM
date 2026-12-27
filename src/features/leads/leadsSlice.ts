import { createAsyncThunk, createEntityAdapter, createSlice } from '@reduxjs/toolkit';
import type { Lead, LeadInput, OutcomeInput } from '../../../shared/types';
import { call } from '../../api/client';
import type { RootState } from '../../app/store';

const adapter = createEntityAdapter<Lead>({ sortComparer: (a, b) => b.updatedAt.localeCompare(a.updatedAt) });

export const fetchLeads = createAsyncThunk('leads/fetch', async () => {
  const all: Lead[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: Lead[]; cursor: string | null } = await call('listLeads', { cursor });
    all.push(...page.items);
    cursor = page.cursor;
  } while (cursor);
  return all;
});
export const saveLead = createAsyncThunk('leads/save', (input: LeadInput) => call('saveLead', input));
export const logOutcome = createAsyncThunk('leads/outcome', (input: OutcomeInput) => call('logOutcome', input));
export const deleteLead = createAsyncThunk('leads/delete', async (id: string) => { await call('deleteLead', { id }); return id; });

const slice = createSlice({
  name: 'leads',
  initialState: adapter.getInitialState({ loaded: false, error: null as string | null }),
  reducers: {},
  extraReducers: (b) => b
    .addCase(fetchLeads.fulfilled, (s, a) => { adapter.setAll(s, a.payload); s.loaded = true; s.error = null; })
    .addCase(fetchLeads.rejected, (s, a) => { s.error = a.error.message ?? 'Could not load leads'; })
    .addCase(saveLead.fulfilled, (s, a) => { adapter.upsertOne(s, a.payload); })
    .addCase(logOutcome.fulfilled, (s, a) => { adapter.upsertOne(s, a.payload.lead); })
    .addCase(deleteLead.fulfilled, (s, a) => { adapter.removeOne(s, a.payload); }),
});
export const leadSelectors = adapter.getSelectors((s: RootState) => s.leads);
export default slice.reducer;
