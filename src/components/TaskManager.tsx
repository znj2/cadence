import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarPlus,
  Check,
  ListChecks,
  Loader2,
  Plus,
  Repeat2,
  RotateCw,
  Trash2,
  Trophy,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import {
  WEEKDAY_LONG,
  WEEKDAY_ORDER,
  WEEKDAY_SHORT,
  addDaysKey,
  dayOfMonth,
  formatLongDate,
  formatMonthDay,
  isToday,
  weekdayOf,
} from '../lib/date';
import type { DayBundle, PlanningTask, WeeklyWin } from '../types';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface TaskManagerProps {
  selectedDate: string;
  today: string;
  weekStart: string;
  weekDays: string[];
  onSelectDate: (date: string) => void;
  onDayUpdate: (day: DayBundle) => void;
  onScheduleTask: (task: PlanningTask) => void;
  onCounts?: (counts: { tomorrow: number }) => void;
  className?: string;
}

const WIN_SLOTS = [0, 1, 2];
const WIN_PLACEHOLDERS = [
  'e.g. Finish the personal statement',
  'e.g. Five gym sessions before Friday',
  'e.g. Lights out by 11 every night',
];

function compareTasks(a: PlanningTask, b: PlanningTask): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  return a.position - b.position || a.id - b.id;
}

function repeatText(days: number[]): string {
  if (days.length === 0) return 'Does not repeat';
  if (days.length === 7) return 'Repeats daily';
  const names = WEEKDAY_ORDER.filter((day) => days.includes(day)).map((day) => WEEKDAY_SHORT[day]);
  return `Repeats ${names.join(', ')}`;
}

// First date on or after `date` that matches one of the repeat days.
function firstRepeatDate(date: string, days: number[]): string | null {
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDaysKey(date, offset);
    if (days.includes(weekdayOf(candidate))) return candidate;
  }
  return null;
}

function repeatBadge(days: number[]): string {
  if (days.length === 0) return '';
  if (days.length === 7) return 'Daily';
  if (days.length <= 3) {
    return WEEKDAY_ORDER.filter((day) => days.includes(day))
      .map((day) => WEEKDAY_SHORT[day])
      .join(' ');
  }
  return `${days.length} days`;
}

function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="planner-inline-error" role="alert">
      <span>{message}</span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
        <RotateCw size={14} aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

/* ---------------------------- Repeat day picker ---------------------------- */

