import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from './store';
import { toast } from './toastSlice';

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

export function useMe() {
  const me = useAppSelector((s) => s.auth.me);
  if (!me) throw new Error('Not signed in');
  return me;
}

/** Loads now, then again every minute while the tab is visible. */
export function useRefresh(load: () => void, deps: unknown[]) {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    latest.current();
    const t = setInterval(() => { if (document.visibilityState === 'visible') latest.current(); }, 60_000);
    return () => clearInterval(t);
  }, deps);
}

/** Runs an action with a busy flag; shows a message if it fails. Resolves to undefined on failure. */
export function useAction() {
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, done?: string): Promise<T | undefined> => {
    setBusy(true);
    try {
      const r = await fn();
      if (done) dispatch(toast(done));
      return r;
    } catch (e) {
      dispatch(toast((e as Error).message || 'Something went wrong', 'bad'));
      return undefined;
    } finally { setBusy(false); }
  }, [dispatch]);
  return { busy, run };
}

/** The value once it has stopped changing. Keeps typing smooth when each change means work. */
export function useDebounced<T>(value: T, ms = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = setTimeout(() => setSettled(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return settled;
}
