import React, { useState } from 'react';
import { api, saveSession } from './api.js';
import logoUrl from '../../public/logo.svg';

export default function LoginPage({ theme, onToggleTheme, onLogin, notify }) {
  const [role, setRole] = useState('user');
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', adminCode: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const isSignup = mode === 'signup';

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setMessage('');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!form.email.trim() || !form.password) {
      setError('Enter your email and password.');
      return;
    }
    if (isSignup && form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      if (isSignup) {
        await api('/auth/register', {
          method: 'POST',
          body: {
            name: form.name,
            email: form.email,
            password: form.password,
            role,
            adminCode: form.adminCode,
          },
        });
        setMode('signin');
        setMessage('Account created. Please sign in.');
        return;
      }

      const result = await api('/auth/login', {
        method: 'POST',
        body: { email: form.email, password: form.password, role },
      });
      const session = { ...result.user, token: result.token };
      saveSession(session);
      onLogin(session);
      notify(`Welcome, ${result.user.name}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <header className="login-topbar">
        <a className="brand-link" href="/">
          <img className="brand-logo" src={logoUrl} alt="" />
          <span className="brand-name">ParkEase</span>
        </a>
        <button className="theme-toggle" type="button" onClick={onToggleTheme}>
          {theme === 'dark' ? '☀ Light' : '☾ Dark'}
        </button>
      </header>

      <section className="login-card">
        <p className="eyebrow">PARKEASE PARKING</p>
        <h1>Welcome back</h1>
        <p className="muted">Sign in to manage your parking reservation.</p>

        <div className="role-picker" aria-label="Account type">
          <button type="button" className={role === 'user' ? 'selected' : ''} onClick={() => setRole('user')}>Driver</button>
          <button type="button" className={role === 'admin' ? 'selected' : ''} onClick={() => setRole('admin')}>Admin</button>
        </div>

        <div className="auth-tabs">
          <button type="button" className={!isSignup ? 'active' : ''} onClick={() => switchMode('signin')}>Sign in</button>
          <button type="button" className={isSignup ? 'active' : ''} onClick={() => switchMode('signup')}>Create account</button>
        </div>

        <form className="stack-form" onSubmit={submit}>
          {isSignup && (
            <label>
              Full name
              <input name="name" autoComplete="name" value={form.name} onChange={update} required maxLength={80} />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="email" value={form.email} onChange={update} required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} value={form.password} onChange={update} required minLength={isSignup ? 6 : undefined} />
          </label>
          {isSignup && (
            <>
              <label>
                Confirm password
                <input name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={update} required />
              </label>
              {role === 'admin' && (
                <label>
                  Admin access code
                  <input name="adminCode" type="password" value={form.adminCode} onChange={update} required />
                </label>
              )}
            </>
          )}
          {error && <p className="form-message form-error" role="alert">{error}</p>}
          {message && <p className="form-message form-success" role="status">{message}</p>}
          <button className="primary-button full-width" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : isSignup ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="login-footnote">Payment in this preview is a simulation only. No real charge is made.</p>
      </section>
    </main>
  );
}
