import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Hourglass,
  Loader2,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Target,
  Timer as TimerIcon,
  Trash2,
  Watch,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { playCompletionChime, primeCompletionChime } from '../lib/chime';
import { Modal } from '../components/Modal';
import { ScratchpadCard } from '../components/ScratchpadCard';
import { StudyReflectionModal, type ReflectionPrompt } from '../components/StudyReflectionModal';
import { StudySounds } from '../components/StudySounds';
import { SubjectsModal } from '../components/SubjectsModal';
import { useToast } from '../components/Toast';
import {
  formatClockLong,
  formatDuration,
  formatMediumDate,
  formatNum,
  formatSessionTime,
  isToday,
} from '../lib/date';
import {
  STUDY_BACKGROUNDS,
  safeStudyBackground,
  safeSubjectColor,
  type StudyBackground,
} from '../lib/study';
import type { DayBundle, DayResponse, StudyColor, StudySession, StudySubject } from '../types';

interface StudyPageProps {
  day: DayBundle;
  selectedDate: string;
  onDayUpdate: (day: DayBundle) => void;
  userId: number;
}

type TimerKind = 'countdown' | 'stopwatch';

const RING_RADIUS = 92;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const DEFAULT_MINUTES = 25;
const MAX_MINUTES = 12 * 60;
const DURATION_PRESETS = [
  { label: '25m', hours: 0, minutes: 25 },
  { label: '45m', hours: 0, minutes: 45 },
  { label: '1h', hours: 1, minutes: 0 },
  { label: '1h 30m', hours: 1, minutes: 30 },
  { label: '2h', hours: 2, minutes: 0 },
];

function sessionModeLabel(mode: StudySession['mode']): string {
  if (mode === 'countdown') return 'Countdown';
  if (mode === 'stopwatch') return 'Stopwatch';
  return 'Manual';
}

