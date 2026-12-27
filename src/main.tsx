import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router/dom';
import { useAppDispatch, useAppSelector } from './app/hooks';
import { router } from './app/router';
import { store } from './app/store';
import { Spinner, Toasts } from './components/ui';
import { loadSession } from './features/auth/authSlice';
import { LoginPage } from './features/auth/LoginPage';
import './index.css';

function App() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((s) => s.auth.status);
  useEffect(() => { dispatch(loadSession()); }, [dispatch]);
  if (status === 'loading') return <div className="grid min-h-dvh place-items-center"><Spinner label="Opening CRM" /></div>;
  return <>{status === 'signedIn' ? <RouterProvider router={router} /> : <LoginPage />}<Toasts /></>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><Provider store={store}><App /></Provider></StrictMode>,
);
