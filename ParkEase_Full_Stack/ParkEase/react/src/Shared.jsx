import React, { useEffect, useState } from 'react';
import { fetchVehiclePhotoUrl } from './api.js';
import { formatCountdown } from './helpers.js';
import logoUrl from '../../public/logo.svg';

export function Header({ session, theme, onToggleTheme, onSignOut, onNavigate }) {
  return (
    <header className="app-topbar">
      <a className="brand-link" href="/" aria-label="ParkEase home">
        <img className="brand-logo" src={logoUrl} alt="" />
        <span className="brand-name">ParkEase</span>
      </a>
      <div className="topbar-actions">
        {session && (
          <>
            <span className="topbar-role">
              Signed in as <strong>{session.name}</strong>
            </span>
            <button className="text-button" type="button" onClick={onNavigate}>Dashboard</button>
            <button className="text-button" type="button" onClick={onSignOut}>Sign out</button>
          </>
        )}
        <button className="theme-toggle" type="button" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
          {theme === 'dark' ? '☀ Light' : '☾ Dark'}
        </button>
      </div>
    </header>
  );
}

export function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(onDismiss, 3500);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;
  return (
    <div className={`toast toast-${toast.type || 'success'}`} role="status" aria-live="polite">
      <span>{toast.message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={onDismiss}>×</button>
    </div>
  );
}

export function Countdown({ endTime, now }) {
  const remaining = endTime - now;
  return (
    <span className={`countdown${remaining <= 5 * 60 * 1000 ? ' countdown-soon' : ''}`} aria-label={`Time remaining: ${formatCountdown(endTime, now)}`}>
      {formatCountdown(endTime, now)}
    </span>
  );
}

export function ProtectedPhoto({ bookingId, className = '' }) {
  const [url, setUrl] = useState('');
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    fetchVehiclePhotoUrl(bookingId)
      .then((result) => {
        objectUrl = result;
        if (active) setUrl(result);
        else URL.revokeObjectURL(result);
      })
      .catch(() => {
        if (active) setUnavailable(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bookingId]);

  if (unavailable) return <span className="photo-missing">Photo unavailable</span>;
  if (!url) return <span className="photo-loading">Loading photo…</span>;
  return (
    <a className={`photo-link ${className}`} href={url} target="_blank" rel="noopener noreferrer">
      <img src={url} alt="Uploaded vehicle" />
    </a>
  );
}

export function formatDateTime(time) {
  return time ? new Date(time).toLocaleString() : '—';
}
