import { useRef, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import { api, errorMessage } from '../api';
import type { Theme, User as UserType } from '../types';
import { LogoMark } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';

interface LoginPageProps {
  theme: Theme;
  onToggleTheme: () => void;
  onLogin: (user: UserType) => void;
}

const PROFILES = ['Zoya', 'Sehar'] as const;

export function LoginPage({ theme, onToggleTheme, onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const cleanUsername = username.trim();
    if (!cleanUsername || !password) {
      setError('Enter both your username and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await api<{ user: UserType }>('/api/auth/login', {
        method: 'POST',
        body: { username: cleanUsername, password },
      });
      onLogin(response.user);
    } catch (submitError) {
      setError(errorMessage(submitError));
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-top">
        <div className="brand login-brand">
          <LogoMark size={34} />
          <span className="brand-name">Cadence</span>
          <span className="brand-tag">OS</span>
        </div>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>

      <div className="login-shell">
        <section className="login-aside" aria-label="About Cadence">
          <div className="login-aside-grid" aria-hidden="true" />
          <div className="login-aside-orbit" aria-hidden="true">
            <span className="orbit-ring orbit-ring-1" />
            <span className="orbit-ring orbit-ring-2" />
            <span className="orbit-dot" />
          </div>
          <div className="login-aside-body">
            <span className="eyebrow eyebrow-on-dark">Personal operating system</span>
            <h1 className="login-headline">
              Make space for a
              <br />
              <span>well-lived day.</span>
            </h1>
            <p className="login-lead">
              Habits, plans, focus, training and the numbers behind them. One quiet place, built around your rhythm.
            </p>
          </div>
          <div className="login-pillars">
            <div className="login-pillar">
              <span className="pillar-num">01</span>
              <div>
                <strong>Plan with intention</strong>
                <p>Give every hour a clear purpose.</p>
              </div>
            </div>
            <div className="login-pillar">
              <span className="pillar-num">02</span>
              <div>
                <strong>Focus without friction</strong>
                <p>Protect your attention with a simple timer.</p>
              </div>
            </div>
            <div className="login-pillar">
              <span className="pillar-num">03</span>
              <div>
                <strong>See your patterns</strong>
                <p>Turn small daily wins into a clear picture.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="login-card" aria-label="Sign in">
          <div className="login-card-head">
            <span className="eyebrow">Welcome back</span>
            <h2>Sign in to Cadence</h2>
            <p>Pick a profile or type your username.</p>
          </div>

          <div className="profile-picker" role="group" aria-label="Profiles">
            {PROFILES.map((name) => {
              const selected = username.trim() === name;
              return (
                <button
                  key={name}
                  type="button"
                  className={`profile-chip ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => {
                    setUsername(name);
                    setError(null);
                    passwordRef.current?.focus();
                  }}
                >
                  <span className="avatar avatar-lg" aria-hidden="true">
                    {name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="profile-chip-copy">
                    <strong>{name}</strong>
                    <small>Private profile</small>
                  </span>
                  <span className="profile-chip-check" aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <div className="login-divider">
            <span>or enter manually</span>
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <label className="field">
              <span className="field-label">Username</span>
              <span className="input-wrap">
                <User size={16} className="input-icon" aria-hidden="true" />
                <input
                  ref={usernameRef}
                  type="text"
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Your username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                />
              </span>
            </label>

            <label className="field">
              <span className="field-label">Password</span>
              <span className="input-wrap">
                <Lock size={16} className="input-icon" aria-hidden="true" />
                <input
                  ref={passwordRef}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Your password"
                  autoComplete="current-password"
                  disabled={busy}
                />
                <button
                  type="button"
                  className="input-action"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            {error && (
              <div className="form-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-lg btn-block login-submit" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 size={17} className="spin" aria-hidden="true" />
                  Signing in…
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight size={17} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <p className="login-privacy">
            <ShieldCheck size={14} aria-hidden="true" />
            Each profile keeps its own private space. Nothing is shared.
          </p>
        </section>
      </div>

      <p className="login-foot">Cadence · A calmer way to run your day.</p>
    </div>
  );
}
