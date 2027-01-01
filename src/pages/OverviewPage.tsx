import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Apple,
  ArrowUpRight,
  BookOpen,
  Check,
  Circle,
  Droplets,
  Dumbbell,
  Flag,
  Leaf,
  ListChecks,
  Loader2,
  Monitor,
  Moon,
  RefreshCw,
  Repeat2,
  SlidersHorizontal,
  Sparkles,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { EveningCheckinCard } from '../components/EveningCheckin';
import { GoalModals, type GoalEditor } from '../components/GoalModals';
import { HabitTracker } from '../components/HabitTracker';
import { Modal } from '../components/Modal';
import { TimeblockStrip } from '../components/TimeblockStrip';
import { useToast } from '../components/Toast';
import {
  addDaysKey,
  formatCountdown,
  formatLongDate,
  formatNum,
  greetingForHour,
  isToday,
  todayKey,
  WEEKDAY_LONG,
} from '../lib/date';
import { formatCardioTarget } from '../lib/exercise';
import type { ComponentKey, DailyQuote, DayBundle, DayResponse, Milestone, PageKey } from '../types';

interface OverviewPageProps {
  day: DayBundle;
  username: string;
  selectedDate: string;
  onDayUpdate: (day: DayBundle) => void;
  onNavigate: (page: PageKey) => void;
  /** Demo showcase: show water in litres and screen time in minutes for clean on-camera numbers. */
  demoShowcase?: boolean;
}

const COMPONENT_ICONS: Record<ComponentKey, LucideIcon> = {
  tasks: ListChecks,
  habits: Repeat2,
  water: Droplets,
  reading: BookOpen,
  sleep: Moon,
  screen: Monitor,
  study: Timer,
  workout: Dumbbell,
  nutrition: Apple,
};

