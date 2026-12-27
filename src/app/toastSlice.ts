import { createSlice, nanoid, type PayloadAction } from '@reduxjs/toolkit';

export interface Toast { id: string; text: string; tone: 'good' | 'bad' }

const slice = createSlice({
  name: 'toasts',
  initialState: [] as Toast[],
  reducers: {
    toast: {
      prepare: (text: string, tone: Toast['tone'] = 'good') => ({ payload: { id: nanoid(), text, tone } }),
      reducer: (s, a: PayloadAction<Toast>) => [...s.slice(-2), a.payload],
    },
    dismissed: (s, a: PayloadAction<string>) => s.filter((t) => t.id !== a.payload),
  },
});
export const { toast, dismissed } = slice.actions;
export default slice.reducer;