function BackgroundDecor({ background }: { background: StudyBackground }) {
  if (background === 'rain') {
    return (
      <div className="study-bg study-bg-rain" aria-hidden="true">
        <div className="bg-rain">
          {Array.from({ length: 24 }, (_, index) => (
            <span
              key={index}
              className="bg-drop"
              style={{
                left: `${(index * 37 + 9) % 100}%`,
                animationDelay: `-${((index * 7) % 90) / 10}s`,
                animationDuration: `${5 + (index % 5) * 0.9}s`,
                width: `${1 + (index % 3)}px`,
                height: `${16 + (index % 5) * 7}px`,
              }}
            />
          ))}
        </div>
      </div>
    );
  }
  if (background === 'lofi') {
    return (
      <div className="study-bg study-bg-lofi" aria-hidden="true">
        <div className="bg-lofi">
          <span className="lofi-window" />
          <span className="lofi-lamp" />
          <span className="lofi-glow" />
          <div className="lofi-dust">
            {Array.from({ length: 18 }, (_, index) => (
              <span
                key={index}
                style={{
                  left: `${(index * 29 + 5) % 100}%`,
                  top: `${(index * 47 + 13) % 100}%`,
                  animationDelay: `-${index % 7}s`,
                  animationDuration: `${7 + (index % 5) * 2}s`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (background === 'night') {
    return (
      <div className="study-bg study-bg-night" aria-hidden="true">
        <div className="bg-night">
          <span className="night-moon" />
          <div className="night-stars">
            {Array.from({ length: 38 }, (_, index) => (
              <span
                key={index}
                className={index % 4 === 0 ? 'is-bright' : ''}
                style={{
                  left: `${(index * 53 + 7) % 100}%`,
                  top: `${(index * 31 + 11) % 86}%`,
                  animationDelay: `-${((index * 13) % 80) / 10}s`,
                  animationDuration: `${3 + (index % 6)}s`,
                  width: `${1 + (index % 3)}px`,
                  height: `${1 + (index % 3)}px`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }
  return <div className={`study-bg study-bg-${background}`} aria-hidden="true" />;
}

export function StudyPage({ day, selectedDate, onDayUpdate, userId }: StudyPageProps) {
  const { notify } = useToast();

  const [subjects, setSubjects] = useState<StudySubject[]>([]);
  const [subjectsLoading, setSubjectsLoading] = useState(true);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [subjectReloadNonce, setSubjectReloadNonce] = useState(0);
  const [subjectsOpen, setSubjectsOpen] = useState(false);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);

  const [kind, setKind] = useState<TimerKind>('countdown');
  const [durationMin, setDurationMin] = useState(DEFAULT_MINUTES);
  const [hoursDraft, setHoursDraft] = useState('0');
  const [minutesDraft, setMinutesDraft] = useState(String(DEFAULT_MINUTES));
  const [durationError, setDurationError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(DEFAULT_MINUTES * 60);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const endAtRef = useRef(0);
  const stopStartRef = useRef(0);
  const finishGuard = useRef(false);
  const baseTitleRef = useRef(typeof document !== 'undefined' ? document.title : 'Cindell — Personal OS');

  const [background, setBackground] = useState<StudyBackground>(() => {
    try {
      return safeStudyBackground(localStorage.getItem(`cadence-study-bg-${userId}`));
    } catch {
      return 'clean';
    }
  });

  const [targetOpen, setTargetOpen] = useState(false);
  const [targetDraft, setTargetDraft] = useState('60');
  const [targetBusy, setTargetBusy] = useState(false);
  const [targetError, setTargetError] = useState<string | null>(null);

  const [logOpen, setLogOpen] = useState(false);
  const [logMinutes, setLogMinutes] = useState('25');
  const [logLabel, setLogLabel] = useState('');
  const [logSubjectId, setLogSubjectId] = useState('');
  const [logBusy, setLogBusy] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [reflectionPrompt, setReflectionPrompt] = useState<ReflectionPrompt | null>(null);

  const sessions = day.study.sessions;
  const studyMinutes = day.study.minutes;
  const target = day.study.targetMin;
  const targetPct = target && target > 0 ? Math.min(100, (studyMinutes / target) * 100) : 0;
  const targetMet = target !== null && studyMinutes >= target;

  const selectedSubject = subjects.find((subject) => subject.id === selectedSubjectId) ?? null;
  const totalSeconds = durationMin * 60;
  const displaySeconds = kind === 'countdown' ? remaining : elapsed;
  const timeText = formatClockLong(displaySeconds);
  const liveElapsed = kind === 'countdown' ? Math.max(0, totalSeconds - remaining) : elapsed;
  const ringProgress =
    kind === 'countdown'
      ? totalSeconds > 0
        ? Math.min(1, liveElapsed / totalSeconds)
        : 0
      : Math.min(1, (elapsed % 3600) / 3600);
  const canFinishCountdown = kind === 'countdown' && !completing && liveElapsed >= 60 && remaining > 0;
  const canSaveStopwatch = kind === 'stopwatch' && !completing && elapsed >= 1;
  const startLabel = running
    ? 'Pause'
    : kind === 'countdown'
      ? remaining > 0 && remaining < totalSeconds
        ? 'Resume'
        : 'Start countdown'
      : elapsed > 0
        ? 'Resume'
        : 'Start stopwatch';
  const startDisabled =
    completing || !selectedSubject || (kind === 'countdown' && (Boolean(durationError) || durationMin < 1));
  const caption = completing
    ? 'Saving session…'
    : running && selectedSubject
      ? selectedSubject.name
      : kind === 'countdown'
        ? durationError
          ? 'Check the duration'
          : `${formatDuration(durationMin)} set`
        : 'Open stopwatch';

  useEffect(() => {
    try {
      localStorage.setItem(`cadence-study-bg-${userId}`, background);
    } catch {
      // The backdrop still works for this session if storage is blocked.
    }
  }, [background, userId]);

  // Load the signed-in user's subjects. They start empty on purpose.
  useEffect(() => {
    let cancelled = false;
    setSubjectsLoading(true);
    setSubjectsError(null);
    api<{ subjects: StudySubject[] }>('/api/subjects')
      .then((response) => {
        if (cancelled) return;
        setSubjects(
          response.subjects.map((subject) => ({ ...subject, color: safeSubjectColor(subject.color) as StudyColor }))
        );
      })
      .catch((error) => {
        if (cancelled) return;
        setSubjectsError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setSubjectsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, subjectReloadNonce]);

  // A running timer belongs to one date. Changing the date puts the timer back to its start.
  useEffect(() => {
    setRunning(false);
    finishGuard.current = false;
    endAtRef.current = 0;
    stopStartRef.current = 0;
    setRemaining(durationMin * 60);
    setElapsed(0);
    setLastSaved(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (kind === 'countdown') {
        setRemaining(Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000)));
      } else {
        setElapsed(Math.max(0, Math.floor((Date.now() - stopStartRef.current) / 1000)));
      }
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [running, kind]);

  // Show the live timer in the browser tab while it runs. Restore the app title when it stops.
  useEffect(() => {
    const baseTitle = baseTitleRef.current;
    if (running && selectedSubject) {
      document.title = `${timeText} • ${selectedSubject.name} — Study`;
    } else {
      document.title = baseTitle;
    }
    return () => {
      document.title = baseTitle;
    };
  }, [running, timeText, selectedSubject]);

  async function persistSession({
    minutes,
    mode,
    subject,
    message,
  }: {
    minutes: number;
    mode: 'countdown' | 'stopwatch';
    subject: StudySubject;
    message: string;
  }): Promise<boolean> {
    setCompleting(true);
    try {
      const response = await api<DayResponse & { sessionId?: number }>('/api/study/sessions', {
        method: 'POST',
        body: { date: selectedDate, minutes, subjectId: subject.id, mode },
      });
      onDayUpdate(response.day);
      setLastSaved(message);
      notify(message, 'success');
      setReflectionPrompt({
        sessionId: response.sessionId ?? null,
        date: selectedDate,
        subjectName: subject.name,
        minutes,
        mode,
      });
      return true;
    } catch (error) {
      notify(errorMessage(error), 'error');
      setLastSaved(null);
      return false;
    } finally {
      setCompleting(false);
    }
  }

  // Save automatically when a countdown reaches zero.
  useEffect(() => {
    if (kind !== 'countdown' || !running || remaining > 0 || finishGuard.current) return;
    finishGuard.current = true;
    setRunning(false);
    const subject = selectedSubject;
    const minutes = durationMin;
    if (!subject) {
      setRemaining(minutes * 60);
      finishGuard.current = false;
      notify('Choose a subject first.', 'error');
      return;
    }
    playCompletionChime();
    void persistSession({
      minutes,
      mode: 'countdown',
      subject,
      message: `Focus session saved · ${minutes} min.`,
    }).finally(() => {
      setRemaining(minutes * 60);
      finishGuard.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, running, remaining, durationMin, selectedSubject]);

  function clearTimer() {
    setRunning(false);
    finishGuard.current = false;
    endAtRef.current = 0;
    stopStartRef.current = 0;
  }

  function switchKind(nextKind: TimerKind) {
    if (running || completing || nextKind === kind) return;
    clearTimer();
    setKind(nextKind);
    setRemaining(durationMin * 60);
    setElapsed(0);
    setLastSaved(null);
  }

  function applyPreset(hours: number, minutes: number) {
    if (running || completing) return;
    const total = hours * 60 + minutes;
    setHoursDraft(String(hours));
    setMinutesDraft(String(minutes));
    setDurationError(null);
    setDurationMin(total);
    setRemaining(total * 60);
    setLastSaved(null);
  }

  function updateDuration(nextHours: string, nextMinutes: string) {
    if (running || completing) return;
    setHoursDraft(nextHours);
    setMinutesDraft(nextMinutes);
    const hoursNumber = Number(nextHours);
    const minutesNumber = Number(nextMinutes);
    const validHours = nextHours.trim() !== '' && Number.isInteger(hoursNumber) && hoursNumber >= 0 && hoursNumber <= 12;
    const validMinutes =
      nextMinutes.trim() !== '' && Number.isInteger(minutesNumber) && minutesNumber >= 0 && minutesNumber <= 59;
    if (!validHours || !validMinutes) {
      setDurationError('Use whole hours (0–12) and minutes (0–59).');
      return;
    }
    const total = hoursNumber * 60 + minutesNumber;
    if (total < 1 || total > MAX_MINUTES) {
      setDurationError('Choose a duration between 1 minute and 12 hours.');
      return;
    }
    setDurationError(null);
    setDurationMin(total);
    setRemaining(total * 60);
    setLastSaved(null);
  }

  function handleStart() {
    if (completing || !selectedSubject || finishGuard.current) return;
    primeCompletionChime();
    if (kind === 'countdown') {
      if (durationError || durationMin < 1) return;
      const seconds = remaining > 0 ? remaining : totalSeconds;
      if (remaining <= 0) setRemaining(totalSeconds);
      endAtRef.current = Date.now() + seconds * 1000;
    } else {
      stopStartRef.current = Date.now() - elapsed * 1000;
    }
    setLastSaved(null);
    setRunning(true);
  }

  function handlePause() {
    if (completing) return;
    if (kind === 'countdown') {
      const next = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      if (next <= 0) {
        setRemaining(0);
        return;
      }
      setRemaining(next);
      setRunning(false);
    } else {
      setElapsed(Math.max(0, Math.floor((Date.now() - stopStartRef.current) / 1000)));
      setRunning(false);
    }
  }

  function handleReset() {
    if (completing) return;
    clearTimer();
    setRemaining(durationMin * 60);
    setElapsed(0);
    setLastSaved(null);
  }

  function handleFinishCountdown() {
    if (completing || finishGuard.current || !selectedSubject) return;
    const liveRemaining = running ? Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000)) : remaining;
    const elapsedSeconds = Math.max(0, totalSeconds - liveRemaining);
    if (elapsedSeconds < 60) return;
    const minutes = Math.max(1, Math.min(durationMin, Math.round(elapsedSeconds / 60)));
    const subject = selectedSubject;
    finishGuard.current = true;
    setRunning(false);
    setLastSaved(null);
    void persistSession({
      minutes,
      mode: 'countdown',
      subject,
      message: `Focus session saved · ${minutes} min.`,
    }).finally(() => {
      setRemaining(durationMin * 60);
      finishGuard.current = false;
    });
  }

  function handleSaveStopwatch() {
    if (completing || finishGuard.current || !selectedSubject) return;
    const liveSeconds = running
      ? Math.max(0, Math.floor((Date.now() - stopStartRef.current) / 1000))
      : elapsed;
    if (liveSeconds < 1) return;
    const minutes = Math.max(1, Math.ceil(liveSeconds / 60));
    const subject = selectedSubject;
    finishGuard.current = true;
    setRunning(false);
    setElapsed(liveSeconds);
    setLastSaved(null);
    void persistSession({
      minutes,
      mode: 'stopwatch',
      subject,
      message: `Stopwatch saved · ${minutes} min.`,
    }).finally(() => {
      setElapsed(0);
      finishGuard.current = false;
    });
  }

  function handleSubjectCreated(subject: StudySubject) {
    setSubjects((current) => [...current, subject]);
    setSelectedSubjectId((current) => current ?? subject.id);
  }

  function handleSubjectUpdated(subject: StudySubject) {
    setSubjects((current) => current.map((entry) => (entry.id === subject.id ? subject : entry)));
  }

  function handleSubjectDeleted(id: number) {
    setSubjects((current) => current.filter((entry) => entry.id !== id));
    setSelectedSubjectId((current) => (current === id ? null : current));
  }

  async function saveTarget(nextValue: number | null) {
    if (targetBusy) return;
    setTargetBusy(true);
    setTargetError(null);
    try {
      const response = await api<DayResponse>('/api/settings', {
        method: 'PUT',
        body: { date: selectedDate, studyTargetMin: nextValue },
      });
      onDayUpdate(response.day);
      setTargetOpen(false);
      notify(nextValue === null ? 'Study target removed.' : 'Daily study target updated.', 'success');
    } catch (error) {
      setTargetError(errorMessage(error));
    } finally {
      setTargetBusy(false);
    }
  }

  function handleTargetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(targetDraft);
    if (!Number.isInteger(value) || value < 5 || value > 1440) {
      setTargetError('Enter a whole number of minutes between 5 and 1440.');
      return;
    }
    void saveTarget(value);
  }

  function openTargetModal() {
    setTargetDraft(target !== null ? String(target) : '60');
    setTargetError(null);
    setTargetOpen(true);
  }

  function openLogModal() {
    setLogMinutes('25');
    setLogLabel('');
    setLogSubjectId('');
    setLogError(null);
    setLogOpen(true);
  }

  async function handleLogSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (logBusy) return;
    const minutes = Number(logMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      setLogError('Enter a whole number of minutes between 1 and 1440.');
      return;
    }
    setLogBusy(true);
    setLogError(null);
    try {
      const response = await api<DayResponse>('/api/study/sessions', {
        method: 'POST',
        body: {
          date: selectedDate,
          minutes,
          subjectId: logSubjectId ? Number(logSubjectId) : null,
          label: logLabel.trim() || undefined,
          mode: 'manual',
        },
      });
      onDayUpdate(response.day);
      setLogOpen(false);
      notify(`${minutes} min added to your study log.`, 'success');
    } catch (error) {
      setLogError(errorMessage(error));
    } finally {
      setLogBusy(false);
    }
  }

  async function handleDeleteSession(id: number) {
    if (deletingId !== null) return;
    setDeletingId(id);
    try {
      const response = await api<DayResponse>(`/api/study/sessions/${id}?date=${encodeURIComponent(selectedDate)}`, {
        method: 'DELETE',
      });
      onDayUpdate(response.day);
      notify('Study session removed.', 'default');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="page study-page" data-bg={background}>
      <BackgroundDecor background={background} />
      <div className="study-content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Study &amp; focus</p>
            <h1 className="page-title">Protect your attention.</h1>
            <p className="page-subtitle">
              Run a custom countdown or an open stopwatch, choose a subject, and shape the room around your focus.
            </p>
          </div>
          <div className="page-stats">
            <div className="page-stat">
              <span className="page-stat-value">{formatNum(studyMinutes, 0)}</span>
              <span className="page-stat-label">minutes logged</span>
            </div>
            <div className="page-stat">
              <span className="page-stat-value">{sessions.length}</span>
              <span className="page-stat-label">{sessions.length === 1 ? 'session' : 'sessions'}</span>
            </div>
          </div>
        </div>

        <div className="study-layout">
          <div className="study-main">
            <section className="card timer-card" aria-labelledby="timer-title">
              <div className="card-head">
                <div className="card-title-wrap">
                  <span className="card-icon" aria-hidden="true">
                    <TimerIcon size={17} />
                  </span>
                  <div>
                    <h2 id="timer-title" className="card-title">
                      Focus timer
                    </h2>
                    <p className="card-sub">One block at a time. The timer keeps running if you visit another page.</p>
                  </div>
                </div>
                <span className="soft-pill">{isToday(selectedDate) ? 'Today' : formatMediumDate(selectedDate)}</span>
              </div>

              <div className="timer-kind-tabs" role="tablist" aria-label="Timer type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={kind === 'countdown'}
                  className={`timer-kind-tab ${kind === 'countdown' ? 'is-active' : ''}`}
                  onClick={() => switchKind('countdown')}
                  disabled={running || completing}
                  title={running ? 'Pause or reset the timer before switching modes' : undefined}
                >
                  <Hourglass size={15} aria-hidden="true" />
                  Countdown
                  <span className="timer-kind-meta">Custom time</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={kind === 'stopwatch'}
                  className={`timer-kind-tab ${kind === 'stopwatch' ? 'is-active' : ''}`}
                  onClick={() => switchKind('stopwatch')}
                  disabled={running || completing}
                  title={running ? 'Pause or reset the timer before switching modes' : undefined}
                >
                  <Watch size={15} aria-hidden="true" />
                  Stopwatch
                  <span className="timer-kind-meta">Counts up</span>
                </button>
              </div>

              <div className="subject-picker">
                <div className="subject-picker-head">
                  <span className="field-label">Subject</span>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setSubjectsOpen(true)}
                    disabled={running || completing}
                  >
                    <Settings2 size={12} aria-hidden="true" />
                    Manage subjects
                  </button>
                </div>
                {subjectsLoading ? (
                  <span className="subject-loading">
                    <Loader2 size={14} className="spin" aria-hidden="true" />
                    Loading subjects…
                  </span>
                ) : subjectsError ? (
                  <div className="subject-empty">
                    <span>{subjectsError}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSubjectReloadNonce((value) => value + 1)}
                    >
                      Try again
                    </button>
                  </div>
                ) : subjects.length === 0 ? (
                  <div className="subject-empty">
                    <span>No subjects yet. Add one before you start a session.</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSubjectsOpen(true)}
                    >
                      <Plus size={14} aria-hidden="true" />
                      Add subject
                    </button>
                  </div>
                ) : (
                  <div className="subject-chips" role="group" aria-label="Choose a subject">
                    {subjects.map((subject) => (
                      <button
                        key={subject.id}
                        type="button"
                        className={`subject-chip ${selectedSubjectId === subject.id ? 'is-active' : ''}`}
                        data-subject-color={safeSubjectColor(subject.color)}
                        aria-pressed={selectedSubjectId === subject.id}
                        onClick={() => setSelectedSubjectId(subject.id)}
                        disabled={running || completing}
                      >
                        <span className="subject-chip-dot" aria-hidden="true" />
                        {subject.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {kind === 'countdown' ? (
                <div className="countdown-config">
                  <div className="duration-row">
                    <label className="duration-field">
                      <span className="field-label">Hours</span>
                      <span className="duration-box">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={12}
                          step={1}
                          value={hoursDraft}
                          onChange={(event) => updateDuration(event.target.value, minutesDraft)}
                          disabled={running || completing}
                          aria-label="Countdown hours"
                        />
                        <span>h</span>
                      </span>
                    </label>
                    <span className="duration-colon" aria-hidden="true">
                      :
                    </span>
                    <label className="duration-field">
                      <span className="field-label">Minutes</span>
                      <span className="duration-box">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={59}
                          step={1}
                          value={minutesDraft}
                          onChange={(event) => updateDuration(hoursDraft, event.target.value)}
                          disabled={running || completing}
                          aria-label="Countdown minutes"
                        />
                        <span>m</span>
                      </span>
                    </label>
                    <div className="duration-presets" role="group" aria-label="Quick durations">
                      {DURATION_PRESETS.map((preset) => {
                        const total = preset.hours * 60 + preset.minutes;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            className={`duration-preset ${durationMin === total && !durationError ? 'is-active' : ''}`}
                            aria-pressed={durationMin === total && !durationError}
                            onClick={() => applyPreset(preset.hours, preset.minutes)}
                            disabled={running || completing}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {durationError && (
                    <p className="inline-error" role="alert">
                      {durationError}
                    </p>
                  )}
                </div>
              ) : (
                <p className="stopwatch-note">
                  Stopwatch counts up with no limit. Pause, then save the session when you finish.
                </p>
              )}

              <div className="timer-dial" data-mode={kind}>
                {lastSaved && !running && !completing && (
                  <div className="timer-banner" role="status">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {lastSaved}
                  </div>
                )}

                <div className="timer-ring-wrap">
                  <svg className="timer-ring" viewBox="0 0 220 220" aria-hidden="true">
                    <circle className="timer-ring-track" cx="110" cy="110" r={RING_RADIUS} />
                    <circle
                      className="timer-ring-progress"
                      cx="110"
                      cy="110"
                      r={RING_RADIUS}
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={RING_CIRCUMFERENCE * (1 - ringProgress)}
                    />
                  </svg>
                  <div className="timer-center">
                    <span className="timer-mode-label">{kind === 'countdown' ? 'Countdown' : 'Stopwatch'}</span>
                    <span className={`timer-time ${timeText.length > 5 ? 'is-long' : ''}`} aria-live="off">
                      {timeText}
                    </span>
                    <span className="timer-caption">{caption}</span>
                  </div>
                </div>

                <div className="timer-controls">
                  <button
                    type="button"
                    className="btn btn-primary btn-lg timer-main-btn"
                    onClick={running ? handlePause : handleStart}
                    disabled={startDisabled}
                    title={!selectedSubject ? 'Add and choose a subject first' : durationError ?? undefined}
                  >
                    {running ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
                    {completing ? 'Saving…' : startLabel}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-icon-lg"
                    onClick={handleReset}
                    aria-label="Reset timer"
                    title="Reset timer"
                    disabled={completing}
                  >
                    <RotateCcw size={17} aria-hidden="true" />
                  </button>
                  {canFinishCountdown && (
                    <button
                      type="button"
                      className="btn btn-ghost timer-finish"
                      onClick={handleFinishCountdown}
                      disabled={completing}
                    >
                      Log {Math.max(1, Math.round(liveElapsed / 60))} min &amp; finish
                    </button>
                  )}
                  {canSaveStopwatch && (
                    <button
                      type="button"
                      className="btn btn-ghost timer-finish"
                      onClick={handleSaveStopwatch}
                      disabled={completing}
                    >
                      Save session
                    </button>
                  )}
                </div>
                <p className="timer-foot">
                  Logs to {isToday(selectedDate) ? 'today' : formatMediumDate(selectedDate)} · Completed sessions add to your daily study target on Overview.
                </p>
              </div>
            </section>

            <StudySounds />
          </div>

          <div className="study-side">
            <ScratchpadCard variant="study" />

            <section className="card target-card" aria-labelledby="target-title">
              <div className="card-head">
                <div className="card-title-wrap">
                  <span className="card-icon" aria-hidden="true">
                    <Target size={17} />
                  </span>
                  <div>
                    <h2 id="target-title" className="card-title">
                      Daily study target
                    </h2>
                    <p className="card-sub">{formatMediumDate(selectedDate)} · counts on Overview</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={openTargetModal}
                  aria-label="Edit study target"
                  title="Edit study target"
                >
                  <SlidersHorizontal size={15} />
                </button>
              </div>

              {target !== null ? (
                <>
                  <div className="metric-main">
                    <div className="metric-value">
                      <AnimatedNumber value={studyMinutes} format={(value) => formatNum(value, 0)} className="metric-big" />
                      <span className="metric-unit">/ {target} min</span>
                    </div>
                    <AnimatedNumber value={targetPct} format={(value) => `${Math.round(value)}%`} className="metric-pct" />
                  </div>
                  <div className="meter" aria-hidden="true">
                    <div className={`meter-fill ${targetMet ? 'is-full' : ''}`} style={{ width: `${targetPct}%` }} />
                  </div>
                  <div className="target-foot">
                    <span className={`status-pill ${targetMet ? 'is-met' : ''}`}>
                      {targetMet ? (
                        <>
                          <CheckCircle2 size={12} aria-hidden="true" /> Target met
                        </>
                      ) : (
                        `${formatNum(Math.max(0, target - studyMinutes), 0)} min to go`
                      )}
                    </span>
                    <button type="button" className="link-btn" onClick={openTargetModal}>
                      Edit target
                    </button>
                  </div>
                </>
              ) : (
                <div className="card-empty card-empty-compact">
                  <span className="empty-icon" aria-hidden="true">
                    <Target size={21} />
                  </span>
                  <p className="empty-title">No study target yet</p>
                  <p className="empty-text">
                    Set a daily minutes target to make study count toward your master progress on Overview.
                  </p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={openTargetModal}>
                    Set study target
                  </button>
                </div>
              )}
            </section>

            <section className="card bg-card" aria-labelledby="bg-title">
              <div className="card-head">
                <div className="card-title-wrap">
                  <span className="card-icon" aria-hidden="true">
                    <Palette size={17} />
                  </span>
                  <div>
                    <h2 id="bg-title" className="card-title">
                      Background
                    </h2>
                    <p className="card-sub">Set the room for focus. Text stays sharp.</p>
                  </div>
                </div>
              </div>
              <div className="bg-options" role="group" aria-label="Study background">
                {STUDY_BACKGROUNDS.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    className={`bg-option ${background === option.key ? 'is-active' : ''}`}
                    aria-pressed={background === option.key}
                    onClick={() => setBackground(option.key)}
                  >
                    <span className={`bg-swatch bg-swatch-${option.key}`} aria-hidden="true" />
                    <span className="bg-option-copy">
                      <span className="bg-option-name">{option.label}</span>
                      <span className="bg-option-kind">{option.kind}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="card sessions-card" aria-labelledby="sessions-title">
              <div className="card-head">
                <div className="card-title-wrap">
                  <span className="card-icon" aria-hidden="true">
                    <Clock size={17} />
                  </span>
                  <div>
                    <h2 id="sessions-title" className="card-title">
                      Study log
                    </h2>
                    <p className="card-sub">
                      {sessions.length > 0
                        ? `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} · ${formatNum(studyMinutes, 0)} min total`
                        : 'Saved timer sessions appear here.'}
                    </p>
                  </div>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={openLogModal}>
                  <Plus size={14} aria-hidden="true" />
                  Add session
                </button>
              </div>

              {sessions.length === 0 ? (
                <div className="card-empty card-empty-compact">
                  <span className="empty-icon" aria-hidden="true">
                    <TimerIcon size={21} />
                  </span>
                  <p className="empty-title">Nothing logged yet</p>
                  <p className="empty-text">Finish a focus block, or add a session you completed away from the app.</p>
                </div>
              ) : (
                <ul className="session-list">
                  {sessions.map((session) => {
                    const color = safeSubjectColor(session.subjectColor || undefined);
                    const label = session.subjectName || session.label;
                    return (
                      <li key={session.id} className="session-row">
                        <span
                          className={`session-dot ${session.subjectColor ? '' : 'is-plain'}`}
                          data-subject-color={session.subjectColor ? color : undefined}
                          aria-hidden="true"
                        />
                        <div className="session-copy">
                          <span className="session-label">{label}</span>
                          <span className="session-meta">
                            {sessionModeLabel(session.mode)} · {formatSessionTime(session.createdAt)}
                          </span>
                        </div>
                        <span className="session-minutes">{session.minutes} min</span>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm session-delete"
                          onClick={() => void handleDeleteSession(session.id)}
                          aria-label={`Delete session ${label}`}
                          title="Delete session"
                          disabled={deletingId !== null}
                        >
                          {deletingId === session.id ? (
                            <Loader2 size={14} className="spin" aria-hidden="true" />
                          ) : (
                            <Trash2 size={15} aria-hidden="true" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>

      <SubjectsModal
        open={subjectsOpen}
        subjects={subjects}
        onClose={() => setSubjectsOpen(false)}
        onCreated={handleSubjectCreated}
        onUpdated={handleSubjectUpdated}
        onDeleted={handleSubjectDeleted}
      />

      <Modal
        open={targetOpen}
        title="Daily study target"
        description="How many focused minutes do you want to reach each day? Study counts toward your master progress on Overview once a target is set."
        onClose={() => setTargetOpen(false)}
      >
        <form className="form-stack" onSubmit={handleTargetSubmit} noValidate>
          <label className="field">
            <span className="field-label">Target minutes per day</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="numeric"
                min={5}
                max={1440}
                step={5}
                value={targetDraft}
                onChange={(event) => {
                  setTargetDraft(event.target.value);
                  if (targetError) setTargetError(null);
                }}
                autoFocus
                disabled={targetBusy}
              />
              <span className="input-suffix">min</span>
            </span>
          </label>
          <p className="form-hint">Any target works. You can change it whenever your week changes.</p>
          {targetError && (
            <div className="form-error" role="alert">
              {targetError}
            </div>
          )}
          <div className="modal-actions">
            <div>
              {target !== null && (
                <button
                  type="button"
                  className="btn btn-quiet btn-danger-text"
                  onClick={() => void saveTarget(null)}
                  disabled={targetBusy}
                >
                  Remove target
                </button>
              )}
            </div>
            <div className="modal-actions-right">
              <button type="button" className="btn btn-secondary" onClick={() => setTargetOpen(false)} disabled={targetBusy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={targetBusy}>
                {targetBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                Save target
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={logOpen}
        title="Add a study session"
        description={`Log focus time for ${isToday(selectedDate) ? 'today' : formatMediumDate(selectedDate)}. It will be added to your study total.`}
        onClose={() => setLogOpen(false)}
      >
        <form className="form-stack" onSubmit={handleLogSubmit} noValidate>
          <label className="field">
            <span className="field-label">Minutes</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={1440}
                step={5}
                value={logMinutes}
                onChange={(event) => {
                  setLogMinutes(event.target.value);
                  if (logError) setLogError(null);
                }}
                autoFocus
                disabled={logBusy}
              />
              <span className="input-suffix">min</span>
            </span>
          </label>
          <label className="field">
            <span className="field-label">
              Subject <span className="field-optional">optional</span>
            </span>
            <span className="input-wrap select-wrap">
              <select
                value={logSubjectId}
                onChange={(event) => setLogSubjectId(event.target.value)}
                disabled={logBusy}
                aria-label="Session subject"
              >
                <option value="">No subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="field">
            <span className="field-label">
              What did you study? <span className="field-optional">optional</span>
            </span>
            <span className="input-wrap">
              <input
                type="text"
                value={logLabel}
                onChange={(event) => setLogLabel(event.target.value)}
                placeholder="e.g. Linear algebra review"
                maxLength={80}
                disabled={logBusy}
              />
            </span>
          </label>
          {logError && (
            <div className="form-error" role="alert">
              {logError}
            </div>
          )}
          <div className="modal-actions">
            <div />
            <div className="modal-actions-right">
              <button type="button" className="btn btn-secondary" onClick={() => setLogOpen(false)} disabled={logBusy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={logBusy}>
                {logBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                Add session
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {reflectionPrompt && (
        <StudyReflectionModal
          key={`${reflectionPrompt.sessionId ?? 'manual'}-${reflectionPrompt.date}-${reflectionPrompt.minutes}`}
          prompt={reflectionPrompt}
          onClose={() => setReflectionPrompt(null)}
        />
      )}
    </div>
  );
}
