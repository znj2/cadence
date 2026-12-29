import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, RotateCw } from 'lucide-react';
import { api, ApiError, errorMessage } from './api';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { CompanionWidget } from './components/CompanionWidget';
import { LogoMark } from './components/Logo';
import { MobileNav } from './components/MobileNav';
import { PaywallScreen } from './components/PaywallScreen';
import { PricingScreen } from './components/PricingScreen';
import { Sidebar } from './components/Sidebar';
import { ToastProvider, useToast } from './components/Toast';
import { Topbar } from './components/Topbar';
import { TrialBar } from './components/TrialBar';
import { todayKey } from './lib/date';
import { FitnessPage } from './pages/FitnessPage';
import { GoalsPage } from './pages/GoalsPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { PlanningPage } from './pages/PlanningPage';
import { StatsPage } from './pages/StatsPage';
import { StudyPage } from './pages/StudyPage';
import type { DayBundle, DayResponse, PageKey, PublicConfig, Theme, User } from './types';

const THEME_COLORS: Record<Theme, string> = {
  obsidian: '#0F0F0D',
  paper: '#F7F6F2',
  slate: '#111315',
};

// Obsidian Sage is the default. Older saves of the two-theme toggle map to the closest preset.
function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem('cadence-theme');
    if (stored === 'obsidian' || stored === 'paper' || stored === 'slate') return stored;
    if (stored === 'dark') return 'obsidian';
    if (stored === 'light') return 'paper';
  } catch {
    // Storage can be blocked in private modes; the default preset still applies.
  }
  return 'obsidian';
}

function BootScreen() {
  return (
    <div className="boot-screen" role="status" aria-label="Loading Cindell">
      <div className="boot-inner">
        <LogoMark size={46} />
        <span className="boot-word">Cindell</span>
        <Loader2 size={18} className="spin boot-spinner" aria-hidden="true" />
      </div>
    </div>
  );
}

function DaySkeleton() {
  return (
    <div className="day-skeleton" role="status" aria-label="Loading this day">
      <span className="skeleton skeleton-eyebrow" />
      <span className="skeleton skeleton-title" />
      <span className="skeleton skeleton-md" />
      <div className="skeleton-hero">
        <span className="skeleton skeleton-sm" />
        <span className="skeleton skeleton-hero-number" />
        <span className="skeleton skeleton-bar" />
        <div className="skeleton-chips">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <span key={index} className="skeleton skeleton-chip" />
          ))}
        </div>
      </div>
      <div className="skeleton-grid">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <span key={index} className="skeleton skeleton-card" />
        ))}
      </div>
    </div>
  );
}

function DayError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="day-error card" role="alert">
      <span className="empty-icon" aria-hidden="true">
        <AlertCircle size={22} />
      </span>
      <p className="empty-title">Could not load this day</p>
      <p className="empty-text">{message}</p>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
        <RotateCw size={14} aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

