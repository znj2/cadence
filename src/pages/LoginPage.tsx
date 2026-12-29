import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import type { PublicConfig, Theme, User as UserType } from '../types';
import { LogoMark } from '../components/Logo';
import { ThemeSelector } from '../components/ThemeSelector';
import { WAITLIST_URL } from '../lib/landing';
import { LandingPage } from './LandingPage';

interface LoginPageProps {
  theme: Theme;
  config: PublicConfig | null;
  onThemeChange: (theme: Theme) => void;
  onLogin: (user: UserType) => void;
}

type AuthMode = 'landing' | 'signin' | 'signup';

const EMAIL_HINT = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function FormError({ message }: { message: string }) {
  return (
    <div className="form-error" role="alert">
      <AlertCircle size={15} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete,
  disabled,
  inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  disabled: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const [show, setShow] = useState(false);
  return (
    <span className="input-wrap">
      <Lock size={16} className="input-icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
      />
      <button
        type="button"
        className="input-action"
        onClick={() => setShow((current) => !current)}
        aria-label={show ? 'Hide password' : 'Show password'}
        tabIndex={-1}
        disabled={disabled}
      >
        {show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
      </button>
    </span>
  );
}

export function LoginPage({ theme, config, onThemeChange, onLogin }: LoginPageProps) {
  const [mode, setMode] = useState<AuthMode>('landing');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const waitlistMode = config ? config.waitlistMode : true;
  const waitlistUrl = config?.waitlistUrl || WAITLIST_URL;

  useEffect(() => {
    if (mode === 'signup') nameRef.current?.focus();
    else if (mode === 'signin') emailRef.current?.focus();
  }, [mode]);

  function go(next: AuthMode) {
    if (busy) return;
    setMode(next);
    setError(null);
    setPassword('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || mode === 'landing') return;
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_HINT.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password.trim()) {
      setError(mode === 'signup' ? 'Choose a password with at least 8 characters.' : 'Enter your password.');
      return;
    }
    if (mode === 'signup' && password.trim().length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response =
        mode === 'signup'
          ? await api<{ user: UserType }>('/api/auth/signup', {
              method: 'POST',
              body: { name: name.trim(), email: cleanEmail, password },
            })
          : await api<{ user: UserType }>('/api/auth/login', {
              method: 'POST',
              body: { email: cleanEmail, password },
            });
      onLogin(response.user);
    } catch (submitError) {
      setError(errorMessage(submitError));
      setBusy(false);
    }
  }

  if (mode === 'landing') {
    return (
      <LandingPage
        config={config}
        onSignIn={() => go('signin')}
        onSignUp={() => go('signup')}
      />
    );
  }

  const cardLabel = mode === 'signup' ? 'Create your account' : waitlistMode ? 'Owner login' : 'Sign in';

  return (
    <div className="login-page">
      <div className="login-top">
        <div className="brand login-brand">
          <LogoMark size={34} />
          <span className="brand-name">Cindell</span>
          <span className="brand-tag">OS</span>
        </div>
        <ThemeSelector theme={theme} onChange={onThemeChange} />
      </div>

      <div className="login-shell">
        <section className="login-aside" aria-label="About Cindell">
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

        <section className="login-card" aria-label={cardLabel}>
          {mode === 'signup' && (
            <>
              <div className="login-card-head">
                <span className="eyebrow">Free for 7 days</span>
                <h2>Create your account</h2>
                <p>Full access for 7 days, then pick a plan. No card needed to start.</p>
              </div>
              <form className="login-form auth-form" onSubmit={handleSubmit} noValidate>
                <label className="field">
                  <span className="field-label">
                    Name <span className="field-optional">Optional</span>
                  </span>
                  <span className="input-wrap">
                    <UserIcon size={16} className="input-icon" aria-hidden="true" />
                    <input
                      ref={nameRef}
                      type="text"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="What should we call you?"
                      autoComplete="name"
                      maxLength={50}
                      disabled={busy}
                    />
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">Email</span>
                  <span className="input-wrap">
                    <Mail size={16} className="input-icon" aria-hidden="true" />
                    <input
                      ref={emailRef}
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="you@example.com"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      disabled={busy}
                    />
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">Password</span>
                  <PasswordInput
                    value={password}
                    onChange={(value) => {
                      setPassword(value);
                      if (error) setError(null);
                    }}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    disabled={busy}
                  />
                </label>
                {error && <FormError message={error} />}
                <button type="submit" className="btn btn-primary btn-lg btn-block login-submit" disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2 size={17} className="spin" aria-hidden="true" />
                      Creating your workspace…
                    </>
                  ) : (
                    <>
                      Start 7-Day Free Trial
                      <ArrowRight size={17} aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
              <p className="auth-switch">
                Already have an account?{' '}
                <button type="button" className="link-btn" onClick={() => go('signin')}>
                  Sign in
                </button>
              </p>
              <button type="button" className="auth-back" onClick={() => go('landing')}>
                <ArrowLeft size={13} aria-hidden="true" />
                Back
              </button>
            </>
          )}

          {mode === 'signin' && (
            <>
              <div className="login-card-head">
                <span className="eyebrow">{waitlistMode ? 'Owner login' : 'Welcome back'}</span>
                <h2>Sign in to Cindell</h2>
                <p>
                  {waitlistMode
                    ? 'Pre-launch waitlist mode is on. Only the Cindell owners can sign in before launch.'
                    : 'Use your email and password.'}
                </p>
              </div>
              <form className="login-form auth-form" onSubmit={handleSubmit} noValidate>
                <label className="field">
                  <span className="field-label">Email</span>
                  <span className="input-wrap">
                    <Mail size={16} className="input-icon" aria-hidden="true" />
                    <input
                      ref={emailRef}
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="you@example.com"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      disabled={busy}
                    />
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">Password</span>
                  <PasswordInput
                    value={password}
                    onChange={(value) => {
                      setPassword(value);
                      if (error) setError(null);
                    }}
                    placeholder="Your password"
                    autoComplete="current-password"
                    disabled={busy}
                  />
                </label>
                {error && <FormError message={error} />}
                <button type="submit" className="btn btn-primary btn-lg btn-block login-submit" disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2 size={17} className="spin" aria-hidden="true" />
                      Signing in…
                    </>
                  ) : (
                    <>
                      Sign In
                      <ArrowRight size={17} aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>

              {waitlistMode ? (
                <>
                  <p className="auth-founder-note">
                    <ShieldCheck size={14} aria-hidden="true" />
                    <span>
                      <strong>Founder Login is the owner login.</strong> It is not for waitlist members or the first 20
                      Founding Members.
                    </span>
                  </p>
                  <p className="auth-waitlist-line">
                    Not the owner?{' '}
                    <a href={waitlistUrl} target="_blank" rel="noopener noreferrer">
                      Join the 2027 Waitlist
                      <ArrowUpRight size={12} aria-hidden="true" />
                    </a>
                  </p>
                </>
              ) : (
                <>
                  <p className="auth-switch">
                    New to Cindell?{' '}
                    <button type="button" className="link-btn" onClick={() => go('signup')}>
                      Start 7-Day Free Trial
                    </button>
                  </p>
                  <p className="auth-waitlist-line">
                    Not ready yet?{' '}
                    <a href={waitlistUrl} target="_blank" rel="noopener noreferrer">
                      Join the 2027 Waitlist
                      <ArrowUpRight size={12} aria-hidden="true" />
                    </a>
                  </p>
                </>
              )}
              <button type="button" className="auth-back" onClick={() => go('landing')}>
                <ArrowLeft size={13} aria-hidden="true" />
                Back
              </button>
            </>
          )}
        </section>
      </div>

      <p className="login-foot">Cindell · A calmer way to run your day.</p>
    </div>
  );
}
