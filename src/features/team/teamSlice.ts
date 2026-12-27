import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { Employee, Ops } from '../../../shared/types';
import { call } from '../../api/client';

export const fetchTeam = createAsyncThunk('team/fetch', () => call('listEmployees', undefined));
export const createEmployee = createAsyncThunk('team/create', (i: Ops['createEmployee']['in']) => call('createEmployee', i));
export const updateEmployee = createAsyncThunk('team/update', (i: Ops['updateEmployee']['in']) => call('updateEmployee', i));

const slice = createSlice({
  name: 'team',
  initialState: { items: [] as Employee[], loaded: false },
  reducers: {},
  extraReducers: (b) => b
    .addCase(fetchTeam.fulfilled, (s, a) => { s.items = a.payload; s.loaded = true; })
    .addCase(createEmployee.fulfilled, (s, a) => { s.items.push(a.payload); })
    .addCase(updateEmployee.fulfilled, (s, a) => { s.items = s.items.map((e) => (e.id === a.payload.id ? a.payload : e)); }),
});
export default slice.reducer;
