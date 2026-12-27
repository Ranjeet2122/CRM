import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router/dom';
import { useAppDispatch, useAppSelector } from './app/hooks';
import { router } from './app/router';
import { store } from './app/store';
import { Skeleton, Toasts } from './components/ui';
import { loadSession } from './features/auth/authSlice';
import { LoginPage } from './features/auth/LoginPage';
import './index.css';

function App() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((s) => s.auth.status);
  useEffect(() => { dispatch(loadSession(undefined)); }, [dispatch]);
  if (status === 'loading') return <div role="status" aria-label="Opening CRM" className="p-4 lg:pl-70"><Skeleton className="h-100 w-full rounded-3xl" /></div>;
  return <>{status === 'signedIn' ? <RouterProvider router={router} /> : <LoginPage />}<Toasts /></>;
}

// After a deploy, an open tab may ask for files that are gone. One reload brings the new version.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('reloaded') ?? 0);
  if (Date.now() - last > 60_000) { sessionStorage.setItem('reloaded', String(Date.now())); location.reload(); }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode><Provider store={store}><App /></Provider></StrictMode>,
);
