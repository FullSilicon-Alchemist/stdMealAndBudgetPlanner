import { useState } from 'react';
import { api, ApiError } from '../api.js';
import { FieldError, StateBanner, StatusBadge } from './ui/Primitives.jsx';

const DEMO_ACCOUNTS = [
  {
    label: 'Haroon (Student)',
    email: 'mharoonabid@example.com',
    password: 'Student#2026',
    role: 'student',
    note: '10 sample meals · Rs 1,570 / Rs 2,000',
  },
  {
    label: 'MH Butt (Student)',
    email: 'mhbutt@example.com',
    password: 'Hostel#2026',
    role: 'student',
    note: 'Over-budget example + 1 pending idea',
  },
  {
    label: 'Hostel Admin',
    email: 'admin@example.com',
    password: 'Admin#2026',
    role: 'admin',
    note: 'Moderation queue & user overview',
  },
];

export function AuthView({ notice, onDismissNotice, onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setFields({});
  };

  const applyDemo = (acct) => {
    setMode('login');
    setEmail(acct.email);
    setPassword(acct.password);
    setError('');
    setFields({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});
    try {
      const data =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ displayName, email, password });
      onAuthenticated(data.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFields(err.fields || {});
      } else {
        setError('Could not complete the request. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell">
      <section className="auth-card" aria-labelledby="auth-card-title">
        <div className="segmented-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'seg-tab active' : 'seg-tab'}
            onClick={() => switchMode('login')}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={mode === 'register' ? 'seg-tab active' : 'seg-tab'}
            onClick={() => switchMode('register')}
          >
            Sign up
          </button>
        </div>

        <h2 id="auth-card-title" className="auth-card-title">
          {mode === 'login' ? 'Sign in' : 'Create account'}
        </h2>

        {notice && (
          <StateBanner tone={notice.tone} message={notice.message} onDismiss={onDismissNotice} />
        )}
        {error && <StateBanner tone="error" message={error} />}

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Full name</label>
              <input
                id="auth-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Muhammad Haroon Abid"
                autoComplete="name"
                maxLength={40}
                required
                aria-invalid={Boolean(fields.displayName)}
                aria-describedby={fields.displayName ? 'err-displayName' : undefined}
              />
              <FieldError id="err-displayName" message={fields.displayName} />
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-email">Email address</label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mharoonabid@example.com"
              autoComplete="username"
              maxLength={120}
              required
              aria-invalid={Boolean(fields.email)}
              aria-describedby={fields.email ? 'err-email' : undefined}
            />
            <FieldError id="err-email" message={fields.email} />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <div className="password-wrap">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 8 chars, 1 letter & 1 number' : 'Enter password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                maxLength={72}
                required
                aria-invalid={Boolean(fields.password)}
                aria-describedby={fields.password ? 'err-password' : 'help-password'}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {mode === 'register' && !fields.password && (
              <p id="help-password" className="field-help">
                8 to 72 characters with at least one letter and one number.
              </p>
            )}
            <FieldError id="err-password" message={fields.password} />
          </div>

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy
              ? mode === 'login'
                ? 'Signing in…'
                : 'Creating account…'
              : mode === 'login'
                ? 'Sign in'
                : 'Sign up'}
          </button>
        </form>
      </section>

      <section className="demo-panel" aria-labelledby="demo-heading">
        <div className="demo-panel-header">
          <h2 id="demo-heading" className="demo-panel-title">
            Quick Demo Accounts
          </h2>
          <p className="demo-panel-hint">Click any account to auto-fill sign in</p>
        </div>

        <div className="demo-account-list">
          {DEMO_ACCOUNTS.map((acct) => (
            <button
              key={acct.email}
              type="button"
              className="demo-account-btn"
              onClick={() => applyDemo(acct)}
            >
              <div className="demo-account-top">
                <strong>{acct.label}</strong>
                <StatusBadge status={acct.role} />
              </div>
              <span className="demo-account-email">{acct.email}</span>
              <span className="demo-account-note">{acct.note}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
