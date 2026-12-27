import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { dayOf } from '../../../shared/time';
import type { Call, Lead, LeadInput, OutcomeInput } from '../../../shared/types';
import { call } from '../api/client';
import { cleared } from './sessionSlice';

/** Everything the executive works with today: their leads and today's calls. */
export const loadWork = createAsyncThunk('work/load', async () => {
  const today = dayOf(Date.now());
  const leads: Lead[] = [];
  const getLeads = async () => {
    let cursor: string | null = null;
    do {
      const page: { items: Lead[]; cursor: string | null } = await call('listLeads', { cursor });
      leads.push(...page.items);
      cursor = page.cursor;
    } while (cursor);
  };
  const [calls] = await Promise.all([call('listCalls', { from: today, to: today }), getLeads()]);
  return { leads, calls };
});
export const saveLead = createAsyncThunk('work/saveLead', (i: LeadInput) => call('saveLead', i));
export const logOutcome = createAsyncThunk('work/outcome', (i: OutcomeInput) => call('logOutcome', i));

interface Work { leads: Lead[]; calls: Call[]; loaded: boolean; loading: boolean; error: string | null }
const initialState: Work = { leads: [], calls: [], loaded: false, loading: false, error: null };
const upsert = (s: Work, lead: Lead) => {
  const i = s.leads.findIndex((l) => l.id === lead.id);
  if (i >= 0) s.leads[i] = lead; else s.leads.unshift(lead);
};

const slice = createSlice({
  name: 'work',
  initialState,
  reducers: {},
  extraReducers: (b) => b
    .addCase(cleared, () => initialState)
    .addCase(loadWork.pending, (s) => { s.loading = true; })
    .addCase(loadWork.fulfilled, (_, { payload }) => ({ ...payload, loaded: true, loading: false, error: null }))
    .addCase(loadWork.rejected, (s, { error }) => { s.loading = false; s.error = error.message ?? 'Could not load your leads'; })
    .addCase(saveLead.fulfilled, (s, { payload }) => upsert(s, payload))
    .addCase(logOutcome.fulfilled, (s, { payload }) => {
      upsert(s, payload.lead);
      if (payload.call) s.calls = s.calls.map((c) => (c.id === payload.call!.id ? payload.call! : c));
    }),
});
export default slice.reducer;
