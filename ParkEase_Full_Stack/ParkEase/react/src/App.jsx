import React, { useCallback, useEffect, useState } from 'react';
import { clearSession, getSession } from './api.js';
import { Header, Toast } from './Shared.jsx';
import AdminPage from './AdminPage.jsx';
import DriverPage from './DriverPage.jsx';
import LoginPage from './LoginPage.jsx';
import PaymentFlow from './PaymentFlow.jsx';

function routeFromHash() {
  return window.location.hash.slice(1) || '';
}

export default function App() {
  const [session, setSession] = useState(getSession);
  const [route, setRoute] = useState(routeFromHash);
  const [theme, setTheme] = useState(() => localStorage.getItem('parkease-theme') || 'dark');
  const [toast, setToast] = useState(null);
  const [now, setNow] = useState(Date.now());

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const navigate = useCallback((path) => {
    setRoute(path);
    if (window.location.hash !== `#${path}`) window.location.hash = path;
  }, []);

  useEffect(() => {
    const handleHash = () => setRoute(routeFromHash());
    const handleUnauthorized = () => setSession(null);
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('parkease:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('parkease:unauthorized', handleUnauthorized);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('parkease-theme', theme);
  }, [theme]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const targetRoute = route || (session?.role === 'admin' ? '/admin' : '/parking');

  useEffect(() => {
    if (!session && targetRoute !== '/login') navigate('/login');
    else if (session?.role === 'admin' && targetRoute === '/parking') navigate('/admin');
    else if (session?.role === 'user' && targetRoute === '/admin') navigate('/parking');
    else if (session && targetRoute === '/login') navigate(session.role === 'admin' ? '/admin' : '/parking');
  }, [session, targetRoute, navigate]);

  function signOut() {
    clearSession();
    setSession(null);
    navigate('/login');
    notify('You have signed out.');
  }

  function toggleTheme() {
    setTheme((current) => current === 'dark' ? 'light' : 'dark');
  }

  if (!session || targetRoute === '/login') {
    return (
      <>
        <LoginPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogin={(nextSession) => {
            setSession(nextSession);
            navigate(nextSession.role === 'admin' ? '/admin' : '/parking');
          }}
          notify={notify}
        />
        <Toast toast={toast} onDismiss={dismissToast} />
      </>
    );
  }

  const header = (
    <Header
      session={session}
      theme={theme}
      onToggleTheme={toggleTheme}
      onSignOut={signOut}
      onNavigate={() => navigate(session.role === 'admin' ? '/admin' : '/parking')}
    />
  );

  let page;
  if (targetRoute.startsWith('/payment/')) {
    page = <PaymentFlow route={targetRoute} session={session} now={now} navigate={navigate} notify={notify} />;
  } else if (session.role === 'admin') {
    page = <AdminPage session={session} now={now} notify={notify} />;
  } else {
    page = <DriverPage session={session} now={now} navigate={navigate} notify={notify} />;
  }

  return (
    <>
      {header}
      {page}
      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