function AppContent() {
  const { notify } = useToast();

  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => todayKey());
  const [day, setDay] = useState<DayBundle | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [page, setPage] = useState<PageKey>('overview');
  const [theme, setTheme] = useState<Theme>(() => initialTheme());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [companionOpen, setCompanionOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [rewardPulse, setRewardPulse] = useState(0);

  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;
  const userRef = useRef(user);
  userRef.current = user;
  const lastRewardCheckRef = useRef('');

  // Theme is applied to <html> so every portal and overlay follows it.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('cadence-theme', theme);
    } catch {
      // Ignore storage failures; the theme still applies for this session.
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[theme]);
  }, [theme]);

  const loadConfig = useCallback(async () => {
    try {
      const response = await api<{ config: PublicConfig }>('/api/public/config');
      setConfig(response.config);
    } catch {
      // Keep the last known config. The landing page defaults to waitlist mode.
    }
  }, []);

  // Restore an existing session and load the public landing config on boot.
  useEffect(() => {
    let cancelled = false;
    const restoreSession = api<{ user: User }>('/api/auth/me')
      .then((response) => {
        if (!cancelled) setUser(response.user);
      })
      .catch(() => {
        // No active session: show the landing page.
      });
    void Promise.allSettled([restoreSession, loadConfig()]).then(() => {
      if (!cancelled) setBooting(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadConfig]);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    try {
      const response = await api<{ user: User }>('/api/auth/me');
      setUser(response.user);
      return response.user;
    } catch {
      return null;
    }
  }, []);

  // Load the selected day. Every record comes from the signed-in user's space.
  useEffect(() => {
    if (!user || !user.hasFullAccess) {
      setDay(null);
      setDayError(null);
      setDayLoading(false);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    setDayLoading(true);
    setDayError(null);
    api<DayResponse>(`/api/day/${selectedDate}`, { signal: controller.signal })
      .then((response) => {
        if (!cancelled) setDay(response.day);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setDayError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setDayLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [user, selectedDate, reloadNonce]);

  const applyDay = useCallback((incoming: DayBundle) => {
    if (incoming.date === selectedDateRef.current) {
      setDay(incoming);
    } else {
      // A response for a day the user already left. Fetch the current day instead.
      setReloadNonce((value) => value + 1);
    }
  }, []);

  // If any request says the session is gone, return to the login screen cleanly.
  useEffect(() => {
    const onUnauthorized = () => {
      if (!userRef.current) return;
      lastRewardCheckRef.current = '';
      setUser(null);
      setDay(null);
      setPage('overview');
      setSelectedDate(todayKey());
      setDrawerOpen(false);
      setCompanionOpen(false);
      setPasswordOpen(false);
      setPricingOpen(false);
      notify('Your session expired. Please sign in again.', 'error');
    };
    window.addEventListener('cadence:unauthorized', onUnauthorized);
    return () => window.removeEventListener('cadence:unauthorized', onUnauthorized);
  }, [notify]);

  // A 402 from any data call means the trial ended. Refresh the profile to show the paywall.
  useEffect(() => {
    const onPaywall = () => {
      if (!userRef.current) return;
      setPricingOpen(false);
      void refreshUser();
    };
    window.addEventListener('cadence:paywall', onPaywall);
    return () => window.removeEventListener('cadence:paywall', onPaywall);
  }, [refreshUser]);

  // Award the companion bonus once per day when habits, water and reading are all met.
  useEffect(() => {
    if (!user || !day || day.date !== selectedDate) return;
    const component = (key: string) => day.progress.components.find((entry) => entry.key === key);
    const water = component('water');
    const reading = component('reading');
    const eligible =
      day.habits.length > 0 &&
      day.habits.every((habit) => habit.done) &&
      Boolean(water?.active && water.met) &&
      Boolean(reading?.active && reading.met);
    if (!eligible) return;
    if (day.companion.rewardedDates.includes(selectedDate)) return;

    const signature = `${user.id}:${selectedDate}:${day.habits.length}:${water?.detail}:${reading?.detail}`;
    if (lastRewardCheckRef.current === signature) return;
    lastRewardCheckRef.current = signature;

    api<{ day: DayBundle; awarded: boolean; reward: { xp: number; coins: number } }>('/api/companion/check-reward', {
      method: 'POST',
      body: { date: selectedDate },
    })
      .then((response) => {
        if (!userRef.current) return;
        if (response.awarded) {
          if (selectedDateRef.current === selectedDate) {
            setRewardPulse((value) => value + 1);
            notify(
              `Daily bonus earned. +${response.reward.xp} XP and +${response.reward.coins} coins for your companion.`,
              'success',
              4800
            );
            setDay(response.day);
            setReloadNonce((value) => value + 1);
          }
        } else if (lastRewardCheckRef.current === signature) {
          // Let a later change retry if the server did not award it yet.
          lastRewardCheckRef.current = '';
        }
      })
      .catch((error) => {
        if (lastRewardCheckRef.current === signature) lastRewardCheckRef.current = '';
        if (error instanceof ApiError && error.status === 401) return;
        if (userRef.current) {
          notify('The companion bonus could not be claimed just now. It will try again after your next change.', 'error');
        }
      });
  }, [user, day, selectedDate, applyDay, notify]);

  const handleThemeChange = useCallback((next: Theme) => setTheme(next), []);

  const handleLogin = useCallback((nextUser: User) => {
    lastRewardCheckRef.current = '';
    setDay(null);
    setPage('overview');
    setSelectedDate(todayKey());
    setDrawerOpen(false);
    setCompanionOpen(false);
    setPasswordOpen(false);
    setPricingOpen(false);
    setRewardPulse(0);
    setUser(nextUser);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      // Even if the request fails, clear the local session view.
    }
    lastRewardCheckRef.current = '';
    userRef.current = null;
    setUser(null);
    setDay(null);
    setPage('overview');
    setSelectedDate(todayKey());
    setDrawerOpen(false);
    setCompanionOpen(false);
    setPasswordOpen(false);
    setPricingOpen(false);
    // Pick up the latest waitlist mode, founding spots and prices for the landing page.
    void loadConfig();
  }, [loadConfig]);

  const handleNavigate = useCallback((nextPage: PageKey) => {
    setPage(nextPage);
    setDrawerOpen(false);
    window.scrollTo(0, 0);
  }, []);

  if (booting) return <BootScreen />;

  if (!user) {
    return <LoginPage theme={theme} config={config} onThemeChange={handleThemeChange} onLogin={handleLogin} />;
  }

  if (!user.hasFullAccess) {
    return (
      <PaywallScreen
        theme={theme}
        onThemeChange={handleThemeChange}
        onLogout={() => void handleLogout()}
        onRefreshUser={refreshUser}
      />
    );
  }

  const dayReady = day !== null && day.date === selectedDate;

  return (
    <div className="app-shell">
      <Sidebar
        page={page}
        user={user}
        open={drawerOpen}
        onNavigate={handleNavigate}
        onClose={() => setDrawerOpen(false)}
        onLogout={() => void handleLogout()}
        onChangePassword={() => setPasswordOpen(true)}
        onOpenPricing={() => setPricingOpen(true)}
      />

      <div className="main">
        <TrialBar user={user} onOpenPricing={() => setPricingOpen(true)} />
        <Topbar
          page={page}
          date={selectedDate}
          theme={theme}
          onDateChange={setSelectedDate}
          onThemeChange={handleThemeChange}
          onOpenMenu={() => setDrawerOpen(true)}
        />

        <main className="page-wrap">
          {!dayReady && dayLoading && <DaySkeleton />}
          {!dayReady && !dayLoading && dayError && (
            <DayError message={dayError} onRetry={() => setReloadNonce((value) => value + 1)} />
          )}

          {dayReady && day && (
            <>
              <div className={`page-host ${page === 'overview' ? 'is-active' : ''}`} hidden={page !== 'overview'}>
                <OverviewPage
                  day={day}
                  username={user.username}
                  selectedDate={selectedDate}
                  onDayUpdate={applyDay}
                  onNavigate={handleNavigate}
                />
              </div>
              <div className={`page-host ${page === 'planning' ? 'is-active' : ''}`} hidden={page !== 'planning'}>
                <PlanningPage
                  day={day}
                  selectedDate={selectedDate}
                  onDayUpdate={applyDay}
                  onSelectDate={setSelectedDate}
                />
              </div>
              <div className={`page-host ${page === 'study' ? 'is-active' : ''}`} hidden={page !== 'study'}>
                <StudyPage day={day} selectedDate={selectedDate} onDayUpdate={applyDay} userId={user.id} />
              </div>
              <div className={`page-host ${page === 'fitness' ? 'is-active' : ''}`} hidden={page !== 'fitness'}>
                <FitnessPage day={day} selectedDate={selectedDate} onDayUpdate={applyDay} />
              </div>
              <div className={`page-host ${page === 'goals' ? 'is-active' : ''}`} hidden={page !== 'goals'}>
                <GoalsPage />
              </div>
              <div className={`page-host ${page === 'stats' ? 'is-active' : ''}`} hidden={page !== 'stats'}>
                <StatsPage active={page === 'stats'} selectedDate={selectedDate} day={day} username={user.username} />
              </div>
            </>
          )}
        </main>
      </div>

      <MobileNav page={page} onNavigate={handleNavigate} />

      <ChangePasswordModal open={passwordOpen} email={user.email} onClose={() => setPasswordOpen(false)} />
      <PricingScreen
        open={pricingOpen}
        onClose={() => {
          setPricingOpen(false);
          // Founding spots and trial days can change while the plans are open.
          void refreshUser();
        }}
      />

      {dayReady && day && (
        <CompanionWidget
          open={companionOpen}
          onOpenChange={setCompanionOpen}
          day={day}
          selectedDate={selectedDate}
          onDayUpdate={applyDay}
          rewardPulse={rewardPulse}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
