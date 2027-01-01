import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AlertCircle, Loader2, RotateCw } from 'lucide-react';
import { api, ApiError, errorMessage } from './api';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { CompanionWidget } from './components/CompanionWidget';
import { DemoToolbar } from './components/DemoToolbar';
import { LogoMark } from './components/Logo';
import { MobileNav } from './components/MobileNav';
import { PaywallScreen } from './components/PaywallScreen';
import { PricingScreen } from './components/PricingScreen';
import { SettingsModal } from './components/SettingsModal';
import { ShowcaseView } from './components/ShowcaseView';
import { Sidebar } from './components/Sidebar';
import { ToastProvider, useToast } from './components/Toast';
import { Topbar } from './components/Topbar';
import { TrialBar } from './components/TrialBar';
import { todayKey } from './lib/date';
import { demoActions, getDemoSnapshot, isDemoAccount, subscribeDemo } from './lib/demo';
import {
  SHOWCASE_DURATION_MS,
  SHOWCASE_TIMELINE,
  applyShowcaseAction,
  createShowcaseState,
} from './lib/showcase';
import type { ShowcaseState } from './lib/showcase';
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pageEpoch, setPageEpoch] = useState(0);
  const [showcase, setShowcase] = useState<ShowcaseState>(() => createShowcaseState());

  // Demo Mode is an in-memory sandbox for maya@example.com only. The extra guard keeps
  // every demo behaviour off for any other account, even if state were triggered by hand.
  const demoSnap = useSyncExternalStore(subscribeDemo, getDemoSnapshot, getDemoSnapshot);
  const demoEligible = isDemoAccount(user);
  const demoActive = demoEligible && demoSnap.active;
  const effectiveDay = demoActive ? demoSnap.day : day;
  const effectiveSelectedDate = demoActive && demoSnap.date ? demoSnap.date : selectedDate;

  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;
  const userRef = useRef(user);
  userRef.current = user;
  const lastRewardCheckRef = useRef('');
  const demoRef = useRef({ active: demoActive, eligible: demoEligible });
  demoRef.current = { active: demoActive, eligible: demoEligible };
  const autoTimersRef = useRef<number[]>([]);
  const autoPointerRef = useRef<((event: MouseEvent) => void) | null>(null);
  const autoKeyRef = useRef<((event: KeyboardEvent) => void) | null>(null);
  const prevViewRef = useRef<{ page: PageKey } | null>(null);

  const clearAutoTimers = useCallback(() => {
    autoTimersRef.current.forEach((id) => window.clearTimeout(id));
    autoTimersRef.current = [];
  }, []);

  const removeAutoListeners = useCallback(() => {
    if (autoPointerRef.current) {
      window.removeEventListener('click', autoPointerRef.current, true);
      autoPointerRef.current = null;
    }
    if (autoKeyRef.current) {
      window.removeEventListener('keydown', autoKeyRef.current, true);
      autoKeyRef.current = null;
    }
  }, []);

  // Leave Demo Mode and restore the real workspace without touching saved records.
  const exitDemoMode = useCallback(() => {
    clearAutoTimers();
    removeAutoListeners();
    demoActions.exit();
    setShowcase(createShowcaseState());
    const previous = prevViewRef.current;
    prevViewRef.current = null;
    if (previous) setPage(previous.page);
    setPageEpoch((value) => value + 1);
    setReloadNonce((value) => value + 1);
    window.scrollTo(0, 0);
  }, [clearAutoTimers, removeAutoListeners]);

  const enterManualDemo = useCallback(() => {
    if (!demoRef.current.eligible) return;
    clearAutoTimers();
    removeAutoListeners();
    prevViewRef.current = { page };
    setSettingsOpen(false);
    setDrawerOpen(false);
    setCompanionOpen(false);
    if (!demoActions.start(userRef.current?.email, false)) return;
    setPage('overview');
    setPageEpoch((value) => value + 1);
    window.scrollTo(0, 0);
  }, [page, clearAutoTimers, removeAutoListeners]);

  const startAutoShowcase = useCallback(() => {
    if (!demoRef.current.eligible) return;
    clearAutoTimers();
    removeAutoListeners();
    prevViewRef.current = { page };
    setSettingsOpen(false);
    setDrawerOpen(false);
    setCompanionOpen(false);
    setPasswordOpen(false);
    setPricingOpen(false);
    if (!demoActions.start(userRef.current?.email, true)) return;

    setShowcase(createShowcaseState());
    setPage('overview');
    window.scrollTo(0, 0);

    const schedule = (delay: number, run: () => void) => {
      autoTimersRef.current.push(window.setTimeout(run, delay));
    };

    // Single-screen 20s Reel: 0–2.5s opening hold, 2.5–15.5s stat climb, 15.5–20s clean ending hold.
    for (const step of SHOWCASE_TIMELINE) {
      schedule(step.at, () => {
        setShowcase((current) => applyShowcaseAction(current, step.action));
      });
    }
    schedule(SHOWCASE_DURATION_MS, () => exitDemoMode());

    // A tap anywhere or Esc leaves the showcase at once. Cancel on the capture phase of
    // the click itself so the tap can never reach a button in the restored workspace.
    const onTap = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      exitDemoMode();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        exitDemoMode();
      }
    };
    autoPointerRef.current = onTap;
    autoKeyRef.current = onKey;
    window.addEventListener('click', onTap, true);
    window.addEventListener('keydown', onKey, true);
  }, [page, clearAutoTimers, removeAutoListeners, exitDemoMode]);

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
    if (demoRef.current.active) {
      // Demo Mode supplies its own in-memory day. Never fetch real records for it.
      setDayLoading(false);
      setDayError(null);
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
  }, [user, selectedDate, reloadNonce, demoActive]);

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
      demoActions.exit();
      prevViewRef.current = null;
      setSettingsOpen(false);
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
    if (demoActive) return;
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
  }, [user, day, selectedDate, applyDay, notify, demoActive]);

  const handleThemeChange = useCallback((next: Theme) => setTheme(next), []);

  const handleLogin = useCallback(
    (nextUser: User) => {
      clearAutoTimers();
      removeAutoListeners();
      prevViewRef.current = null;
      demoActions.exit();
      lastRewardCheckRef.current = '';
      setSettingsOpen(false);
      setDay(null);
      setPage('overview');
      setSelectedDate(todayKey());
      setDrawerOpen(false);
      setCompanionOpen(false);
      setPasswordOpen(false);
      setPricingOpen(false);
      setRewardPulse(0);
      setUser(nextUser);
    },
    [clearAutoTimers, removeAutoListeners]
  );

  const handleLogout = useCallback(async () => {
    clearAutoTimers();
    removeAutoListeners();
    prevViewRef.current = null;
    // Remove the demo transport first so the real logout request reaches the server.
    demoActions.exit();
    setSettingsOpen(false);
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
  }, [loadConfig, clearAutoTimers, removeAutoListeners]);

  const handleNavigate = useCallback((nextPage: PageKey) => {
    setPage(nextPage);
    setDrawerOpen(false);
    window.scrollTo(0, 0);
  }, []);

  const handleOpenPricing = useCallback(() => {
    // Pricing needs real billing data, so leave the sandbox first if it is on.
    if (demoRef.current.active) exitDemoMode();
    setPricingOpen(true);
  }, [exitDemoMode]);

  const handleDateChange = useCallback((nextDate: string) => {
    if (!demoRef.current.active) setSelectedDate(nextDate);
  }, []);

  // Pages send their own local updates while in Demo Mode; the sandbox store owns that state.
  const handleDayUpdate = useCallback(
    (incoming: DayBundle) => {
      if (demoRef.current.active) return;
      applyDay(incoming);
    },
    [applyDay]
  );

  // Manual Demo Mode: Esc leaves the sandbox and restores the real workspace.
  useEffect(() => {
    if (!demoActive || demoSnap.auto) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exitDemoMode();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [demoActive, demoSnap.auto, exitDemoMode]);

  // Clear timers and the demo transport if the app unmounts mid-showcase.
  useEffect(
    () => () => {
      clearAutoTimers();
      removeAutoListeners();
      demoActions.exit();
    },
    [clearAutoTimers, removeAutoListeners]
  );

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

  // Auto-Showcase replaces the whole app shell with the single-screen Reel view.
  // No banners, toolbars, navigation or demo chrome are rendered while it runs.
  if (demoActive && demoSnap.auto) {
    return <ShowcaseView state={showcase} />;
  }

  const dayReady = effectiveDay !== null && effectiveDay.date === effectiveSelectedDate;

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
        onOpenPricing={handleOpenPricing}
        onOpenSettings={demoEligible ? () => setSettingsOpen(true) : undefined}
      />

      <div className="main">
        <TrialBar user={user} onOpenPricing={handleOpenPricing} />
        <Topbar
          page={page}
          date={effectiveSelectedDate}
          theme={theme}
          onDateChange={handleDateChange}
          onThemeChange={handleThemeChange}
          onOpenMenu={() => setDrawerOpen(true)}
        />

        <main className="page-wrap">
          {!dayReady && dayLoading && <DaySkeleton />}
          {!dayReady && !dayLoading && dayError && (
            <DayError message={dayError} onRetry={() => setReloadNonce((value) => value + 1)} />
          )}

          {dayReady && effectiveDay && (
            <>
              <div className={`page-host ${page === 'overview' ? 'is-active' : ''}`} hidden={page !== 'overview'}>
                <OverviewPage
                  key={`overview-${pageEpoch}`}
                  day={effectiveDay}
                  username={user.username}
                  selectedDate={effectiveSelectedDate}
                  onDayUpdate={handleDayUpdate}
                  onNavigate={handleNavigate}
                  demoShowcase={demoActive}
                />
              </div>
              <div className={`page-host ${page === 'planning' ? 'is-active' : ''}`} hidden={page !== 'planning'}>
                <PlanningPage
                  key={`planning-${pageEpoch}`}
                  day={effectiveDay}
                  selectedDate={effectiveSelectedDate}
                  onDayUpdate={handleDayUpdate}
                  onSelectDate={handleDateChange}
                />
              </div>
              <div className={`page-host ${page === 'study' ? 'is-active' : ''}`} hidden={page !== 'study'}>
                <StudyPage
                  key={`study-${pageEpoch}`}
                  day={effectiveDay}
                  selectedDate={effectiveSelectedDate}
                  onDayUpdate={handleDayUpdate}
                  userId={user.id}
                />
              </div>
              <div className={`page-host ${page === 'fitness' ? 'is-active' : ''}`} hidden={page !== 'fitness'}>
                <FitnessPage
                  key={`fitness-${pageEpoch}`}
                  day={effectiveDay}
                  selectedDate={effectiveSelectedDate}
                  onDayUpdate={handleDayUpdate}
                />
              </div>
              <div className={`page-host ${page === 'goals' ? 'is-active' : ''}`} hidden={page !== 'goals'}>
                <GoalsPage key={`goals-${pageEpoch}`} />
              </div>
              <div className={`page-host ${page === 'stats' ? 'is-active' : ''}`} hidden={page !== 'stats'}>
                <StatsPage
                  key={`stats-${pageEpoch}`}
                  active={page === 'stats'}
                  selectedDate={effectiveSelectedDate}
                  day={effectiveDay}
                  username={user.username}
                />
              </div>
            </>
          )}
        </main>
      </div>

      <MobileNav page={page} onNavigate={handleNavigate} />

      {demoActive && !demoSnap.auto && <DemoToolbar onExit={exitDemoMode} />}

      {demoEligible && (
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onEnterManual={enterManualDemo}
          onPlayShowcase={startAutoShowcase}
        />
      )}

      <ChangePasswordModal open={passwordOpen} email={user.email} onClose={() => setPasswordOpen(false)} />
      <PricingScreen
        open={pricingOpen}
        onClose={() => {
          setPricingOpen(false);
          // Founding spots and trial days can change while the plans are open.
          void refreshUser();
        }}
      />

      {dayReady && effectiveDay && (
        <CompanionWidget
          open={companionOpen}
          onOpenChange={setCompanionOpen}
          day={effectiveDay}
          selectedDate={effectiveSelectedDate}
          onDayUpdate={handleDayUpdate}
          rewardPulse={demoActive ? 0 : rewardPulse}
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
