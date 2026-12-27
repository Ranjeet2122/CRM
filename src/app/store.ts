import { combineReducers, configureStore } from '@reduxjs/toolkit';
import auth, { signedOut } from '../features/auth/authSlice';
import calls from '../features/calls/callsSlice';
import leads from '../features/leads/leadsSlice';
import team from '../features/team/teamSlice';
import toasts from './toastSlice';

const reducer = combineReducers({ auth, leads, calls, team, toasts });

export const store = configureStore({
  // Signing out clears everything, so the next person on this computer sees nothing.
  reducer: (state: ReturnType<typeof reducer> | undefined, action) =>
    reducer(signedOut.match(action) ? undefined : state, action),
});
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