function RepeatDayPicker({
  days,
  onChange,
  disabled,
  label = 'Repeat days',
}: {
  days: number[];
  onChange: (days: number[]) => void;
  disabled?: boolean;
  label?: string;
}) {
  const all = days.length === 7;
  function toggleDay(day: number) {
    const next = days.includes(day) ? days.filter((value) => value !== day) : [...days, day];
    onChange(WEEKDAY_ORDER.filter((value) => next.includes(value)));
  }
  return (
    <div className="repeat-picker" role="group" aria-label={label}>
      <button
        type="button"
        className={`repeat-chip repeat-chip-daily ${all ? 'is-active' : ''}`}
        aria-pressed={all}
        onClick={() => onChange(all ? [] : [...WEEKDAY_ORDER])}
        disabled={disabled}
        title={all ? 'Clear repeat days' : 'Repeat every day'}
      >
        Daily
      </button>
      {WEEKDAY_ORDER.map((day) => (
        <button
          key={day}
          type="button"
          className={`repeat-chip ${days.includes(day) ? 'is-active' : ''}`}
          aria-pressed={days.includes(day)}
          aria-label={WEEKDAY_LONG[day]}
          title={WEEKDAY_LONG[day]}
          onClick={() => toggleDay(day)}
          disabled={disabled}
        >
          {WEEKDAY_SHORT[day]}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------- Composer ---------------------------------- */

function TaskComposer({
  date,
  placeholder,
  ariaLabel,
  allowRepeat = true,
  dayPicker,
  onAdd,
}: {
  date: string;
  placeholder: string;
  ariaLabel: string;
  allowRepeat?: boolean;
  dayPicker?: { days: string[]; value: string; onChange: (date: string) => void };
  onAdd: (date: string, title: string, repeatDays: number[]) => Promise<boolean>;
}) {
  const [title, setTitle] = useState('');
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = title.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    const ok = await onAdd(date, clean, allowRepeat ? repeatDays : []);
    setSubmitting(false);
    if (ok) {
      setTitle('');
      setRepeatDays([]);
      setRepeatOpen(false);
    }
  }

  const repeatActive = allowRepeat && repeatDays.length > 0;
  const firstRepeat = repeatActive ? firstRepeatDate(date, repeatDays) : null;
  const repeatHint = repeatActive
    ? firstRepeat && firstRepeat !== date
      ? `${repeatText(repeatDays)} · first on ${formatMonthDay(firstRepeat)}.`
      : `${repeatText(repeatDays)} starting ${formatMonthDay(date)}.`
    : '';

  return (
    <form className="task-composer" onSubmit={handleSubmit} noValidate>
      <div className="task-add-form">
        <label className="task-add-field">
          <Plus size={14} aria-hidden="true" />
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={placeholder}
            aria-label={ariaLabel}
            maxLength={100}
            disabled={submitting}
            autoComplete="off"
          />
        </label>
        <button type="submit" className="btn btn-secondary btn-sm" disabled={submitting || !title.trim()}>
          {submitting ? <Loader2 size={14} className="spin" aria-hidden="true" /> : 'Add'}
        </button>
      </div>

      {dayPicker && (
        <div className="task-composer-row">
          <span className="task-composer-label">Day</span>
          <div className="repeat-picker" role="group" aria-label="Day for this task">
            {dayPicker.days.map((day) => {
              const active = dayPicker.value === day;
              return (
                <button
                  key={day}
                  type="button"
                  className={`repeat-chip ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => dayPicker.onChange(day)}
                  disabled={submitting}
                  title={formatLongDate(day)}
                >
                  {WEEKDAY_SHORT[weekdayOf(day)]}
                  <span className="repeat-chip-num">{dayOfMonth(day)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {allowRepeat && (
        <div className="task-composer-row task-composer-repeat">
          <button
            type="button"
            className={`repeat-toggle ${repeatActive || repeatOpen ? 'is-on' : ''}`}
            aria-expanded={repeatOpen}
            onClick={() => setRepeatOpen((value) => !value)}
          >
            <Repeat2 size={13} aria-hidden="true" />
            {repeatActive ? repeatBadge(repeatDays) : 'Repeat'}
          </button>
          {repeatOpen && <RepeatDayPicker days={repeatDays} onChange={setRepeatDays} disabled={submitting} />}
        </div>
      )}
      {allowRepeat && repeatActive && !repeatOpen && <p className="task-composer-hint">{repeatHint}</p>}
      {allowRepeat && repeatOpen && repeatDays.length === 0 && (
        <p className="task-composer-hint">Pick days to repeat, or leave empty for a one-off task.</p>
      )}
    </form>
  );
}

/* --------------------------------- Task row -------------------------------- */

function TaskRow({
  task,
  index,
  showPriority,
  busy,
  onToggle,
  onDelete,
  onMove,
  onSchedule,
  onEditRepeat,
}: {
  task: PlanningTask;
  index: number;
  showPriority: boolean;
  busy: boolean;
  onToggle: (task: PlanningTask) => void;
  onDelete: (task: PlanningTask) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onSchedule: (task: PlanningTask) => void;
  onEditRepeat: (task: PlanningTask) => void;
}) {
  const repeating = task.seriesId !== null && task.repeatDays.length > 0;
  return (
    <li className={`task-row ${task.done ? 'is-done' : ''}`}>
      {showPriority && <span className="task-priority">{index + 1}</span>}
      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? `Mark ${task.title} as not done` : `Mark ${task.title} as done`}
        className={`habit-check ${task.done ? 'is-checked' : ''}`}
        onClick={() => onToggle(task)}
        disabled={busy}
      >
        <Check size={12} strokeWidth={3} aria-hidden="true" />
      </button>
      <span className="task-title" title={task.title}>
        {task.title}
      </span>
      {repeating && (
        <button
          type="button"
          className="task-repeat-badge"
          onClick={() => onEditRepeat(task)}
          disabled={busy}
          title={`${repeatText(task.repeatDays)} · click to edit`}
          aria-label={`Edit repeat for ${task.title}`}
        >
          <Repeat2 size={11} aria-hidden="true" />
          <span>{repeatBadge(task.repeatDays)}</span>
        </button>
      )}
      <button
        type="button"
        className="icon-btn icon-btn-sm task-schedule"
        onClick={() => onSchedule(task)}
        disabled={busy}
        title="Schedule this task on the timetable"
        aria-label={`Schedule ${task.title} on the timetable`}
      >
        <CalendarPlus size={15} aria-hidden="true" />
      </button>
      {showPriority && (
        <span className="task-move-group">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={() => onMove(index, -1)}
            disabled={busy || index === 0}
            aria-label={`Move ${task.title} up`}
            title="Higher priority"
          >
            <ArrowUp size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={() => onMove(index, 1)}
            disabled={busy}
            aria-label={`Move ${task.title} down`}
            title="Lower priority"
          >
            <ArrowDown size={13} aria-hidden="true" />
          </button>
        </span>
      )}
      <button
        type="button"
        className="icon-btn icon-btn-sm task-delete"
        onClick={() => onDelete(task)}
        disabled={busy}
        title={repeating ? 'Skip this day (it still repeats on other days)' : 'Delete task'}
        aria-label={repeating ? `Skip ${task.title} for this day` : `Delete task ${task.title}`}
      >
        <Trash2 size={14} aria-hidden="true" />
      </button>
    </li>
  );
}

/* --------------------------- Repeat edit dialog ---------------------------- */

function RepeatEditDialog({
  task,
  onClose,
  onDone,
}: {
  task: PlanningTask;
  onClose: () => void;
  onDone: (message: string, day: DayBundle | null) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [days, setDays] = useState<number[]>(task.repeatDays);
  const [busy, setBusy] = useState<'save' | 'stop' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seriesId = task.seriesId;

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || seriesId === null) return;
    const clean = title.trim();
    if (!clean) {
      setError('Give the task a title.');
      return;
    }
    if (days.length === 0) {
      setError('Choose at least one day, or stop repeating.');
      return;
    }
    setBusy('save');
    setError(null);
    try {
      const response = await api<{ ok: boolean; day: DayBundle }>(`/api/tasks/series/${seriesId}`, {
        method: 'PUT',
        body: { title: clean, days, from: task.date },
      });
      onDone('Repeating task updated.', response.day ?? null);
    } catch (submitError) {
      setError(errorMessage(submitError));
      setBusy(null);
    }
  }

  async function handleStop() {
    if (busy || seriesId === null) return;
    setBusy('stop');
    setError(null);
    try {
      const response = await api<{ ok: boolean; day: DayBundle }>(
        `/api/tasks/series/${seriesId}?from=${encodeURIComponent(task.date)}`,
        { method: 'DELETE' }
      );
      onDone('Repeating task stopped. Earlier days stay in your history.', response.day ?? null);
    } catch (submitError) {
      setError(errorMessage(submitError));
      setBusy(null);
    }
  }

  return (
    <Modal
      open
      title="Repeating task"
      description={`Changes apply from ${formatLongDate(task.date)} onward. Earlier days stay as they were.`}
      onClose={() => {
        if (!busy) onClose();
      }}
      size="md"
    >
      <form className="form-stack" onSubmit={handleSave} noValidate>
        <label className="field">
          <span className="field-label">Task</span>
          <span className="input-wrap">
            <input
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (error) setError(null);
              }}
              maxLength={100}
              disabled={busy !== null}
              autoFocus
            />
          </span>
        </label>
        <div className="field">
          <span className="field-label">Repeats on</span>
          <RepeatDayPicker
            days={days}
            onChange={(next) => {
              setDays(next);
              if (error) setError(null);
            }}
            disabled={busy !== null}
            label="Days this task repeats"
          />
          <p className="form-hint">
            {days.length === 7
              ? 'Every day, including weekends.'
              : days.length === 0
                ? 'Pick at least one day, or stop repeating this task.'
                : `${repeatText(days)}.`}
          </p>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          <div>
            <button
              type="button"
              className="btn btn-quiet btn-danger-text"
              onClick={() => void handleStop()}
              disabled={busy !== null}
            >
              {busy === 'stop' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />}
              Stop repeating
            </button>
          </div>
          <div className="modal-actions-right">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy !== null}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy !== null}>
              {busy === 'save' && <Loader2 size={15} className="spin" aria-hidden="true" />}
              Save changes
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------- Task manager ------------------------------ */

export function TaskManager({
  selectedDate,
  today,
  weekStart,
  weekDays,
  onSelectDate,
  onDayUpdate,
  onScheduleTask,
  onCounts,
  className = '',
}: TaskManagerProps) {
  const { notify } = useToast();
  const weekEnd = weekDays[6];
  const tomorrowDate = addDaysKey(selectedDate, 1);

  const [mode, setMode] = useState<'today' | 'week'>('today');
  const [tasks, setTasks] = useState<PlanningTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [repeatTask, setRepeatTask] = useState<PlanningTask | null>(null);

  const [weekAddDate, setWeekAddDate] = useState(() =>
    selectedDate >= weekStart && selectedDate <= weekDays[6] ? selectedDate : weekStart
  );

  // Weekly wins: three pinned slots for the week shown on the grid.
  // Titles live in local state while editing; each slot saves on blur/Enter and on the done tick.
  const [wins, setWins] = useState<string[]>(['', '', '']);
  const [winDone, setWinDone] = useState<boolean[]>([false, false, false]);
  const [winsLoading, setWinsLoading] = useState(true);
  const [winsError, setWinsError] = useState<string | null>(null);
  const [winsNonce, setWinsNonce] = useState(0);
  const [winSaving, setWinSaving] = useState<number[]>([]);
  const winSeqRef = useRef<number[]>([0, 0, 0]);
  const winsRef = useRef<string[]>(['', '', '']);
  const winDoneRef = useRef<boolean[]>([false, false, false]);
  const winsServerRef = useRef<{ title: string; done: boolean }[]>([
    { title: '', done: false },
    { title: '', done: false },
    { title: '', done: false },
  ]);

  function writeWins(nextWins: string[], nextDone: boolean[]) {
    winsRef.current = nextWins;
    winDoneRef.current = nextDone;
    setWins(nextWins);
    setWinDone(nextDone);
  }

  function applyWins(rows: WeeklyWin[]) {
    const nextTitles = ['', '', ''];
    const nextDone = [false, false, false];
    const nextServer = [
      { title: '', done: false },
      { title: '', done: false },
      { title: '', done: false },
    ];
    for (const row of rows) {
      if (row.position >= 0 && row.position <= 2) {
        nextTitles[row.position] = row.title;
        nextDone[row.position] = row.done;
        nextServer[row.position] = { title: row.title, done: row.done };
      }
    }
    winsServerRef.current = nextServer;
    writeWins(nextTitles, nextDone);
  }

  // Load the week's wins whenever the visible week changes.
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setWinsLoading(true);
    setWinsError(null);
    api<{ weekStart: string; wins: WeeklyWin[] }>(`/api/wins?start=${weekStart}`, { signal: controller.signal })
      .then((response) => {
        if (!cancelled) applyWins(response.wins);
      })
      .catch((loadError) => {
        if (cancelled) return;
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return;
        setWinsError(errorMessage(loadError));
      })
      .finally(() => {
        if (!cancelled) setWinsLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart, winsNonce]);

  // Load tasks for the visible week, plus the selected day and tomorrow.
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const inWeek = selectedDate >= weekStart && selectedDate <= weekEnd;
    const ranges: [string, string][] = inWeek
      ? [[weekStart, weekEnd >= tomorrowDate ? weekEnd : tomorrowDate]]
      : [
          [weekStart, weekEnd],
          [selectedDate, tomorrowDate],
        ];
    setLoading(true);
    setError(null);
    Promise.all(
      ranges.map(([from, to]) => api<{ tasks: PlanningTask[] }>(`/api/tasks?from=${from}&to=${to}`, { signal: controller.signal }))
    )
      .then((responses) => {
        if (cancelled) return;
        const byId = new Map<number, PlanningTask>();
        for (const response of responses) {
          for (const task of response.tasks) byId.set(task.id, task);
        }
        setTasks(Array.from(byId.values()).sort(compareTasks));
      })
      .catch((loadError) => {
        if (cancelled) return;
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return;
        setError(errorMessage(loadError));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedDate, tomorrowDate, weekStart, weekEnd, refreshNonce]);

  // Keep the weekly composer pointed at a day inside the visible week.
  useEffect(() => {
    setWeekAddDate((current) => {
      if (current >= weekStart && current <= weekDays[6]) return current;
      return selectedDate >= weekStart && selectedDate <= weekDays[6] ? selectedDate : weekStart;
    });
  }, [weekStart, selectedDate, weekDays]);

  const todayTasks = useMemo(
    () => tasks.filter((task) => task.date === selectedDate).sort(compareTasks),
    [tasks, selectedDate]
  );
  const tomorrowTasks = useMemo(
    () => tasks.filter((task) => task.date === tomorrowDate).sort(compareTasks),
    [tasks, tomorrowDate]
  );
  const tasksByDate = useMemo(() => {
    const map = new Map<string, PlanningTask[]>();
    for (const task of tasks) {
      const list = map.get(task.date) ?? [];
      list.push(task);
      map.set(task.date, list);
    }
    for (const list of map.values()) list.sort(compareTasks);
    return map;
  }, [tasks]);
  const unfinishedToday = todayTasks.filter((task) => !task.done).length;

  const tomorrowCount = tomorrowTasks.length;
  useEffect(() => {
    onCounts?.({ tomorrow: tomorrowCount });
  }, [tomorrowCount, onCounts]);

  /* ------------------------------ Weekly wins ------------------------------ */

  async function putWin(position: number, title: string, done: boolean): Promise<boolean> {
    // Each slot saves on its own. A newer save for the same slot wins; older replies are ignored.
    const seq = (winSeqRef.current[position] ?? 0) + 1;
    winSeqRef.current[position] = seq;
    setWinSaving((current) => (current.includes(position) ? current : [...current, position]));
    setWinsError(null);
    try {
      const response = await api<{ weekStart: string; wins: WeeklyWin[] }>('/api/wins', {
        method: 'PUT',
        body: { start: weekStart, position, title, done },
      });
      if (response.weekStart !== weekStart) return true;
      if (winSeqRef.current[position] !== seq) return true;
      const row = response.wins.find((entry) => entry.position === position);
      const serverTitle = row ? row.title : '';
      const serverDone = row ? row.done : false;
      winsServerRef.current[position] = { title: serverTitle, done: serverDone };
      // Adopt the server's normalised value only if the field still holds what was sent.
      if ((winsRef.current[position] ?? '').trim() === title) {
        writeWins(
          winsRef.current.map((value, index) => (index === position ? serverTitle : value)),
          winDoneRef.current.map((value, index) => (index === position ? serverDone : value))
        );
      }
      return true;
    } catch (saveError) {
      // A reply that arrives after a newer save started must not revert the newer state.
      if (winSeqRef.current[position] !== seq) return true;
      setWinsError(errorMessage(saveError));
      return false;
    } finally {
      if (winSeqRef.current[position] === seq) {
        setWinSaving((current) => current.filter((entry) => entry !== position));
      }
    }
  }

  function editWinDraft(position: number, value: string) {
    winsRef.current = winsRef.current.map((entry, index) => (index === position ? value : entry));
    setWins(winsRef.current);
  }

  function commitWin(position: number) {
    const title = (winsRef.current[position] ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const done = title ? winDoneRef.current[position] : false;
    writeWins(
      winsRef.current.map((entry, index) => (index === position ? title : entry)),
      winDoneRef.current.map((entry, index) => (index === position ? done : entry))
    );
    const server = winsServerRef.current[position];
    if (server && server.title === title && server.done === done) return;
    void putWin(position, title, done);
  }

  async function toggleWin(position: number) {
    if (winsLoading) return;
    const title = (winsRef.current[position] ?? '').trim();
    if (!title) return;
    const previous = winDoneRef.current[position];
    const optimistic = winDoneRef.current.map((value, index) => (index === position ? !previous : value));
    winDoneRef.current = optimistic;
    setWinDone(optimistic);
    const ok = await putWin(position, title, !previous);
    if (!ok) {
      const reverted = winDoneRef.current.map((value, index) => (index === position ? previous : value));
      winDoneRef.current = reverted;
      setWinDone(reverted);
    }
  }

  /* --------------------------------- Tasks --------------------------------- */

  function replaceTasksForDate(date: string, nextForDate: PlanningTask[]) {
    setTasks((current) => [...current.filter((task) => task.date !== date), ...nextForDate].sort(compareTasks));
  }

  async function addTask(date: string, title: string, repeatDays: number[]): Promise<boolean> {
    if (busy !== null) return false;
    setBusy('add');
    try {
      const body: Record<string, unknown> = { date, title };
      if (repeatDays.length > 0) body.repeatDays = repeatDays;
      const response = await api<{ task: PlanningTask | null; day: DayBundle }>('/api/tasks', { method: 'POST', body });
      if (response.day.date === selectedDate) onDayUpdate(response.day);
      setRefreshNonce((value) => value + 1);
      if (repeatDays.length > 0) {
        const label = repeatDays.length === 7 ? 'daily' : WEEKDAY_ORDER.filter((day) => repeatDays.includes(day)).map((day) => WEEKDAY_SHORT[day]).join(', ');
        const first = firstRepeatDate(date, repeatDays);
        notify(
          first && first !== date
            ? `Repeating task added — ${label}, first on ${formatMonthDay(first)}.`
            : `Repeating task added — ${label}, starting ${formatMonthDay(date)}.`,
          'success'
        );
      }
      return true;
    } catch (submitError) {
      notify(errorMessage(submitError), 'error');
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function toggleTask(task: PlanningTask) {
    if (busy !== null) return;
    setBusy(`toggle-${task.id}`);
    try {
      const response = await api<{ task: PlanningTask; day: DayBundle }>(`/api/tasks/${task.id}`, {
        method: 'PUT',
        body: { done: !task.done },
      });
      setTasks((current) =>
        current.map((entry) => (entry.id === task.id ? response.task : entry)).sort(compareTasks)
      );
      if (response.day.date === selectedDate) onDayUpdate(response.day);
    } catch (submitError) {
      notify(errorMessage(submitError), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function deleteTask(task: PlanningTask) {
    if (busy !== null) return;
    setBusy(`delete-${task.id}`);
    try {
      const response = await api<{ ok: boolean; skipped: boolean; day: DayBundle }>(`/api/tasks/${task.id}`, {
        method: 'DELETE',
      });
      setTasks((current) => current.filter((entry) => entry.id !== task.id));
      if (response.day.date === selectedDate) onDayUpdate(response.day);
      if (response.skipped) {
        notify('Skipped for this day. It will repeat on its next scheduled day.', 'default');
      }
    } catch (submitError) {
      notify(errorMessage(submitError), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function moveTomorrowTask(index: number, direction: -1 | 1) {
    if (busy !== null) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= tomorrowTasks.length) return;
    const ordered = [...tomorrowTasks];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(targetIndex, 0, moved);
    const optimistic = ordered.map((task, position) => ({ ...task, position }));
    replaceTasksForDate(tomorrowDate, optimistic);
    setBusy(`move-${moved.id}`);
    try {
      const response = await api<{ date: string; tasks: PlanningTask[] }>('/api/tasks/reorder', {
        method: 'PUT',
        body: { date: tomorrowDate, ids: ordered.map((task) => task.id) },
      });
      replaceTasksForDate(tomorrowDate, response.tasks);
    } catch (submitError) {
      notify(errorMessage(submitError), 'error');
      setRefreshNonce((value) => value + 1);
    } finally {
      setBusy(null);
    }
  }

  async function carryForward() {
    if (busy !== null || unfinishedToday === 0) return;
    setBusy('carry');
    try {
      const response = await api<{ added: number; skipped: number; tasks: PlanningTask[]; day: DayBundle }>(
        '/api/tasks/carry',
        { method: 'POST', body: { fromDate: selectedDate, toDate: tomorrowDate } }
      );
      setTasks((current) => [
        ...current.filter((task) => task.date !== selectedDate && task.date !== tomorrowDate),
        ...response.tasks,
      ].sort(compareTasks));
      if (response.day?.date === selectedDate) onDayUpdate(response.day);
      if (response.added > 0) {
        notify(
          `${response.added} unfinished ${response.added === 1 ? 'task' : 'tasks'} carried to tomorrow.`,
          'success'
        );
      } else {
        notify('Those unfinished tasks are already on tomorrow’s list.', 'default');
      }
    } catch (submitError) {
      notify(errorMessage(submitError), 'error');
    } finally {
      setBusy(null);
    }
  }

  function handleRepeatDone(message: string, day: DayBundle | null) {
    setRepeatTask(null);
    setRefreshNonce((value) => value + 1);
    if (day && day.date === selectedDate) onDayUpdate(day);
    notify(message, 'success');
  }

  const locked = busy !== null;

  return (
    <section className={`card tasks-card ${className}`.trim()} aria-labelledby="tasks-card-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <ListChecks size={17} />
          </span>
          <div>
            <h2 id="tasks-card-title" className="card-title">
              Tasks
            </h2>
            <p className="card-sub">Plan today or map the week. Tap the calendar on a task to block time for it on the grid.</p>
          </div>
        </div>
        <div className="segmented segmented-compact tm-mode" role="group" aria-label="Task plan mode">
          <button
            type="button"
            className={mode === 'today' ? 'is-active' : ''}
            aria-pressed={mode === 'today'}
            onClick={() => setMode('today')}
          >
            Today
          </button>
          <button
            type="button"
            className={mode === 'week' ? 'is-active' : ''}
            aria-pressed={mode === 'week'}
            onClick={() => setMode('week')}
          >
            Weekly plan
          </button>
        </div>
      </div>

      <div className="tm-wins" aria-labelledby="tm-wins-title">
        <div className="tm-wins-head">
          <span className="tm-wins-icon" aria-hidden="true">
            <Trophy size={14} />
          </span>
          <div>
            <h3 id="tm-wins-title" className="tm-wins-title">
              Top 3 things that would make this week a win
            </h3>
            <p className="tm-wins-sub">
              Week of {formatMonthDay(weekStart)} – {formatMonthDay(weekEnd)}
            </p>
          </div>
        </div>
        {winsError && (
          <InlineError message={winsError} onRetry={() => setWinsNonce((value) => value + 1)} />
        )}
        <ol className="tm-wins-list">
          {WIN_SLOTS.map((position) => {
            const title = wins[position] ?? '';
            const done = winDone[position] ?? false;
            const hasTitle = title.trim().length > 0;
            const checked = hasTitle && done;
            return (
              <li key={position} className={`tm-win-row ${checked ? 'is-done' : ''}`}>
                <span className="tm-win-num" aria-hidden="true">
                  {position + 1}
                </span>
                <input
                  type="text"
                  className="tm-win-input"
                  value={title}
                  placeholder={WIN_PLACEHOLDERS[position]}
                  aria-label={`Win ${position + 1} for this week`}
                  maxLength={100}
                  disabled={winsLoading || winSaving.includes(position)}
                  onChange={(event) => editWinDraft(position, event.target.value)}
                  onBlur={() => commitWin(position)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      event.currentTarget.blur();
                    }
                  }}
                  autoComplete="off"
                />
                {winSaving.includes(position) && (
                  <Loader2 size={12} className="spin tm-win-spinner" aria-hidden="true" />
                )}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={`Mark win ${position + 1} as done`}
                  className={`habit-check ${checked ? 'is-checked' : ''}`}
                  disabled={!hasTitle || winsLoading}
                  onClick={() => void toggleWin(position)}
                  title={checked ? 'Mark as not done yet' : 'Mark as done'}
                >
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {mode === 'today' ? (
        <div className="tm-mode-body">
          <div className="tm-block">
            <div className="tm-block-head">
              <div>
                <h3 className="tm-block-title">{isToday(selectedDate) ? 'Today' : 'This day'}</h3>
                <p className="tm-block-date">{formatLongDate(selectedDate)}</p>
              </div>
              <span className="task-count">
                {todayTasks.filter((task) => task.done).length}/{todayTasks.length} done
              </span>
            </div>
            <TaskComposer
              date={selectedDate}
              placeholder={isToday(selectedDate) ? 'Add a task for today' : 'Add a task for this day'}
              ariaLabel="New task for this day"
              onAdd={addTask}
            />
            {error ? (
              <InlineError message={error} onRetry={() => setRefreshNonce((value) => value + 1)} />
            ) : loading ? (
              <p className="task-empty">
                <Loader2 size={14} className="spin" aria-hidden="true" /> Loading tasks…
              </p>
            ) : todayTasks.length === 0 ? (
              <p className="task-empty">No tasks yet. Add the one thing that would make today feel good.</p>
            ) : (
              <ul className="task-list">
                {todayTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    index={0}
                    showPriority={false}
                    busy={locked}
                    onToggle={(entry) => void toggleTask(entry)}
                    onDelete={(entry) => void deleteTask(entry)}
                    onMove={() => undefined}
                    onSchedule={onScheduleTask}
                    onEditRepeat={(entry) => setRepeatTask(entry)}
                  />
                ))}
              </ul>
            )}
            <p className="tm-sync-note">
              <ListChecks size={12} aria-hidden="true" />
              Ticked tasks count toward daily progress on Overview{unfinishedToday > 0 ? ` · ${unfinishedToday} open` : ''}.
            </p>
          </div>

          <div className="tm-block tm-block-tomorrow">
            <div className="tm-block-head">
              <div>
                <h3 className="tm-block-title">Tomorrow</h3>
                <p className="tm-block-date">{formatLongDate(tomorrowDate)}</p>
              </div>
              <span className="task-count">
                {tomorrowTasks.length} {tomorrowTasks.length === 1 ? 'priority' : 'priorities'}
              </span>
            </div>
            <TaskComposer
              date={tomorrowDate}
              placeholder="Add a top task for tomorrow"
              ariaLabel="New task for tomorrow"
              allowRepeat={false}
              onAdd={addTask}
            />
            {loading ? (
              <p className="task-empty">
                <Loader2 size={14} className="spin" aria-hidden="true" /> Loading tasks…
              </p>
            ) : tomorrowTasks.length === 0 ? (
              <p className="task-empty">No top tasks yet. Add one or two things that would make tomorrow feel good.</p>
            ) : (
              <ol className="task-list task-list-priority">
                {tomorrowTasks.map((task, index) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    index={index}
                    showPriority
                    busy={locked}
                    onToggle={(entry) => void toggleTask(entry)}
                    onDelete={(entry) => void deleteTask(entry)}
                    onMove={(fromIndex, direction) => void moveTomorrowTask(fromIndex, direction)}
                    onSchedule={onScheduleTask}
                    onEditRepeat={(entry) => setRepeatTask(entry)}
                  />
                ))}
              </ol>
            )}
          </div>

          <div className="tomorrow-foot">
            <p className="tomorrow-foot-text">
              {unfinishedToday > 0
                ? `${unfinishedToday} unfinished ${unfinishedToday === 1 ? 'task' : 'tasks'} on this list. Carry them forward without retyping.`
                : 'No unfinished tasks on this list. Tick off the day’s work or add tomorrow’s top tasks.'}
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void carryForward()}
              disabled={locked || unfinishedToday === 0 || loading}
            >
              {busy === 'carry' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" />}
              Carry unfinished forward
            </button>
          </div>
        </div>
      ) : (
        <div className="tm-mode-body tm-week">
          <TaskComposer
            date={weekAddDate}
            placeholder="Add a task to the weekly plan"
            ariaLabel="New task for the selected day"
            dayPicker={{ days: weekDays, value: weekAddDate, onChange: setWeekAddDate }}
            onAdd={addTask}
          />
          {error ? (
            <InlineError message={error} onRetry={() => setRefreshNonce((value) => value + 1)} />
          ) : loading ? (
            <p className="task-empty">
              <Loader2 size={14} className="spin" aria-hidden="true" /> Loading tasks…
            </p>
          ) : (
            <div className="tm-week-days">
              {weekDays.map((date) => {
                const dayTasks = tasksByDate.get(date) ?? [];
                const doneCount = dayTasks.filter((task) => task.done).length;
                const isSelectedDay = date === selectedDate;
                const isTodayDay = date === today;
                return (
                  <div
                    key={date}
                    className={`tm-day ${isSelectedDay ? 'is-selected' : ''} ${isTodayDay ? 'is-today' : ''}`}
                  >
                    <div className="tm-day-head">
                      <button
                        type="button"
                        className="tm-day-pick"
                        onClick={() => onSelectDate(date)}
                        aria-pressed={isSelectedDay}
                        title={`Show ${formatLongDate(date)} on Overview and the timetable`}
                      >
                        <span className="tm-day-name">{WEEKDAY_SHORT[weekdayOf(date)]}</span>
                        <span className="tm-day-date">{formatMonthDay(date)}</span>
                        {isTodayDay && <span className="tm-day-today">Today</span>}
                      </button>
                      <span className="task-count">
                        {dayTasks.length > 0 ? `${doneCount}/${dayTasks.length} done` : 'No tasks'}
                      </span>
                    </div>
                    {dayTasks.length > 0 && (
                      <ul className="task-list">
                        {dayTasks.map((task) => (
                          <TaskRow
                            key={task.id}
                            task={task}
                            index={0}
                            showPriority={false}
                            busy={locked}
                            onToggle={(entry) => void toggleTask(entry)}
                            onDelete={(entry) => void deleteTask(entry)}
                            onMove={() => undefined}
                            onSchedule={onScheduleTask}
                            onEditRepeat={(entry) => setRepeatTask(entry)}
                          />
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p className="tm-sync-note">
            <Plus size={12} aria-hidden="true" />
            Use the Day chips above to choose which day a new task lands on. Repeating tasks appear on every chosen day.
          </p>
        </div>
      )}

      {repeatTask && (
        <RepeatEditDialog
          key={`${repeatTask.seriesId}-${repeatTask.id}`}
          task={repeatTask}
          onClose={() => setRepeatTask(null)}
          onDone={handleRepeatDone}
        />
      )}
    </section>
  );
}
