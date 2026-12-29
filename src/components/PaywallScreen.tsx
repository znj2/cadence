import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, LockKeyhole, LogOut, RefreshCw } from 'lucide-react';
import { LogoMark } from './Logo';
import { PricingPanel } from './PricingPanel';
import { ThemeSelector } from './ThemeSelector';
import { useToast } from './Toast';
import { useBilling, useCheckout } from '../hooks/useBilling';
import type { Theme, User } from '../types';

interface PaywallScreenProps {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  onLogout: () => void;
  onRefreshUser: () => Promise<User | null>;
}

export function PaywallScreen({ theme, onThemeChange, onLogout, onRefreshUser }: PaywallScreenProps) {
  const { notify } = useToast();
  const { billing, loading, error, reload } = useBilling(true);
  const { busyPlan, choosePlan } = useCheckout({ onRefresh: reload });
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);

  const refreshAccess = useCallback(
    async (showNotice: boolean) => {
      if (checkingRef.current) return;
      checkingRef.current = true;
      if (showNotice) setChecking(true);
      try {
        const [freshUser] = await Promise.all([onRefreshUser(), reload()]);
        if (freshUser?.hasFullAccess) {
          notify('Full access unlocked. Welcome back.', 'success');
        } else if (showNotice) {
          notify('No active subscription found yet. Complete checkout first, then refresh.', 'default', 4600);
        }
      } finally {
        checkingRef.current = false;
        if (showNotice) setChecking(false);
      }
    },
    [notify, onRefreshUser, reload]
  );

  // Unlock on its own once the account is active_subscriber: check quietly when the
  // tab regains focus and every 20 seconds while the paywall is open.
  useEffect(() => {
    const quietCheck = () => {
      if (document.visibilityState === 'visible') void refreshAccess(false);
    };
    window.addEventListener('focus', quietCheck);
    document.addEventListener('visibilitychange', quietCheck);
    const timer = window.setInterval(quietCheck, 20000);
    return () => {
      window.removeEventListener('focus', quietCheck);
      document.removeEventListener('visibilitychange', quietCheck);
      window.clearInterval(timer);
    };
  }, [refreshAccess]);

  return (
    <div className="paywall-page">
      <div className="login-top paywall-top">
        <div className="brand login-brand">
          <LogoMark size={34} />
          <span className="brand-name">Cindell</span>
          <span className="brand-tag">OS</span>
        </div>
        <div className="paywall-top-actions">
          <button type="button" className="btn btn-quiet btn-sm" onClick={onLogout}>
            <LogOut size={14} aria-hidden="true" />
            Sign out
          </button>
          <ThemeSelector theme={theme} onChange={onThemeChange} />
        </div>
      </div>

      <div className="paywall-shell">
        <header className="paywall-head">
          <div className="paywall-grid" aria-hidden="true" />
          <span className="paywall-lock" aria-hidden="true">
            <LockKeyhole size={18} />
          </span>
          <span className="eyebrow">Trial ended</span>
          <h1>Your 7-day free trial has ended — subscribe to unlock your workspace and keep your streak alive.</h1>
          <p>
            Nothing has been deleted. Every habit, plan, focus session, meal and note is safe. Your workspace opens
            again as soon as your subscription is active.
          </p>
        </header>

        <div className="paywall-card">
          <PricingPanel
            billing={billing}
            loading={loading}
            error={error}
            onRetry={() => void reload()}
            busyPlan={busyPlan}
            onChoose={choosePlan}
          />
        </div>

        <div className="paywall-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refreshAccess(true)}
            disabled={checking}
          >
            {checking ? (
              <Loader2 size={15} className="spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={15} aria-hidden="true" />
            )}
            Already subscribed? Refresh access
          </button>
          <button type="button" className="btn btn-quiet" onClick={onLogout}>
            <LogOut size={15} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      <p className="login-foot">Cindell · A calmer way to run your day.</p>
    </div>
  );
}