export function OverviewPage({ day, username, selectedDate, onDayUpdate, onNavigate, demoShowcase = false }: OverviewPageProps) {
  const { notify } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [goalEditor, setGoalEditor] = useState<GoalEditor>(null);
  const locked = busy !== null;

  const [milestone, setMilestone] = useState<Milestone | null>(null);
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const [milestoneName, setMilestoneName] = useState('');
  const [milestoneDate, setMilestoneDate] = useState('');
  const [milestoneBusy, setMilestoneBusy] = useState(false);
  const [milestoneError, setMilestoneError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ milestone: Milestone | null }>('/api/milestone')
      .then((response) => {
        if (!cancelled) setMilestone(response.milestone);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const greeting = greetingForHour(now.getHours());

  const [quote, setQuote] = useState<DailyQuote | null>(null);
  const [quoteBusy, setQuoteBusy] = useState<'next' | 'ai' | null>(null);
  const [quoteKey, setQuoteKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<{ quote: DailyQuote }>('/api/quotes/current')
      .then((response) => {
        if (cancelled) return;
        setQuote(response.quote);
        setQuoteKey((key) => key + 1);
      })
      .catch((error) => {
        if (!cancelled) notify(errorMessage(error), 'error');
      });
    return () => {
      cancelled = true;
    };
    // notify comes from the toast context and is stable for this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleQuoteRefresh(mode: 'next' | 'ai') {
    if (quoteBusy) return;
    setQuoteBusy(mode);
    try {
      const response = await api<{ quote: DailyQuote }>(
        mode === 'ai' ? '/api/quotes/ai' : '/api/quotes/next',
        { method: 'POST' }
      );
      setQuote(response.quote);
      setQuoteKey((key) => key + 1);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setQuoteBusy(null);
    }
  }

  const settings = day.settings;
  const progress = day.progress;
  const components = progress.components;

  const waterUnit = settings.waterUnit;
  const waterGoal = settings.waterGoal;
  const glassMl = settings.glassMl || 250;
  const hasWaterGoal = waterUnit !== null && waterGoal !== null;
  const waterGoalMl = hasWaterGoal ? (waterUnit === 'ml' ? waterGoal : waterGoal * glassMl) : 0;
  const waterAddMl = waterUnit === 'ml' ? 250 : glassMl;
  const waterActualMl = day.water.actualMl;
  const waterPct = waterGoalMl > 0 ? Math.min(100, (waterActualMl / waterGoalMl) * 100) : 0;
  const waterUnitLabel = demoShowcase ? 'L' : waterUnit === 'ml' ? 'ml' : 'glasses';
  const waterGoalLabel = demoShowcase ? formatNum(waterGoalMl / 1000, 2) : (waterGoal ?? 0).toLocaleString();
  const waterValueLabel = (value: number) =>
    demoShowcase ? formatNum(value / 1000, 2) : waterUnit === 'ml' ? String(Math.round(value)) : formatNum(value / glassMl, 1);

  const readingGoal = settings.readingGoal;
  const hasReadingGoal = readingGoal !== null;
  const readingPages = day.reading.pages;
  const readingPct = hasReadingGoal && readingGoal > 0 ? Math.min(100, (readingPages / readingGoal) * 100) : 0;

  const nutrition = day.nutrition;
  const calorieGoal = settings.calorieGoal;
  const proteinGoal = settings.proteinGoal;
  const hasMacroGoal = calorieGoal !== null || proteinGoal !== null;
  const caloriePct = calorieGoal && calorieGoal > 0 ? Math.min(100, (nutrition.calories / calorieGoal) * 100) : 0;
  const proteinPct = proteinGoal && proteinGoal > 0 ? Math.min(100, (nutrition.protein / proteinGoal) * 100) : 0;
  const primaryNutrition = calorieGoal !== null
    ? {
        value: String(Math.round(nutrition.calories)),
        unit: `/ ${calorieGoal.toLocaleString()} kcal`,
        pct: caloriePct,
      }
    : {
        value: formatNum(nutrition.protein, 1),
        unit: `/ ${proteinGoal ?? 0} g protein`,
        pct: proteinPct,
      };

  const sleepHours = day.sleep.hours;
  const sleepMet = sleepHours !== null && sleepHours >= 7.5;
  const sleepMeter = sleepHours !== null ? Math.min(100, (sleepHours / 7.5) * 100) : 0;

  const screenGoalMin = settings.screenGoalMin;
  const screenActualMin = day.screen.actualMin;
  const hasScreenGoal = screenGoalMin !== null;
  const screenMet = hasScreenGoal && screenActualMin !== null && screenActualMin <= screenGoalMin;
  const screenGoalShort = screenGoalMin !== null ? `${Math.floor(screenGoalMin / 60)}h${screenGoalMin % 60 ? ` ${screenGoalMin % 60}m` : ''}` : '';
  const screenOverMin =
    hasScreenGoal && screenActualMin !== null && screenActualMin > screenGoalMin ? screenActualMin - screenGoalMin : 0;
  const screenMeter =
    hasScreenGoal && screenActualMin !== null ? Math.min(100, (screenActualMin / screenGoalMin) * 100) : 0;

  const [sleepDraft, setSleepDraft] = useState(sleepHours === null ? '' : String(sleepHours));
  const [screenDraft, setScreenDraft] = useState(
    screenActualMin === null ? '' : formatNum(screenActualMin / 60, 2)
  );
  useEffect(() => {
    setSleepDraft(day.sleep.hours === null ? '' : String(day.sleep.hours));
  }, [day.sleep.hours]);
  useEffect(() => {
    setScreenDraft(day.screen.actualMin === null ? '' : formatNum(day.screen.actualMin / 60, 2));
  }, [day.screen.actualMin]);

  async function putDay(key: string, path: string, body: unknown) {
    if (busy) return;
    setBusy(key);
    try {
      const response = await api<DayResponse>(path, { method: 'PUT', body });
      onDayUpdate(response.day);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  }

  function logWater(nextMl: number) {
    void putDay('water', `/api/day/${selectedDate}/water`, { actualMl: Math.max(0, Math.round(nextMl)) });
  }

  function logReading(nextPages: number) {
    void putDay('reading', `/api/day/${selectedDate}/reading`, { pages: Math.max(0, Math.round(nextPages)) });
  }

  function toggleRest(restDay: boolean) {
    void putDay('rest', `/api/day/${selectedDate}/rest`, { restDay });
  }

  async function commitSleep() {
    if (busy) {
      setSleepDraft(day.sleep.hours === null ? '' : String(day.sleep.hours));
      return;
    }
    const raw = sleepDraft.trim();
    if (raw === '') {
      if (day.sleep.hours !== null) await putDay('sleep', `/api/day/${selectedDate}/sleep`, { hours: null });
      return;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 24) {
      notify('Enter sleep hours between 0 and 24.', 'error');
      setSleepDraft(day.sleep.hours === null ? '' : String(day.sleep.hours));
      return;
    }
    const rounded = Math.round(value * 100) / 100;
    if (rounded === day.sleep.hours) {
      setSleepDraft(String(rounded));
      return;
    }
    await putDay('sleep', `/api/day/${selectedDate}/sleep`, { hours: rounded });
  }

  async function commitScreen() {
    if (busy) {
      setScreenDraft(day.screen.actualMin === null ? '' : formatNum(day.screen.actualMin / 60, 2));
      return;
    }
    const raw = screenDraft.trim();
    if (raw === '') {
      if (day.screen.actualMin !== null) await putDay('screen', `/api/day/${selectedDate}/screen`, { actualMin: null });
      return;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 24) {
      notify('Enter screen time between 0 and 24 hours.', 'error');
      setScreenDraft(day.screen.actualMin === null ? '' : formatNum(day.screen.actualMin / 60, 2));
      return;
    }
    const minutes = Math.round(value * 60);
    if (minutes === day.screen.actualMin) {
      setScreenDraft(formatNum(minutes / 60, 2));
      return;
    }
    await putDay('screen', `/api/day/${selectedDate}/screen`, { actualMin: minutes });
  }

  function blurOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') event.currentTarget.blur();
  }

  function openMilestoneEditor() {
    setMilestoneName(milestone?.name ?? '');
    setMilestoneDate(milestone?.targetDate ?? addDaysKey(todayKey(), 30));
    setMilestoneError(null);
    setMilestoneOpen(true);
  }

  async function handleMilestoneSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (milestoneBusy) return;
    const name = milestoneName.trim();
    if (!name) {
      setMilestoneError('Enter the event name.');
      return;
    }
    if (!milestoneDate) {
      setMilestoneError('Choose a target date.');
      return;
    }
    setMilestoneBusy(true);
    setMilestoneError(null);
    try {
      const response = await api<{ milestone: Milestone | null }>('/api/milestone', {
        method: 'PUT',
        body: { name, targetDate: milestoneDate },
      });
      setMilestone(response.milestone);
      setMilestoneOpen(false);
      notify('Milestone countdown saved.', 'success');
    } catch (error) {
      setMilestoneError(errorMessage(error));
    } finally {
      setMilestoneBusy(false);
    }
  }

  async function removeMilestone() {
    if (milestoneBusy) return;
    setMilestoneBusy(true);
    setMilestoneError(null);
    try {
      await api('/api/milestone', { method: 'PUT', body: { name: null, targetDate: null } });
      setMilestone(null);
      setMilestoneOpen(false);
      notify('Milestone countdown removed.', 'default');
    } catch (error) {
      setMilestoneError(errorMessage(error));
    } finally {
      setMilestoneBusy(false);
    }
  }

  const dayWord = isToday(selectedDate) ? 'today' : 'this day';
  const workout = day.workout;
  const plan = workout.plan;
  const exercises = plan.exercises;
  const completedIds = workout.completedExerciseIds;
  const shownExercises = exercises.slice(0, 4);
  const moreExercises = exercises.length - shownExercises.length;
  const workoutPct = exercises.length > 0 ? Math.min(100, (workout.checkedCount / exercises.length) * 100) : 0;
  const weekdayName = WEEKDAY_LONG[workout.weekday];
  const planTitle = plan.name.trim() || 'Workout';
  const planRest = workout.session.planRest;

  return (
    <div className="page overview-page">
      <section className="overview-head" aria-label="Greeting and daily note">
        <div className="overview-head-copy">
          <p className="eyebrow">{formatLongDate(selectedDate)}</p>
          <h1 className="greeting">
            {greeting}, <span>{username}</span>.
          </h1>
          <p className="greeting-sub">
            {progress.percent === 100
              ? 'Every active goal is complete. A perfect day.'
              : progress.percent === 0
                ? 'A blank page. Start with one small thing.'
                : `${progress.completed} of ${progress.total} active goals complete. Keep the pace gentle.`}
          </p>
          <div className="overview-head-pill">
            <button
              type="button"
              className={`milestone-pill ${milestone ? '' : 'is-empty'}`}
              onClick={openMilestoneEditor}
              title={milestone ? 'Edit milestone countdown' : 'Set a milestone countdown'}
            >
              <Flag size={13} aria-hidden="true" />
              {milestone ? (
                <>
                  <span className="milestone-pill-name">{milestone.name}</span>
                  <span className="milestone-pill-dot" aria-hidden="true">
                    ·
                  </span>
                  <span className="milestone-pill-time">{formatCountdown(milestone.targetDate, todayKey())}</span>
                </>
              ) : (
                <span className="milestone-pill-empty">Set a milestone countdown</span>
              )}
              <SlidersHorizontal size={12} aria-hidden="true" className="milestone-pill-edit" />
            </button>
          </div>
        </div>
        <div className="quote-card" aria-busy={quote === null}>
          <span className="quote-mark" aria-hidden="true">
            “
          </span>
          <p key={quoteKey} className="quote-text">
            {quote ? quote.text : '\u00a0'}
          </p>
          <div className="quote-foot">
            <span>Daily note</span>
            <div className="quote-actions">
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                onClick={() => handleQuoteRefresh('next')}
                disabled={quoteBusy !== null}
                aria-label="Show the next unseen quote"
                title="Next unseen quote"
              >
                <RefreshCw size={14} className={quoteBusy === 'next' ? 'spin' : undefined} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                onClick={() => handleQuoteRefresh('ai')}
                disabled={quoteBusy !== null}
                aria-label="Generate a new quote with AI"
                title="Generate a new quote with AI"
              >
                <Sparkles size={14} className={quoteBusy === 'ai' ? 'spin' : undefined} />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className={`master-card ${progress.percent === 100 ? 'is-perfect' : ''}`} aria-labelledby="master-title">
        <div className="master-top">
          <div>
            <span id="master-title" className="master-eyebrow">
              Daily master progress
            </span>
            <div className="master-number">
              <AnimatedNumber value={progress.percent} className="master-percent" />
              <span className="master-symbol">%</span>
            </div>
          </div>
          <div className="master-aside">
            <span className={`master-status ${progress.percent === 100 ? 'is-complete' : ''}`}>
              {progress.percent === 100
                ? 'Day complete'
                : progress.percent >= 60
                  ? 'Strong pace'
                  : progress.percent > 0
                    ? 'In motion'
                    : 'Ready when you are'}
            </span>
            <span className="master-caption">
              {progress.total > 0
                ? `${progress.completed} of ${progress.total} active goals complete`
                : 'Set a goal to begin'}
            </span>
          </div>
        </div>

        <div
          className="master-bar"
          role="progressbar"
          aria-label="Daily master progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
        >
          <div className="master-bar-fill" style={{ width: `${progress.percent}%` }} />
        </div>
        <div className="master-ticks" aria-hidden="true">
          <span>0</span>
          <span>25</span>
          <span>50</span>
          <span>75</span>
          <span>100</span>
        </div>

        <div className="master-grid">
          {components.map((component) => {
            const Icon = COMPONENT_ICONS[component.key];
            return (
              <div
                key={component.key}
                className={`master-chip ${!component.active ? 'is-inactive' : component.met ? 'is-met' : ''}`}
                title={component.detail}
              >
                <span className="master-chip-icon" aria-hidden="true">
                  <Icon size={14} />
                </span>
                <span className="master-chip-copy">
                  <span className="master-chip-label">{component.label}</span>
                  <span className="master-chip-detail">{component.detail}</span>
                </span>
                <span className="master-chip-state" aria-hidden="true">
                  {!component.active ? (
                    '—'
                  ) : component.met ? (
                    <Check size={13} strokeWidth={2.8} />
                  ) : (
                    <AnimatedNumber value={component.value * 100} format={(value) => `${Math.round(value)}%`} />
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <p className="master-note">Each active goal counts equally. A rest day counts as complete.</p>
      </section>

      <TimeblockStrip date={selectedDate} blocks={day.blocks} onOpenPlanning={() => onNavigate('planning')} />

      <div className="bento">
        <HabitTracker date={selectedDate} habits={day.habits} onDayUpdate={onDayUpdate} />

        <section className={`card workout-card ${day.restDay ? 'is-rest' : ''}`} aria-labelledby="workout-preview-title">
          <div className="card-head">
            <div className="card-title-wrap">
              <span className="card-icon" aria-hidden="true">
                <Dumbbell size={17} />
              </span>
              <div>
                <h2 id="workout-preview-title" className="card-title">
                  {isToday(selectedDate) ? "Today's workout" : 'Workout preview'}
                </h2>
                <p className="card-sub">{weekdayName} · from your weekly split</p>
              </div>
            </div>
            <div className="rest-toggle">
              <span className="rest-toggle-label">Rest day</span>
              <button
                type="button"
                role="switch"
                aria-checked={day.restDay}
                aria-label="Rest day"
                className={`switch ${day.restDay ? 'is-on' : ''}`}
                onClick={() => toggleRest(!day.restDay)}
                disabled={locked || planRest}
                title={planRest ? 'Rest day is part of your weekly split' : undefined}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          </div>

          {day.restDay ? (
            <div className="workout-rest">
              <span className="workout-rest-icon" aria-hidden="true">
                <Leaf size={20} />
              </span>
              <div>
                <p className="workout-rest-title">Rest day</p>
                <p className="workout-rest-text">
                  Recovery is on the schedule. It counts as 100% toward {dayWord}&apos;s progress.
                </p>
              </div>
            </div>
          ) : exercises.length > 0 ? (
            <>
              <div className="workout-plan-head">
                <h3 className="workout-plan-name">{planTitle}</h3>
                <span className="workout-plan-meta">
                  {exercises.length} {exercises.length === 1 ? 'exercise' : 'exercises'}
                </span>
              </div>
              <ul className="workout-preview-list">
                {shownExercises.map((exercise) => {
                  const done = completedIds.includes(exercise.id);
                  return (
                    <li key={exercise.id} className={`workout-preview-ex ${done ? 'is-done' : ''}`}>
                      <span className="workout-ex-mark" aria-hidden="true">
                        {done ? <Check size={11} strokeWidth={3} /> : <Circle size={9} />}
                      </span>
                      <span className="workout-ex-name">{exercise.name}</span>
                      <span className="workout-ex-meta">
                        {exercise.tracking === 'cardio'
                          ? formatCardioTarget(exercise.distance, exercise.duration)
                          : `${exercise.sets} × ${exercise.reps}`}
                      </span>
                    </li>
                  );
                })}
                {moreExercises > 0 && <li className="workout-more">+{moreExercises} more in your split</li>}
              </ul>
              <div className="workout-foot">
                <div className="workout-progress">
                  <div className="meter" aria-hidden="true">
                    <div
                      className={`meter-fill ${workoutPct >= 100 ? 'is-full' : ''}`}
                      style={{ width: `${workoutPct}%` }}
                    />
                  </div>
                  <span className="workout-progress-text">
                    {workout.checkedCount}/{exercises.length} complete
                  </span>
                </div>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => onNavigate('fitness')}>
                  Open Fitness
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <div className="card-empty">
              <span className="empty-icon" aria-hidden="true">
                <Dumbbell size={22} />
              </span>
              <p className="empty-title">No workout scheduled</p>
              <p className="empty-text">
                Nothing is planned for {weekdayName} yet. Add a split in Fitness, or switch on Rest Day if today is for
                recovery.
              </p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('fitness')}>
                Plan your split
              </button>
            </div>
          )}
        </section>

        <section className="card metric-card" aria-labelledby="water-title">
          <div className="card-head">
            <div className="card-title-wrap">
              <span className="card-icon" aria-hidden="true">
                <Droplets size={17} />
              </span>
              <div>
                <h2 id="water-title" className="card-title">
                  Water
                </h2>
                <p className="card-sub">
                  {hasWaterGoal ? `Goal · ${waterGoalLabel} ${waterUnitLabel}` : 'Hydration'}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={() => setGoalEditor('water')}
              aria-label="Edit water goal"
              title="Edit water goal"
            >
              <SlidersHorizontal size={15} />
            </button>
          </div>

          {hasWaterGoal ? (
            <>
              <div className="metric-main">
                <div className="metric-value">
                  <AnimatedNumber value={waterActualMl} format={waterValueLabel} className="metric-big" />
                  <span className="metric-unit">
                    / {waterGoalLabel} {waterUnitLabel}
                  </span>
                </div>
                <AnimatedNumber value={waterPct} format={(value) => `${Math.round(value)}%`} className="metric-pct" />
              </div>
              <div className="meter" aria-hidden="true">
                <div className={`meter-fill ${waterPct >= 100 ? 'is-full' : ''}`} style={{ width: `${waterPct}%` }} />
              </div>
              <div className="quick-grid cols-2">
                <button
                  type="button"
                  className="quick-btn quick-btn-primary"
                  onClick={() => logWater(waterActualMl + waterAddMl)}
                  disabled={locked}
                >
                  {busy === 'water' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  {waterUnit === 'ml' ? '+250 ml' : '+1 glass'}
                </button>
                <button
                  type="button"
                  className="quick-btn"
                  onClick={() => logWater(waterActualMl + waterAddMl * 2)}
                  disabled={locked}
                >
                  {waterUnit === 'ml' ? '+500 ml' : '+2 glasses'}
                </button>
              </div>
              {waterActualMl > 0 && (
                <div className="metric-links">
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => logWater(waterActualMl - waterAddMl)}
                    disabled={locked}
                  >
                    Undo one
                  </button>
                  <button type="button" className="link-btn" onClick={() => logWater(0)} disabled={locked}>
                    Reset
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="metric-unset">
              <p className="empty-text">Set a daily goal to start tracking. Use glasses and your own glass size, or milliliters.</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGoalEditor('water')}>
                Set water goal
              </button>
            </div>
          )}
        </section>

        <section className="card metric-card" aria-labelledby="reading-title">
          <div className="card-head">
            <div className="card-title-wrap">
              <span className="card-icon" aria-hidden="true">
                <BookOpen size={17} />
              </span>
              <div>
                <h2 id="reading-title" className="card-title">
                  Reading
                </h2>
                <p className="card-sub">{hasReadingGoal ? `Goal · ${readingGoal} pages` : 'Pages read'}</p>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={() => setGoalEditor('reading')}
              aria-label="Edit reading goal"
              title="Edit reading goal"
            >
              <SlidersHorizontal size={15} />
            </button>
          </div>

          {hasReadingGoal ? (
            <>
              <div className="metric-main">
                <div className="metric-value">
                  <AnimatedNumber value={readingPages} format={(value) => String(Math.round(value))} className="metric-big" />
                  <span className="metric-unit">/ {readingGoal} pages</span>
                </div>
                <AnimatedNumber value={readingPct} format={(value) => `${Math.round(value)}%`} className="metric-pct" />
              </div>
              <div className="meter" aria-hidden="true">
                <div className={`meter-fill ${readingPct >= 100 ? 'is-full' : ''}`} style={{ width: `${readingPct}%` }} />
              </div>
              <div className="quick-grid cols-3">
                <button
                  type="button"
                  className="quick-btn quick-btn-primary"
                  onClick={() => logReading(readingPages + 1)}
                  disabled={locked}
                >
                  +1
                </button>
                <button type="button" className="quick-btn" onClick={() => logReading(readingPages + 5)} disabled={locked}>
                  +5
                </button>
                <button type="button" className="quick-btn" onClick={() => logReading(readingPages + 10)} disabled={locked}>
                  +10
                </button>
              </div>
              {readingPages > 0 && (
                <div className="metric-links">
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => logReading(readingPages - 1)}
                    disabled={locked}
                  >
                    Undo one
                  </button>
                  <button type="button" className="link-btn" onClick={() => logReading(0)} disabled={locked}>
                    Reset
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="metric-unset">
              <p className="empty-text">Choose a pages-per-day goal, then log what you read with the quick buttons.</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGoalEditor('reading')}>
                Set reading goal
              </button>
            </div>
          )}
        </section>

        <section className="card metric-card" aria-labelledby="nutrition-title">
          <div className="card-head">
            <div className="card-title-wrap">
              <span className="card-icon" aria-hidden="true">
                <Apple size={17} />
              </span>
              <div>
                <h2 id="nutrition-title" className="card-title">
                  Nutrition
                </h2>
                <p className="card-sub">
                  {hasMacroGoal
                    ? `Daily goals${calorieGoal !== null ? ` · ${calorieGoal.toLocaleString()} kcal` : ''}${
                        proteinGoal !== null ? ` · ${proteinGoal}g protein` : ''
                      }`
                    : 'Calories & protein'}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={() => setGoalEditor('nutrition')}
              aria-label="Edit nutrition goals"
              title="Edit nutrition goals"
            >
              <SlidersHorizontal size={15} />
            </button>
          </div>

          {hasMacroGoal ? (
            <>
              <div className="metric-main">
                <div className="metric-value">
                  <span className="metric-big">{primaryNutrition.value}</span>
                  <span className="metric-unit">{primaryNutrition.unit}</span>
                </div>
                <span className="metric-pct">{Math.round(primaryNutrition.pct)}%</span>
              </div>
              <div className="meter" aria-hidden="true">
                <div
                  className={`meter-fill ${primaryNutrition.pct >= 100 ? 'is-full' : ''}`}
                  style={{ width: `${primaryNutrition.pct}%` }}
                />
              </div>
              {calorieGoal !== null && proteinGoal !== null && (
                <div className="ov-macro-row">
                  <div className="ov-macro-head">
                    <span>Protein</span>
                    <span>
                      {formatNum(nutrition.protein, 1)} / {proteinGoal} g
                    </span>
                  </div>
                  <div className="meter" aria-hidden="true">
                    <div
                      className={`meter-fill ${proteinPct >= 100 ? 'is-full' : ''}`}
                      style={{ width: `${proteinPct}%` }}
                    />
                  </div>
                </div>
              )}
              <div className="metric-links ov-nutrition-links">
                <span className="ov-nutrition-summary">
                  {nutrition.entries.length === 0
                    ? 'No food logged yet.'
                    : `${nutrition.entries.length} ${nutrition.entries.length === 1 ? 'item' : 'items'} logged`}
                </span>
                <button type="button" className="link-btn" onClick={() => onNavigate('fitness')}>
                  Open nutrition log
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <div className="metric-unset">
              <p className="empty-text">
                Set daily calorie and protein goals. Then describe meals in plain English on the Fitness & Nutrition
                page to log them here.
              </p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGoalEditor('nutrition')}>
                Set nutrition goals
              </button>
            </div>
          )}
        </section>

        <section className="card body-card" aria-labelledby="sleep-title">
          <div className="card-head">
            <div className="card-title-wrap">
              <span className="card-icon" aria-hidden="true">
                <Moon size={17} />
              </span>
              <div>
                <h2 id="sleep-title" className="card-title">
                  Sleep
                </h2>
                <p className="card-sub">Target · 7.5 hours or more</p>
              </div>
            </div>
            <span className={`status-pill ${sleepMet ? 'is-met' : sleepHours !== null ? 'is-miss' : ''}`}>
              {sleepMet ? (
                <>
                  <Check size={12} strokeWidth={2.8} aria-hidden="true" />
                  Met
                </>
              ) : sleepHours === null ? (
                'Not logged'
              ) : (
                'Below target'
              )}
            </span>
          </div>

          <div className="body-metric">
            <div className="body-number">
              <span className="metric-big">{sleepHours !== null ? formatNum(sleepHours, 2) : '—'}</span>
              <span className="metric-unit">{sleepHours !== null ? 'hours slept' : 'hours'}</span>
            </div>
            <label className="num-field">
              <span className="num-field-label">Log sleep</span>
              <span className="num-field-box">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={24}
                  step={0.5}
                  value={sleepDraft}
                  placeholder="0.0"
                  onChange={(event) => setSleepDraft(event.target.value)}
                  onBlur={() => void commitSleep()}
                  onKeyDown={blurOnEnter}
                  onFocus={(event) => event.currentTarget.select()}
                  disabled={locked}
                />
                <span>h</span>
              </span>
            </label>
          </div>
          <div className="meter" aria-hidden="true">
            <div className={`meter-fill ${sleepMet ? 'is-full' : ''}`} style={{ width: `${sleepMeter}%` }} />
          </div>
          <p className="widget-note">
            {sleepMet
              ? 'Target met. Good sleep is doing some of the work for you.'
              : sleepHours === null
                ? 'Log last night’s sleep to check it against the 7.5 hour target.'
                : `${formatNum(Math.max(0, 7.5 - sleepHours), 2)}h short of the target.`}
          </p>
        </section>

        <section className="card body-card" aria-labelledby="screen-title">
          <div className="card-head">
            <div className="card-title-wrap">
              <span className="card-icon" aria-hidden="true">
                <Monitor size={17} />
              </span>
              <div>
                <h2 id="screen-title" className="card-title">
                  Screen time
                </h2>
                <p className="card-sub">
                  {hasScreenGoal
                    ? demoShowcase
                      ? `Limit · max ${screenGoalShort}`
                      : `Limit · max ${formatNum(screenGoalMin / 60, 2)} hours`
                    : 'Daily limit'}
                </p>
              </div>
            </div>
            <div className="head-actions">
              <span className={`status-pill ${screenMet ? 'is-met' : screenActualMin !== null && hasScreenGoal ? 'is-miss' : ''}`}>
                {screenMet ? (
                  <>
                    <Check size={12} strokeWidth={2.8} aria-hidden="true" />
                    Within limit
                  </>
                ) : !hasScreenGoal ? (
                  'No limit'
                ) : screenActualMin === null ? (
                  'Not logged'
                ) : (
                  'Over limit'
                )}
              </span>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                onClick={() => setGoalEditor('screen')}
                aria-label="Edit screen time limit"
                title="Edit screen time limit"
              >
                <SlidersHorizontal size={15} />
              </button>
            </div>
          </div>

          <div className="body-metric">
            <div className="body-number">
              <span className="metric-big">
                {screenActualMin !== null
                  ? demoShowcase
                    ? `${Math.round(screenActualMin)}m`
                    : formatNum(screenActualMin / 60, 2)
                  : '—'}
              </span>
              <span className="metric-unit">
                {hasScreenGoal
                  ? demoShowcase
                    ? `today · max ${screenGoalShort}`
                    : `hours · max ${formatNum(screenGoalMin / 60, 2)}h`
                  : screenActualMin !== null
                    ? 'hours today'
                    : 'hours'}
              </span>
            </div>
            <label className="num-field">
              <span className="num-field-label">Log screen time</span>
              <span className="num-field-box">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={24}
                  step={0.25}
                  value={screenDraft}
                  placeholder="0.0"
                  onChange={(event) => setScreenDraft(event.target.value)}
                  onBlur={() => void commitScreen()}
                  onKeyDown={blurOnEnter}
                  onFocus={(event) => event.currentTarget.select()}
                  disabled={locked}
                />
                <span>h</span>
              </span>
            </label>
          </div>
          <div className="meter" aria-hidden="true">
            <div
              className={`meter-fill ${screenMet ? 'is-full' : ''} ${screenActualMin !== null && hasScreenGoal && !screenMet ? 'is-over' : ''}`}
              style={{ width: `${screenMeter}%` }}
            />
          </div>
          <p className="widget-note">
            {!hasScreenGoal
              ? 'Set a daily limit with the settings icon to activate this goal.'
              : screenActualMin === null
                ? 'Log today’s screen time to check it against your limit.'
                : screenMet
                  ? 'Within your limit. The goal is complete.'
                  : `Over by ${formatNum(screenOverMin / 60, 2)}h. A fresh start tomorrow.`}
          </p>
        </section>
      </div>

      <EveningCheckinCard date={selectedDate} checkin={day.checkin ?? null} onDayUpdate={onDayUpdate} />

      {goalEditor === 'water' && (
        <GoalModals.Water date={selectedDate} settings={settings} onClose={() => setGoalEditor(null)} onSaved={onDayUpdate} />
      )}
      {goalEditor === 'reading' && (
        <GoalModals.Reading date={selectedDate} settings={settings} onClose={() => setGoalEditor(null)} onSaved={onDayUpdate} />
      )}
      {goalEditor === 'screen' && (
        <GoalModals.Screen date={selectedDate} settings={settings} onClose={() => setGoalEditor(null)} onSaved={onDayUpdate} />
      )}
      {goalEditor === 'nutrition' && (
        <GoalModals.Nutrition date={selectedDate} settings={settings} onClose={() => setGoalEditor(null)} onSaved={onDayUpdate} />
      )}

      {milestoneOpen && (
        <Modal
          open
          title="Milestone countdown"
          description="Set one target event. The countdown shows in your Overview header."
          onClose={() => {
            if (!milestoneBusy) setMilestoneOpen(false);
          }}
          size="md"
        >
          <form className="form-stack" onSubmit={handleMilestoneSubmit} noValidate>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Event name</span>
                <span className="input-wrap">
                  <input
                    type="text"
                    value={milestoneName}
                    maxLength={60}
                    placeholder="e.g. GCSEs"
                    onChange={(event) => {
                      setMilestoneName(event.target.value);
                      if (milestoneError) setMilestoneError(null);
                    }}
                    disabled={milestoneBusy}
                    autoFocus
                  />
                </span>
              </label>
              <label className="field">
                <span className="field-label">Target date</span>
                <span className="input-wrap">
                  <input
                    type="date"
                    value={milestoneDate}
                    onChange={(event) => {
                      setMilestoneDate(event.target.value);
                      if (milestoneError) setMilestoneError(null);
                    }}
                    disabled={milestoneBusy}
                  />
                </span>
              </label>
            </div>
            <p className="form-hint">
              The countdown shows months, weeks and days when far away, weeks and days under a month, and days left in the
              final week.
            </p>
            {milestoneError && (
              <div className="form-error" role="alert">
                {milestoneError}
              </div>
            )}
            <div className="modal-actions">
              <div>
                {milestone && (
                  <button
                    type="button"
                    className="btn btn-quiet btn-danger-text"
                    onClick={() => void removeMilestone()}
                    disabled={milestoneBusy}
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="modal-actions-right">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setMilestoneOpen(false)}
                  disabled={milestoneBusy}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={milestoneBusy}>
                  {milestoneBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                  Save countdown
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
