import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Apple,
  ArrowLeftRight,
  Bookmark,
  BookmarkPlus,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Leaf,
  Loader2,
  Pencil,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { GoalModals } from '../components/GoalModals';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import {
  addDaysKey,
  formatMediumDate,
  formatMonthDay,
  formatNum,
  isToday,
  startOfWeekMonday,
  todayKey,
  WEEKDAY_LONG,
  WEEKDAY_ORDER,
  WEEKDAY_SHORT,
  weekdayOf,
} from '../lib/date';
import { formatCardioTarget, isCardioExerciseName, isCardioSplitName } from '../lib/exercise';
import type {
  DayBundle,
  Exercise,
  ExerciseTracking,
  FitnessResponse,
  FoodEntry,
  FoodEntryResponse,
  LastExerciseLog,
  MealPlanEntry,
  MealSlot,
  NutritionEstimateResponse,
  SavedMeal,
  SessionResponse,
  WorkoutConsistency,
  WorkoutPlan,
  WorkoutSessionExercise,
} from '../types';

interface FitnessPageProps {
  day: DayBundle;
  selectedDate: string;
  onDayUpdate: (day: DayBundle) => void;
}

const SPLIT_PRESETS = ['Upper', 'Lower', 'Push', 'Pull', 'Full Body', 'Cardio', 'Rest Day'];

const MEAL_PLAN_SLOTS: { key: MealSlot; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snacks', label: 'Snacks' },
];

function roundMacro(value: number): string {
  return String(Math.round(value * 10) / 10);
}

const EXERCISE_SUGGESTIONS = [
  'Bench Press',
  'Incline Dumbbell Press',
  'Push-ups',
  'Overhead Press',
  'Lateral Raises',
  'Pull-ups',
  'Lat Pulldown',
  'Barbell Row',
  'Bicep Curls',
  'Tricep Pushdowns',
  'Squats',
  'Deadlifts',
  'Leg Press',
  'Lunges',
  'Leg Curls',
  'Calf Raises',
  'Plank',
  'Running',
  'Walking',
  'Cycling',
  'Rowing',
  'Swimming',
  'Jump Rope',
  'Hiking',
  'Elliptical',
];

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `ex_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isRestName(name: string): boolean {
  const clean = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return clean === 'rest' || clean === 'rest day';
}

function macroPercent(value: number, goal: number | null): number {
  if (!goal || goal <= 0) return 0;
  return Math.min(100, Math.max(0, (value / goal) * 100));
}

function formatLastLog(log: LastExerciseLog, tracking: ExerciseTracking): string {
  if (tracking === 'cardio') {
    const cardio = [log.distance?.trim(), log.duration?.trim()].filter(Boolean).join(' · ');
    if (cardio) return cardio;
  }
  const weight = log.weight !== null ? `${formatNum(log.weight, Number.isInteger(log.weight) ? 0 : 1)}kg` : '';
  const reps = log.reps.trim();
  if (weight && reps) return `${weight} × ${reps}`;
  return weight || reps;
}

interface FoodModalProps {
  date: string;
  entry: FoodEntry | null;
  onClose: () => void;
  onSaved: (day: DayBundle) => void;
}

function FoodEntryModal({ date, entry, onClose, onSaved }: FoodModalProps) {
  const { notify } = useToast();
  const [name, setName] = useState(entry?.name ?? '');
  const [quantity, setQuantity] = useState(entry?.quantity ?? '');
  const [calories, setCalories] = useState(entry ? String(entry.calories) : '');
  const [protein, setProtein] = useState(entry ? String(entry.protein) : '');
  const [carbs, setCarbs] = useState(entry ? String(entry.carbs) : '');
  const [fats, setFats] = useState(entry ? String(entry.fats) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter the food name.');
      return;
    }
    if (cleanName.length > 80) {
      setError('Food name must be 80 characters or fewer.');
      return;
    }
    const readNumber = (raw: string, label: string, max: number) => {
      if (raw.trim() === '') return 0;
      const number = Number(raw);
      if (!Number.isFinite(number) || number < 0 || number > max) {
        throw new Error(`${label} must be between 0 and ${max}.`);
      }
      return Math.round(number * 10) / 10;
    };
    let payload: { name: string; quantity: string; calories: number; protein: number; carbs: number; fats: number };
    try {
      payload = {
        name: cleanName,
        quantity: quantity.trim(),
        calories: readNumber(calories, 'Calories', 5000),
        protein: readNumber(protein, 'Protein', 500),
        carbs: readNumber(carbs, 'Carbs', 800),
        fats: readNumber(fats, 'Fats', 500),
      };
    } catch (validationError) {
      setError(errorMessage(validationError));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = entry
        ? await api<FoodEntryResponse>(`/api/nutrition/entries/${entry.id}`, {
            method: 'PUT',
            body: { date, ...payload },
          })
        : await api<FoodEntryResponse>('/api/nutrition/entries', {
            method: 'POST',
            body: { date, ...payload },
          });
      onSaved(response.day);
      notify(entry ? `${payload.name} updated.` : `${payload.name} added.`, 'success');
      onClose();
    } catch (saveError) {
      setError(errorMessage(saveError));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={entry ? 'Edit food item' : 'Add food item'}
      description={entry ? 'Adjust the estimate or name. Totals and progress bars update right away.' : 'Add a food or drink by hand.'}
      onClose={onClose}
      size="md"
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field-row">
          <label className="field">
            <span className="field-label">Food name</span>
            <span className="input-wrap">
              <input
                type="text"
                value={name}
                maxLength={80}
                placeholder="e.g. Greek yogurt"
                onChange={(event) => {
                  setName(event.target.value);
                  if (error) setError(null);
                }}
                autoFocus
              />
            </span>
          </label>
          <label className="field">
            <span className="field-label">
              Quantity <span className="field-optional">Optional</span>
            </span>
            <span className="input-wrap">
              <input
                type="text"
                value={quantity}
                maxLength={40}
                placeholder="e.g. 1 cup"
                onChange={(event) => {
                  setQuantity(event.target.value);
                  if (error) setError(null);
                }}
              />
            </span>
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            <span className="field-label">Calories</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={5000}
                step={1}
                value={calories}
                placeholder="0"
                onChange={(event) => {
                  setCalories(event.target.value);
                  if (error) setError(null);
                }}
              />
              <span className="input-suffix">kcal</span>
            </span>
          </label>
          <label className="field">
            <span className="field-label">Protein</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={500}
                step={0.1}
                value={protein}
                placeholder="0"
                onChange={(event) => {
                  setProtein(event.target.value);
                  if (error) setError(null);
                }}
              />
              <span className="input-suffix">g</span>
            </span>
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            <span className="field-label">Carbs</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={800}
                step={0.1}
                value={carbs}
                placeholder="0"
                onChange={(event) => {
                  setCarbs(event.target.value);
                  if (error) setError(null);
                }}
              />
              <span className="input-suffix">g</span>
            </span>
          </label>
          <label className="field">
            <span className="field-label">Fats</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={500}
                step={0.1}
                value={fats}
                placeholder="0"
                onChange={(event) => {
                  setFats(event.target.value);
                  if (error) setError(null);
                }}
              />
              <span className="input-suffix">g</span>
            </span>
          </label>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          <div />
          <div className="modal-actions-right">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy && <Loader2 size={15} className="spin" aria-hidden="true" />}
              {entry ? 'Save changes' : 'Add item'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export function FitnessPage({ day, selectedDate, onDayUpdate }: FitnessPageProps) {
  const { notify } = useToast();
  const selectedWeekday = weekdayOf(selectedDate);
  const session = day.workout.session;
  const planEditorRef = useRef<HTMLDivElement>(null);

  /* ------------------------------ Weekly split ----------------------------- */
  const [plan, setPlan] = useState<WorkoutPlan[] | null>(null);
  const [consistency, setConsistency] = useState<WorkoutConsistency | null>(null);
  const [planLoading, setPlanLoading] = useState(true);
  const [planError, setPlanError] = useState<string | null>(null);
  const [lastLogs, setLastLogs] = useState<Record<string, LastExerciseLog>>({});
  const [editingWeekday, setEditingWeekday] = useState(selectedWeekday);
  const [nameDraft, setNameDraft] = useState('');
  const [splitError, setSplitError] = useState<string | null>(null);
  const [exName, setExName] = useState('');
  const [exSets, setExSets] = useState('3');
  const [exReps, setExReps] = useState('8-12');
  const [exMode, setExMode] = useState<ExerciseTracking>('strength');
  const [exDistance, setExDistance] = useState('');
  const [exDuration, setExDuration] = useState('');
  const [planBusy, setPlanBusy] = useState<string | null>(null);

  async function loadFitness() {
    setPlanLoading(true);
    setPlanError(null);
    try {
      const response = await api<FitnessResponse>(`/api/fitness?date=${selectedDate}`);
      setPlan(response.plan);
      setConsistency(response.consistency);
      setLastLogs(response.lastLogs ?? {});
    } catch (loadError) {
      setPlanError(errorMessage(loadError));
    } finally {
      setPlanLoading(false);
    }
  }

  useEffect(() => {
    void loadFitness();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  // A rest toggle from Overview also changes adherence, so refresh it quietly.
  useEffect(() => {
    let cancelled = false;
    api<FitnessResponse>(`/api/fitness?date=${selectedDate}`)
      .then((response) => {
        if (!cancelled) setConsistency(response.consistency);
      })
      .catch(() => {
        // Keep the last known consistency if this quiet refresh fails.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, day.restDay]);

  useEffect(() => {
    setEditingWeekday(selectedWeekday);
    setSplitError(null);
  }, [selectedWeekday]);

  const currentPlan = useMemo<WorkoutPlan>(() => {
    return (
      plan?.find((entry) => entry.weekday === editingWeekday) ?? {
        weekday: editingWeekday,
        name: '',
        exercises: [],
      }
    );
  }, [plan, editingWeekday]);

  useEffect(() => {
    setNameDraft(currentPlan.name);
    setSplitError(null);
  }, [currentPlan.name, editingWeekday]);

  const splitIsCardio = isCardioSplitName(nameDraft.trim() || currentPlan.name);

  // Cardio exercises and Cardio split days open in Cardio / Timed mode by default.
  useEffect(() => {
    setExMode(splitIsCardio || isCardioExerciseName(exName) ? 'cardio' : 'strength');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exName, splitIsCardio]);

  const plannedDays = plan ? plan.filter((entry) => entry.name.trim() || entry.exercises.length > 0).length : 0;
  const exercises = currentPlan.exercises;
  const planRestName = isRestName(currentPlan.name);

  async function savePlan(
    weekday: number,
    name: string,
    nextExercises: Exercise[],
    key: string,
    successMessage?: string
  ): Promise<boolean> {
    if (planBusy) return false;
    setPlanBusy(key);
    setSplitError(null);
    try {
      const response = await api<{ plan: WorkoutPlan[]; day: DayBundle; consistency: WorkoutConsistency }>(
        `/api/fitness/plan/${weekday}`,
        {
          method: 'PUT',
          body: { date: selectedDate, name, exercises: nextExercises },
        }
      );
      setPlan(response.plan);
      setConsistency(response.consistency);
      onDayUpdate(response.day);
      if (successMessage) notify(successMessage, 'success');
      return true;
    } catch (saveError) {
      setSplitError(errorMessage(saveError));
      return false;
    } finally {
      setPlanBusy(null);
    }
  }

  function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = nameDraft.trim();
    if (name === currentPlan.name) return;
    if (isRestName(name) && currentPlan.exercises.length > 0) {
      setSplitError('A Rest Day split cannot have exercises. Remove them first.');
      return;
    }
    void savePlan(editingWeekday, name, currentPlan.exercises, 'name', 'Split name saved.');
  }

  function applyPreset(preset: string) {
    setNameDraft(preset);
    if (isRestName(preset) && currentPlan.exercises.length > 0) {
      setSplitError('A Rest Day split cannot have exercises. Remove them first, then save the name.');
    } else {
      setSplitError(null);
    }
  }

  function handleAddExercise(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (planBusy) return;
    const name = nameDraft.trim();
    const exerciseName = exName.trim();
    if (!name) {
      setSplitError('Give this day a split name before adding exercises.');
      return;
    }
    if (isRestName(name)) {
      setSplitError('A Rest Day split cannot have exercises. Choose another split name first.');
      return;
    }
    if (!exerciseName) {
      setSplitError('Enter an exercise name.');
      return;
    }
    let added: Exercise;
    if (exMode === 'cardio') {
      const distance = exDistance.trim();
      const duration = exDuration.trim();
      if (distance.length > 20 || duration.length > 20) {
        setSplitError('Keep distance and time targets to 20 characters or fewer.');
        return;
      }
      added = {
        id: makeId(),
        name: exerciseName.slice(0, 60),
        tracking: 'cardio',
        sets: 0,
        reps: '',
        distance,
        duration,
      };
    } else {
      const sets = Number(exSets);
      if (!Number.isInteger(sets) || sets < 1 || sets > 20) {
        setSplitError('Sets must be a whole number between 1 and 20.');
        return;
      }
      const reps = exReps.trim();
      if (!reps || reps.length > 20) {
        setSplitError('Enter target reps (for example 8-12 or 10).');
        return;
      }
      added = {
        id: makeId(),
        name: exerciseName.slice(0, 60),
        tracking: 'strength',
        sets,
        reps,
        distance: '',
        duration: '',
      };
    }
    const nextExercises: Exercise[] = [...currentPlan.exercises, added];
    void savePlan(editingWeekday, name, nextExercises, 'add', 'Exercise added to your split.').then((saved) => {
      if (saved) {
        setExName('');
        setExSets('3');
        setExReps('8-12');
        setExDistance('');
        setExDuration('');
      }
    });
  }

  function deleteExercise(id: string) {
    if (planBusy) return;
    const nextExercises = currentPlan.exercises.filter((exercise) => exercise.id !== id);
    void savePlan(editingWeekday, currentPlan.name, nextExercises, 'delete', 'Exercise removed.');
  }

  function clearSplit() {
    if (planBusy) return;
    void savePlan(editingWeekday, '', [], 'clear', 'Split removed.');
  }

  function openPlannedDay() {
    setEditingWeekday(selectedWeekday);
    window.setTimeout(() => {
      planEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  }

  /* ------------------------------ Daily session ---------------------------- */
  const initialEntries = () => session.exercises.map((entry) => ({ ...entry }));
  const [entries, setEntries] = useState<WorkoutSessionExercise[]>(initialEntries);
  const entriesRef = useRef<WorkoutSessionExercise[]>(entries);
  const lastSentRef = useRef<string>(JSON.stringify(entries));
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingRef = useRef(0);
  const [saving, setSaving] = useState(false);
  const [restBusy, setRestBusy] = useState(false);
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const [swapName, setSwapName] = useState('');
  const [swapError, setSwapError] = useState<string | null>(null);
  const [swapBusy, setSwapBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addSets, setAddSets] = useState('3');
  const [addReps, setAddReps] = useState('8-12');
  const [addDistance, setAddDistance] = useState('');
  const [addDuration, setAddDuration] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const addTracking: ExerciseTracking = isCardioExerciseName(addName) ? 'cardio' : 'strength';

  const sessionKey = `${selectedDate}|${session.splitName}|${session.planRest ? 'rest' : 'work'}|${session.exercises
    .map(
      (entry) =>
        `${entry.id}:${entry.name}:${entry.tracking}:${entry.targetSets}:${entry.targetReps}:${entry.targetDistance}:${entry.targetDuration}`
    )
    .join('|')}`;

  useEffect(() => {
    const next = session.exercises.map((entry) => ({ ...entry }));
    entriesRef.current = next;
    lastSentRef.current = JSON.stringify(next);
    setEntries(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey]);

  function applyEntries(next: WorkoutSessionExercise[]) {
    entriesRef.current = next;
    setEntries(next);
  }

  function updateEntry(index: number, patch: Partial<WorkoutSessionExercise>) {
    const next = entriesRef.current.map((entry, entryIndex) =>
      entryIndex === index ? { ...entry, ...patch } : entry
    );
    applyEntries(next);
  }

  function persistSession(
    nextEntries: WorkoutSessionExercise[],
    options: { completed?: boolean; skipped?: boolean; message?: string } = {}
  ): Promise<boolean> {
    applyEntries(nextEntries);
    lastSentRef.current = JSON.stringify(nextEntries);
    const payload = {
      exercises: nextEntries,
      ...(options.completed !== undefined ? { completed: options.completed } : {}),
      ...(options.skipped !== undefined ? { skipped: options.skipped } : {}),
    };
    const run = async (): Promise<boolean> => {
      pendingRef.current += 1;
      setSaving(true);
      try {
        const response = await api<SessionResponse>(`/api/fitness/session/${selectedDate}`, {
          method: 'PUT',
          body: payload,
        });
        setConsistency(response.consistency);
        onDayUpdate(response.day);
        if (options.message) notify(options.message, 'success');
        return true;
      } catch (saveError) {
        notify(errorMessage(saveError), 'error');
        try {
          const fresh = await api<{ day: DayBundle }>(`/api/day/${selectedDate}`);
          onDayUpdate(fresh.day);
          const freshEntries = fresh.day.workout.session.exercises.map((entry) => ({ ...entry }));
          entriesRef.current = freshEntries;
          lastSentRef.current = JSON.stringify(freshEntries);
          setEntries(freshEntries);
        } catch {
          // The next day refresh will bring the server state back.
        }
        return false;
      } finally {
        pendingRef.current = Math.max(0, pendingRef.current - 1);
        if (pendingRef.current === 0) setSaving(false);
      }
    };
    const result = queueRef.current.then(run, run);
    queueRef.current = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  function persistIfChanged() {
    const next = entriesRef.current;
    if (JSON.stringify(next) === lastSentRef.current) return;
    void persistSession(next);
  }

  function toggleDone(index: number) {
    const next = entriesRef.current.map((entry, entryIndex) =>
      entryIndex === index ? { ...entry, done: !entry.done } : entry
    );
    void persistSession(next);
  }

  function switchTracking(index: number, nextTracking: ExerciseTracking) {
    const current = entriesRef.current[index];
    if (!current || current.tracking === nextTracking) return;
    const next = entriesRef.current.map((entry, entryIndex) => {
      if (entryIndex !== index) return entry;
      if (nextTracking === 'cardio') {
        return {
          ...entry,
          tracking: 'cardio' as const,
          targetSets: 0,
          targetReps: '',
          targetDistance: entry.targetDistance ?? '',
          targetDuration: entry.targetDuration ?? '',
          weight: null,
          reps: '',
          distance: entry.distance ?? '',
          duration: entry.duration ?? '',
        };
      }
      return {
        ...entry,
        tracking: 'strength' as const,
        targetSets: entry.targetSets > 0 ? entry.targetSets : 3,
        targetReps: entry.targetReps || '8-12',
        targetDistance: '',
        targetDuration: '',
        distance: '',
        duration: '',
      };
    });
    void persistSession(next, {
      message: `${current.name} now uses ${nextTracking === 'cardio' ? 'Distance & Time' : 'Sets & Reps'}.`,
    });
  }

  function markComplete() {
    const next = entriesRef.current.map((entry) => ({ ...entry, done: true }));
    void persistSession(next, { completed: true, message: 'Session marked complete.' });
  }

  function reopenSession() {
    const next = entriesRef.current.map((entry) => ({ ...entry, done: false }));
    void persistSession(next, { completed: false, skipped: false, message: 'Session reopened.' });
  }

  function skipSession() {
    void persistSession(entriesRef.current, { completed: false, skipped: true, message: 'Session marked skipped.' });
  }

  function undoSkip() {
    void persistSession(entriesRef.current, { skipped: false });
  }

  async function toggleRest(restDay: boolean) {
    if (restBusy) return;
    setRestBusy(true);
    try {
      const response = await api<{ day: DayBundle; consistency?: WorkoutConsistency }>(
        `/api/day/${selectedDate}/rest`,
        { method: 'PUT', body: { restDay } }
      );
      if (response.consistency) setConsistency(response.consistency);
      onDayUpdate(response.day);
    } catch (restError) {
      notify(errorMessage(restError), 'error');
    } finally {
      setRestBusy(false);
    }
  }

  function openSwap(index: number) {
    setSwapIndex(index);
    setSwapName(entriesRef.current[index]?.name ?? '');
    setSwapError(null);
  }

  async function handleSwapSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (swapBusy || swapIndex === null) return;
    const clean = swapName.trim();
    if (!clean) {
      setSwapError('Enter the replacement exercise name.');
      return;
    }
    if (clean.length > 60) {
      setSwapError('Exercise name must be 60 characters or fewer.');
      return;
    }
    const next = entriesRef.current.map((entry, index) => {
      if (index !== swapIndex) return entry;
      if (isCardioExerciseName(clean)) {
        return {
          ...entry,
          name: clean,
          tracking: 'cardio' as const,
          targetSets: 0,
          targetReps: '',
          targetDistance: entry.targetDistance ?? '',
          targetDuration: entry.targetDuration ?? '',
          weight: null,
          reps: '',
          distance: entry.distance ?? '',
          duration: entry.duration ?? '',
        };
      }
      return {
        ...entry,
        name: clean,
        tracking: 'strength' as const,
        targetSets: entry.targetSets > 0 ? entry.targetSets : 3,
        targetReps: entry.targetReps || '8-12',
        targetDistance: '',
        targetDuration: '',
        distance: '',
        duration: '',
      };
    });
    setSwapBusy(true);
    setSwapError(null);
    const ok = await persistSession(next, { message: `Swapped to ${clean}.` });
    setSwapBusy(false);
    if (ok) {
      setSwapIndex(null);
      setSwapName('');
    }
  }

  function openAdd() {
    setAddName('');
    setAddSets('3');
    setAddReps('8-12');
    setAddDistance('');
    setAddDuration('');
    setAddError(null);
    setAddOpen(true);
  }

  async function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addBusy) return;
    const clean = addName.trim();
    if (!clean) {
      setAddError('Enter an exercise name.');
      return;
    }
    if (clean.length > 60) {
      setAddError('Exercise name must be 60 characters or fewer.');
      return;
    }
    let extra: WorkoutSessionExercise;
    if (addTracking === 'cardio') {
      const distance = addDistance.trim();
      const duration = addDuration.trim();
      if (distance.length > 20 || duration.length > 20) {
        setAddError('Keep distance and time targets to 20 characters or fewer.');
        return;
      }
      extra = {
        id: makeId(),
        planId: null,
        name: clean,
        tracking: 'cardio',
        targetSets: 0,
        targetReps: '',
        targetDistance: distance,
        targetDuration: duration,
        weight: null,
        reps: '',
        distance: '',
        duration: '',
        done: false,
      };
    } else {
      const sets = Number(addSets);
      if (!Number.isInteger(sets) || sets < 1 || sets > 20) {
        setAddError('Sets must be a whole number between 1 and 20.');
        return;
      }
      const reps = addReps.trim();
      if (!reps || reps.length > 20) {
        setAddError('Enter target reps (for example 8-12).');
        return;
      }
      extra = {
        id: makeId(),
        planId: null,
        name: clean,
        tracking: 'strength',
        targetSets: sets,
        targetReps: reps,
        targetDistance: '',
        targetDuration: '',
        weight: null,
        reps: '',
        distance: '',
        duration: '',
        done: false,
      };
    }
    setAddBusy(true);
    setAddError(null);
    const ok = await persistSession([...entriesRef.current, extra], { message: `${clean} added to this session.` });
    setAddBusy(false);
    if (ok) setAddOpen(false);
  }

  function removeEntry(index: number) {
    const target = entriesRef.current[index];
    if (!target || target.planId !== null) return;
    const next = entriesRef.current.filter((_, entryIndex) => entryIndex !== index);
    void persistSession(next, { message: `${target.name} removed from this session.` });
  }

  const isRest = session.rest;
  const allDone = entries.length > 0 && entries.every((entry) => entry.done);
  const skipped = session.skipped && !allDone;
  const liveDone = entries.filter((entry) => entry.done).length;
  const sessionTitle = session.splitName.trim() || 'Workout';
  const cardioCount = entries.filter((entry) => entry.tracking === 'cardio').length;
  const allCardio = entries.length > 0 && cardioCount === entries.length;
  const mixedModes = cardioCount > 0 && !allCardio;

  /* -------------------------------- Nutrition ------------------------------ */
  const nutrition = day.nutrition;
  const goals = nutrition.goals;
  const hasNutritionGoal = goals.calories !== null || goals.protein !== null || goals.carbs !== null || goals.fats !== null;
  const [goalEditor, setGoalEditor] = useState(false);
  const [mealName, setMealName] = useState('');
  const [mealCalories, setMealCalories] = useState('');
  const [mealProtein, setMealProtein] = useState('');
  const [mealCarbs, setMealCarbs] = useState('');
  const [mealFats, setMealFats] = useState('');
  const [mealSaveToSaved, setMealSaveToSaved] = useState(false);
  const [mealBusy, setMealBusy] = useState(false);
  const [mealError, setMealError] = useState<string | null>(null);
  const [foodBusy, setFoodBusy] = useState<string | null>(null);
  const [foodModal, setFoodModal] = useState<{ entry: FoodEntry | null } | null>(null);
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);
  const [savedLoading, setSavedLoading] = useState(true);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedBusy, setSavedBusy] = useState<string | null>(null);
  const [savedRefresh, setSavedRefresh] = useState(0);
  const [nutTab, setNutTab] = useState<'log' | 'plan'>('log');
  const [aiText, setAiText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMeta, setAiMeta] = useState<{ engine: 'ai' | 'builtin'; notice: string | null } | null>(null);
  const [planWeek, setPlanWeek] = useState(() => startOfWeekMonday(todayKey()));
  const [planEntries, setPlanEntries] = useState<MealPlanEntry[]>([]);
  const [mpLoading, setMpLoading] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpBusy, setMpBusy] = useState<string | null>(null);
  const [planPicker, setPlanPicker] = useState<{ dayIndex: number; slot: MealSlot } | null>(null);
  const [planRefresh, setPlanRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setSavedLoading(true);
    setSavedError(null);
    api<{ meals: SavedMeal[] }>('/api/nutrition/saved')
      .then((response) => {
        if (!cancelled) setSavedMeals(response.meals);
      })
      .catch((error) => {
        if (!cancelled) setSavedError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setSavedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [savedRefresh]);

  useEffect(() => {
    if (nutTab !== 'plan') return;
    let cancelled = false;
    setMpLoading(true);
    setMpError(null);
    api<{ weekStart: string; entries: MealPlanEntry[] }>(`/api/meal-plan?week=${planWeek}`)
      .then((response) => {
        if (!cancelled) setPlanEntries(response.entries);
      })
      .catch((error) => {
        if (!cancelled) setMpError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setMpLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nutTab, planWeek, planRefresh]);

  async function saveFoodToSaved(entry: FoodEntry) {
    if (savedBusy) return;
    setSavedBusy(`save-${entry.id}`);
    try {
      const response = await api<{ meal: SavedMeal }>('/api/nutrition/saved', {
        method: 'POST',
        body: {
          name: entry.name,
          quantity: entry.quantity,
          calories: entry.calories,
          protein: entry.protein,
          carbs: entry.carbs,
          fats: entry.fats,
        },
      });
      setSavedMeals((current) => [response.meal, ...current]);
      notify(`${entry.name} saved to Saved Meals.`, 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSavedBusy(null);
    }
  }

  async function logSavedMeal(meal: SavedMeal) {
    if (savedBusy) return;
    setSavedBusy(`log-${meal.id}`);
    try {
      const response = await api<FoodEntryResponse>(`/api/nutrition/saved/${meal.id}/log`, {
        method: 'POST',
        body: { date: selectedDate },
      });
      onDayUpdate(response.day);
      notify(
        `${meal.name} logged for ${isToday(selectedDate) ? 'today' : formatMediumDate(selectedDate)}.`,
        'success'
      );
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSavedBusy(null);
    }
  }

  async function deleteSavedMeal(meal: SavedMeal) {
    if (savedBusy) return;
    setSavedBusy(`delete-saved-${meal.id}`);
    try {
      await api<{ ok: boolean }>(`/api/nutrition/saved/${meal.id}`, { method: 'DELETE' });
      setSavedMeals((current) => current.filter((item) => item.id !== meal.id));
      notify(`${meal.name} removed from Saved Meals.`, 'default');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSavedBusy(null);
    }
  }

  async function handleMealSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mealBusy) return;
    const cleanName = mealName.trim();
    if (!cleanName) {
      setMealError('Enter the meal name.');
      return;
    }
    if (cleanName.length > 80) {
      setMealError('Meal name must be 80 characters or fewer.');
      return;
    }
    const readNumber = (raw: string, label: string, max: number) => {
      if (raw.trim() === '') return 0;
      const number = Number(raw);
      if (!Number.isFinite(number) || number < 0 || number > max) {
        throw new Error(`${label} must be between 0 and ${max}.`);
      }
      return Math.round(number * 10) / 10;
    };
    let macros: { calories: number; protein: number; carbs: number; fats: number };
    try {
      macros = {
        calories: readNumber(mealCalories, 'Calories', 5000),
        protein: readNumber(mealProtein, 'Protein', 500),
        carbs: readNumber(mealCarbs, 'Carbs', 800),
        fats: readNumber(mealFats, 'Fats', 500),
      };
    } catch (validationError) {
      setMealError(errorMessage(validationError));
      return;
    }
    setMealBusy(true);
    setMealError(null);
    try {
      const response = await api<FoodEntryResponse>('/api/nutrition/entries', {
        method: 'POST',
        body: { date: selectedDate, name: cleanName, quantity: '', ...macros },
      });
      onDayUpdate(response.day);
      let savedToLibrary = false;
      if (mealSaveToSaved) {
        try {
          const saved = await api<{ meal: SavedMeal }>('/api/nutrition/saved', {
            method: 'POST',
            body: { name: cleanName, quantity: '', ...macros },
          });
          setSavedMeals((current) => [saved.meal, ...current]);
          savedToLibrary = true;
        } catch (savedError) {
          notify(`Meal logged, but it could not be saved: ${errorMessage(savedError)}`, 'error');
        }
      }
      setMealName('');
      setMealCalories('');
      setMealProtein('');
      setMealCarbs('');
      setMealFats('');
      setMealSaveToSaved(false);
      setAiText('');
      setAiMeta(null);
      notify(
        savedToLibrary
          ? `${cleanName} logged and saved to Saved Meals.`
          : `${cleanName} logged · ${Math.round(macros.calories)} kcal and ${formatNum(macros.protein, 1)}g protein.`,
        'success'
      );
    } catch (mealSubmitError) {
      setMealError(errorMessage(mealSubmitError));
    } finally {
      setMealBusy(false);
    }
  }

  async function handleEstimate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (aiBusy) return;
    const text = aiText.trim();
    if (text.length < 2) {
      setAiError('Describe your meal first.');
      return;
    }
    setAiBusy(true);
    setAiError(null);
    try {
      const response = await api<NutritionEstimateResponse>('/api/nutrition/estimate', {
        method: 'POST',
        body: { text },
      });
      const estimate = response.estimate;
      setMealName(estimate.name);
      setMealCalories(String(Math.round(estimate.calories)));
      setMealProtein(roundMacro(estimate.protein));
      setMealCarbs(roundMacro(estimate.carbs));
      setMealFats(roundMacro(estimate.fats));
      setMealError(null);
      setAiMeta({ engine: response.engine, notice: response.notice });
      notify('Estimate filled into the meal fields. Review or edit them, then log the meal.', 'success');
    } catch (error) {
      setAiError(errorMessage(error));
    } finally {
      setAiBusy(false);
    }
  }

  async function setPlanCell(dayIndex: number, slot: MealSlot, meal: SavedMeal) {
    if (mpBusy) return;
    setMpBusy(`cell-${dayIndex}-${slot}`);
    try {
      const response = await api<{ entry: MealPlanEntry }>('/api/meal-plan', {
        method: 'PUT',
        body: { weekStart: planWeek, dayIndex, slot, savedMealId: meal.id },
      });
      setPlanEntries((current) => [
        ...current.filter((entry) => !(entry.dayIndex === dayIndex && entry.slot === slot)),
        response.entry,
      ]);
      setPlanPicker(null);
      notify(`${meal.name} planned for ${WEEKDAY_LONG[WEEKDAY_ORDER[dayIndex]]}.`, 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setMpBusy(null);
    }
  }

  async function clearPlanCell(dayIndex: number, slot: MealSlot) {
    if (mpBusy) return;
    setMpBusy(`clear-${dayIndex}-${slot}`);
    try {
      await api('/api/meal-plan', {
        method: 'PUT',
        body: { weekStart: planWeek, dayIndex, slot, savedMealId: null },
      });
      setPlanEntries((current) => current.filter((entry) => !(entry.dayIndex === dayIndex && entry.slot === slot)));
      notify('Meal removed from the plan.', 'default');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setMpBusy(null);
    }
  }

  async function logPlanEntry(entry: MealPlanEntry) {
    if (mpBusy) return;
    setMpBusy(`log-${entry.id}`);
    try {
      const today = todayKey();
      const response = await api<FoodEntryResponse>(`/api/meal-plan/entries/${entry.id}/log`, {
        method: 'POST',
        body: { date: today },
      });
      if (response.day.date === selectedDate) onDayUpdate(response.day);
      notify(`${entry.name} logged for today.`, 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setMpBusy(null);
    }
  }

  async function deleteFood(entry: FoodEntry) {
    if (foodBusy) return;
    setFoodBusy(`delete-${entry.id}`);
    try {
      const response = await api<{ day: DayBundle }>(`/api/nutrition/entries/${entry.id}?date=${selectedDate}`, {
        method: 'DELETE',
      });
      onDayUpdate(response.day);
      notify(`${entry.name} removed.`, 'success');
    } catch (deleteError) {
      notify(errorMessage(deleteError), 'error');
    } finally {
      setFoodBusy(null);
    }
  }

  const macroRows = [
    { key: 'calories', label: 'Calories', value: nutrition.calories, goal: goals.calories, unit: 'kcal', primary: true },
    { key: 'protein', label: 'Protein', value: nutrition.protein, goal: goals.protein, unit: 'g', primary: true },
    { key: 'carbs', label: 'Carbs', value: nutrition.carbs, goal: goals.carbs, unit: 'g', primary: false },
    { key: 'fats', label: 'Fats', value: nutrition.fats, goal: goals.fats, unit: 'g', primary: false },
  ].filter((row) => row.goal !== null);

  const thisWeekStart = startOfWeekMonday(todayKey());
  const pickerBusyKey = planPicker ? `cell-${planPicker.dayIndex}-${planPicker.slot}` : null;

  const sessionValue = isRest
    ? 'Rest'
    : allDone
      ? 'Done'
      : skipped
        ? 'Skipped'
        : entries.length > 0
          ? `${liveDone}/${entries.length}`
          : '—';

  return (
    <div className="page fitness-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Fitness &amp; nutrition</p>
          <h1 className="page-title">Train with intention. Eat with clarity.</h1>
          <p className="page-subtitle">
            Build a weekly split that repeats each week. Log today&apos;s sets as you train, estimate meals in plain
            words, and plan the week ahead.
          </p>
        </div>
        <div className="page-stats">
          <div className="page-stat">
            <span className="page-stat-value">{consistency?.percent !== null && consistency ? `${consistency.percent}%` : '—'}</span>
            <span className="page-stat-label">split consistency</span>
          </div>
          <div className="page-stat">
            <span className="page-stat-value">
              {consistency ? `${consistency.completed} / ${consistency.skipped}` : '— / —'}
            </span>
            <span className="page-stat-label">done / skipped</span>
          </div>
          <div className="page-stat">
            <span className="page-stat-value">{sessionValue}</span>
            <span className="page-stat-label">{isToday(selectedDate) ? 'today' : 'selected day'}</span>
          </div>
          <div className="page-stat">
            <span className="page-stat-value">{Math.round(nutrition.calories)}</span>
            <span className="page-stat-label">
              kcal{goals.calories !== null ? ` / ${goals.calories}` : ' logged'}
            </span>
          </div>
        </div>
      </div>

      <section className="card fit-session-card" aria-labelledby="session-title">
        <div className="card-head">
          <div className="card-title-wrap">
            <span className="card-icon" aria-hidden="true">
              <Dumbbell size={17} />
            </span>
            <div>
              <h2 id="session-title" className="card-title">
                {isRest ? 'Rest day' : `${sessionTitle} · session log`}
              </h2>
              <p className="card-sub">
                {formatMediumDate(selectedDate)}
                {isToday(selectedDate) ? ' · Today' : ''} · {WEEKDAY_LONG[day.workout.weekday]}
              </p>
            </div>
          </div>
          {!isRest && entries.length > 0 && (
            <span className={`status-pill ${allDone ? 'is-met' : skipped ? 'is-miss' : ''}`}>
              {allDone ? (
                <>
                  <Check size={12} strokeWidth={2.8} aria-hidden="true" />
                  Completed
                </>
              ) : skipped ? (
                'Skipped'
              ) : (
                `${liveDone}/${entries.length} done`
              )}
            </span>
          )}
        </div>

        {isRest ? (
          <div className="fit-rest">
            <span className="fit-rest-icon" aria-hidden="true">
              <Leaf size={22} />
            </span>
            <div className="fit-rest-copy">
              <p className="fit-rest-title">Recovery is on the schedule</p>
              <p className="fit-rest-text">
                {session.planRest
                  ? 'Rest Day is part of your weekly split. It counts as complete toward the day.'
                  : 'You marked this day as rest. It counts as complete toward the day.'}
              </p>
            </div>
            {!session.planRest && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void toggleRest(false)}
                disabled={restBusy}
              >
                {restBusy && <Loader2 size={14} className="spin" aria-hidden="true" />}
                Switch to workout
              </button>
            )}
          </div>
        ) : entries.length === 0 ? (
          <div className="card-empty fit-session-empty">
            <span className="empty-icon" aria-hidden="true">
              <Dumbbell size={22} />
            </span>
            <p className="empty-title">No split planned for {WEEKDAY_LONG[day.workout.weekday]}</p>
            <p className="empty-text">
              Add exercises to this weekday in your weekly split and they will load here automatically. You can also
              make today a rest day.
            </p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={openPlannedDay}>
              Plan {WEEKDAY_SHORT[selectedWeekday]} split
            </button>
          </div>
        ) : (
          <div className="fit-table-wrap">
            <table className="fit-table">
              <thead>
                <tr>
                  <th scope="col">Exercise</th>
                  <th scope="col">Target</th>
                  <th scope="col">
                    {allCardio ? (
                      'Distance'
                    ) : mixedModes ? (
                      'Weight / Dist'
                    ) : (
                      <>
                        Weight <span className="fit-th-unit">kg</span>
                      </>
                    )}
                  </th>
                  <th scope="col">{allCardio ? 'Time / Duration' : mixedModes ? 'Reps / Time' : 'Reps per set'}</th>
                  <th scope="col" className="fit-th-done">
                    Done
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, index) => {
                  const tracking: ExerciseTracking = entry.tracking ?? 'strength';
                  const isCardioRow = tracking === 'cardio';
                  const lastLog = lastLogs[entry.name.trim().toLowerCase()];
                  return (
                  <tr key={entry.id} className={entry.done ? 'is-done' : ''}>
                    <td>
                      <div className="fit-ex-name">
                        {entry.name}
                        {entry.planId === null && <span className="fit-tag">Added today</span>}
                      </div>
                      {lastLog && (
                        <div className="fit-ex-last" title={`Last logged on ${formatMediumDate(lastLog.date)}`}>
                          Last: {formatLastLog(lastLog, tracking)}
                        </div>
                      )}
                      <div className="fit-ex-actions">
                        <button type="button" className="link-btn" onClick={() => openSwap(index)}>
                          <ArrowLeftRight size={12} aria-hidden="true" />
                          Swap
                        </button>
                        {entry.planId === null && (
                          <button type="button" className="link-btn link-danger" onClick={() => removeEntry(index)}>
                            <Trash2 size={12} aria-hidden="true" />
                            Remove
                          </button>
                        )}
                        <span
                          className="fit-mode-toggle is-compact"
                          role="group"
                          aria-label={`Mode for ${entry.name}`}
                        >
                          <button
                            type="button"
                            className={!isCardioRow ? 'is-active' : ''}
                            aria-pressed={!isCardioRow}
                            onClick={() => switchTracking(index, 'strength')}
                            title="Strength (Sets/Reps)"
                          >
                            Strength
                          </button>
                          <button
                            type="button"
                            className={isCardioRow ? 'is-active' : ''}
                            aria-pressed={isCardioRow}
                            onClick={() => switchTracking(index, 'cardio')}
                            title="Cardio / Timed (Distance & Time)"
                          >
                            Cardio
                          </button>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="fit-target">
                        {isCardioRow
                          ? formatCardioTarget(entry.targetDistance, entry.targetDuration)
                          : `${entry.targetSets} × ${entry.targetReps}`}
                      </span>
                    </td>
                    {isCardioRow ? (
                      <>
                        <td>
                          <input
                            className="fit-cell-input"
                            type="text"
                            maxLength={30}
                            placeholder="5km / 500m"
                            aria-label={`Distance for ${entry.name}`}
                            value={entry.distance}
                            onChange={(event) => updateEntry(index, { distance: event.target.value })}
                            onBlur={persistIfChanged}
                          />
                        </td>
                        <td>
                          <input
                            className="fit-cell-input fit-cell-reps"
                            type="text"
                            maxLength={30}
                            placeholder="24:30 or 90s"
                            aria-label={`Time for ${entry.name}`}
                            value={entry.duration}
                            onChange={(event) => updateEntry(index, { duration: event.target.value })}
                            onBlur={persistIfChanged}
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <input
                            className="fit-cell-input"
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={1000}
                            step={0.5}
                            placeholder="0"
                            aria-label={`Weight in kilograms for ${entry.name}`}
                            value={entry.weight ?? ''}
                            onChange={(event) => {
                              const raw = event.target.value;
                              const parsed = raw === '' ? null : Number(raw);
                              updateEntry(index, {
                                weight: parsed === null || !Number.isFinite(parsed) ? null : Math.max(0, parsed),
                              });
                            }}
                            onBlur={persistIfChanged}
                          />
                        </td>
                        <td>
                          <input
                            className="fit-cell-input fit-cell-reps"
                            type="text"
                            inputMode="numeric"
                            maxLength={30}
                            placeholder="12, 12, 9"
                            aria-label={`Reps per set for ${entry.name}`}
                            value={entry.reps}
                            onChange={(event) => updateEntry(index, { reps: event.target.value })}
                            onBlur={persistIfChanged}
                          />
                        </td>
                      </>
                    )}
                    <td className="fit-td-done">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={entry.done}
                        aria-label={`Mark ${entry.name} done`}
                        className={`fit-check ${entry.done ? 'is-checked' : ''}`}
                        onClick={() => toggleDone(index)}
                      >
                        {entry.done && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!isRest && (
          <div className="fit-session-foot">
            <div className="fit-foot-left">
              {!session.planRest && (
                <div className="rest-toggle fit-rest-toggle">
                  <span className="rest-toggle-label">Rest day</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={day.restDay}
                    aria-label="Make this a rest day"
                    className={`switch ${day.restDay ? 'is-on' : ''}`}
                    onClick={() => void toggleRest(true)}
                    disabled={restBusy}
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>
              )}
              {entries.length > 0 && (
                <span className="fit-save-state" role="status">
                  {saving ? (
                    <>
                      <Loader2 size={13} className="spin" aria-hidden="true" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Check size={13} aria-hidden="true" />
                      Changes save automatically
                    </>
                  )}
                </span>
              )}
            </div>
            {entries.length > 0 && (
              <div className="fit-foot-actions">
                {!allDone && !skipped && (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={skipSession}>
                    Skip session
                  </button>
                )}
                {skipped && (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={undoSkip}>
                    Undo skip
                  </button>
                )}
                {allDone ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={reopenSession}>
                    Reopen
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary btn-sm" onClick={markComplete}>
                    <Check size={14} aria-hidden="true" />
                    Mark session complete
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {!isRest && entries.length > 0 && (
          <div className="fit-session-add">
            <button type="button" className="btn btn-quiet btn-sm" onClick={openAdd}>
              <Plus size={14} aria-hidden="true" />
              Add exercise
            </button>
          </div>
        )}
      </section>

      <section ref={planEditorRef} className="card fit-split-card" aria-labelledby="split-title">
        <div className="card-head">
          <div className="card-title-wrap">
            <span className="card-icon" aria-hidden="true">
              <Target size={17} />
            </span>
            <div>
              <h2 id="split-title" className="card-title">
                Weekly split
              </h2>
              <p className="card-sub">The same split repeats every week. A Rest Day needs no exercises.</p>
            </div>
          </div>
          <span className="fit-split-count">{plannedDays}/7 days planned</span>
        </div>

        {planLoading && !plan ? (
          <div className="fit-plan-loading" role="status">
            <Loader2 size={16} className="spin" aria-hidden="true" />
            Loading your split…
          </div>
        ) : planError && !plan ? (
          <div className="card-empty">
            <span className="empty-icon" aria-hidden="true">
              <Dumbbell size={22} />
            </span>
            <p className="empty-title">Could not load your split</p>
            <p className="empty-text">{planError}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadFitness()}>
              <RotateCw size={14} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : (
          <>
            <div className="fit-day-tabs" role="tablist" aria-label="Choose a weekday to edit">
              {WEEKDAY_ORDER.map((weekday) => {
                const entry = plan?.find((item) => item.weekday === weekday);
                const label = entry?.name.trim() || '';
                const count = entry?.exercises.length ?? 0;
                const rest = isRestName(label) && count === 0;
                return (
                  <button
                    key={weekday}
                    type="button"
                    role="tab"
                    aria-selected={editingWeekday === weekday}
                    className={`fit-day-tab ${editingWeekday === weekday ? 'is-active' : ''} ${
                      weekday === selectedWeekday ? 'is-selected-day' : ''
                    }`}
                    onClick={() => setEditingWeekday(weekday)}
                  >
                    <span className="fit-day-name">
                      {WEEKDAY_SHORT[weekday]}
                      {weekday === selectedWeekday && <span className="fit-day-dot" aria-hidden="true" />}
                    </span>
                    <span className="fit-day-plan">{label ? (rest ? 'Rest Day' : label) : 'Open'}</span>
                    <span className="fit-day-meta">{rest ? 'Recovery' : count > 0 ? `${count} ex` : '—'}</span>
                  </button>
                );
              })}
            </div>

            <div className="fit-split-editor">
              <div className="fit-editor-head">
                <div>
                  <h3 className="fit-editor-title">
                    {WEEKDAY_LONG[editingWeekday]}
                    {editingWeekday === selectedWeekday && <span> · selected day</span>}
                  </h3>
                  <p className="fit-editor-sub">Assign a split name, then add the exercises you plan to do.</p>
                </div>
                {(currentPlan.name || currentPlan.exercises.length > 0) && (
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm btn-danger-text"
                    onClick={clearSplit}
                    disabled={planBusy !== null}
                  >
                    Clear split
                  </button>
                )}
              </div>

              <div className="fit-preset-row" aria-label="Split name suggestions">
                {SPLIT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`fit-chip ${nameDraft.trim().toLowerCase() === preset.toLowerCase() ? 'is-active' : ''}`}
                    onClick={() => applyPreset(preset)}
                    disabled={planBusy !== null}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form className="fit-name-form" onSubmit={handleSaveName}>
                <label className="field field-grow">
                  <span className="field-label">Split name</span>
                  <span className="input-wrap">
                    <input
                      type="text"
                      value={nameDraft}
                      maxLength={50}
                      placeholder="e.g. Upper, Lower, Push, or Rest Day"
                      onChange={(event) => {
                        setNameDraft(event.target.value);
                        if (splitError) setSplitError(null);
                      }}
                    />
                  </span>
                </label>
                <button
                  type="submit"
                  className="btn btn-secondary btn-sm"
                  disabled={planBusy !== null || nameDraft.trim() === currentPlan.name}
                >
                  {planBusy === 'name' && <Loader2 size={14} className="spin" aria-hidden="true" />}
                  Save name
                </button>
              </form>

              {planRestName && currentPlan.exercises.length > 0 && (
                <p className="form-hint fit-rest-hint">
                  Rest Day includes no exercises. Remove the exercises below first, then save the name.
                </p>
              )}

              <div className="fit-plan-list-head">
                <h4>Planned exercises</h4>
                <span>
                  {exercises.length} {exercises.length === 1 ? 'exercise' : 'exercises'}
                </span>
              </div>

              {exercises.length === 0 ? (
                <p className="fit-plan-empty">
                  {planRestName
                    ? 'Rest Day. Recover, stretch, or take an easy walk if you like. No exercises needed.'
                    : `No exercises yet for ${WEEKDAY_LONG[editingWeekday]}.`}
                </p>
              ) : (
                <ul className="fit-plan-exercises">
                  {currentPlan.exercises.map((exercise, index) => (
                    <li key={exercise.id} className="fit-plan-ex">
                      <span className="fit-plan-index" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="fit-plan-name">{exercise.name}</span>
                      <span className="fit-plan-target">
                        {exercise.tracking === 'cardio'
                          ? formatCardioTarget(exercise.distance, exercise.duration)
                          : `${exercise.sets} × ${exercise.reps}`}
                      </span>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => deleteExercise(exercise.id)}
                        disabled={planBusy !== null}
                        aria-label={`Remove ${exercise.name} from ${WEEKDAY_LONG[editingWeekday]}`}
                        title="Remove exercise"
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <form className="fit-add-exercise" onSubmit={handleAddExercise}>
                <label className="field field-grow">
                  <span className="field-label">Add exercise</span>
                  <span className="input-wrap">
                    <input
                      type="text"
                      list="fit-exercise-options"
                      value={exName}
                      maxLength={60}
                      placeholder="e.g. Bench Press"
                      onChange={(event) => {
                        setExName(event.target.value);
                        if (splitError) setSplitError(null);
                      }}
                    />
                  </span>
                </label>
                <div className="field fit-field-mode">
                  <span className="field-label">Mode</span>
                  <div className="fit-mode-toggle" role="group" aria-label="Exercise mode">
                    <button
                      type="button"
                      className={exMode === 'strength' ? 'is-active' : ''}
                      aria-pressed={exMode === 'strength'}
                      onClick={() => setExMode('strength')}
                      disabled={planBusy !== null}
                      title="Strength (Sets/Reps)"
                    >
                      Strength
                    </button>
                    <button
                      type="button"
                      className={exMode === 'cardio' ? 'is-active' : ''}
                      aria-pressed={exMode === 'cardio'}
                      onClick={() => setExMode('cardio')}
                      disabled={planBusy !== null}
                      title="Cardio / Timed (Distance & Time)"
                    >
                      Cardio
                    </button>
                  </div>
                </div>
                {exMode === 'cardio' ? (
                  <>
                    <label className="field fit-field-distance">
                      <span className="field-label">Distance</span>
                      <span className="input-wrap">
                        <input
                          type="text"
                          value={exDistance}
                          maxLength={20}
                          placeholder="5km / 500m"
                          onChange={(event) => {
                            setExDistance(event.target.value);
                            if (splitError) setSplitError(null);
                          }}
                        />
                      </span>
                    </label>
                    <label className="field fit-field-duration">
                      <span className="field-label">Time</span>
                      <span className="input-wrap">
                        <input
                          type="text"
                          value={exDuration}
                          maxLength={20}
                          placeholder="24:30 or 90s"
                          onChange={(event) => {
                            setExDuration(event.target.value);
                            if (splitError) setSplitError(null);
                          }}
                        />
                      </span>
                    </label>
                  </>
                ) : (
                  <>
                    <label className="field fit-field-sets">
                      <span className="field-label">Sets</span>
                      <span className="input-wrap">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={20}
                          step={1}
                          value={exSets}
                          onChange={(event) => {
                            setExSets(event.target.value);
                            if (splitError) setSplitError(null);
                          }}
                        />
                      </span>
                    </label>
                    <label className="field fit-field-reps">
                      <span className="field-label">Reps</span>
                      <span className="input-wrap">
                        <input
                          type="text"
                          value={exReps}
                          maxLength={20}
                          placeholder="8-12"
                          onChange={(event) => {
                            setExReps(event.target.value);
                            if (splitError) setSplitError(null);
                          }}
                        />
                      </span>
                    </label>
                  </>
                )}
                <button type="submit" className="btn btn-secondary btn-sm fit-add-btn" disabled={planBusy !== null}>
                  {planBusy === 'add' ? (
                    <Loader2 size={14} className="spin" aria-hidden="true" />
                  ) : (
                    <Plus size={14} aria-hidden="true" />
                  )}
                  Add
                </button>
              </form>

              {splitError && (
                <div className="form-error fit-plan-error" role="alert">
                  {splitError}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      <div className="nut-tabs" role="tablist" aria-label="Nutrition views">
        <button
          type="button"
          role="tab"
          id="nut-tab-log"
          aria-selected={nutTab === 'log'}
          aria-controls="nut-panel-log"
          className={`nut-tab ${nutTab === 'log' ? 'is-active' : ''}`}
          onClick={() => setNutTab('log')}
        >
          <UtensilsCrossed size={15} aria-hidden="true" />
          Meal log
        </button>
        <button
          type="button"
          role="tab"
          id="nut-tab-plan"
          aria-selected={nutTab === 'plan'}
          aria-controls="nut-panel-plan"
          className={`nut-tab ${nutTab === 'plan' ? 'is-active' : ''}`}
          onClick={() => setNutTab('plan')}
        >
          <CalendarDays size={15} aria-hidden="true" />
          Meal plan
        </button>
      </div>

      {nutTab === 'log' ? (
      <section className="nut-layout" id="nut-panel-log" role="tabpanel" aria-labelledby="nut-tab-log">
        <div className="nut-main">
          <section className="card nut-agent-card" aria-labelledby="meal-estimator-title">
            <div className="card-head">
              <div className="card-title-wrap">
                <span className="card-icon" aria-hidden="true">
                  <Sparkles size={17} />
                </span>
                <div>
                  <h2 id="meal-estimator-title" className="card-title">
                    Describe your meal
                  </h2>
                  <p className="card-sub">
                    Type what you ate in plain words. AI estimates the whole dish at a normal portion, then fills the
                    meal fields below for you to check.
                  </p>
                </div>
              </div>
            </div>
            <form className="nut-agent-form" onSubmit={handleEstimate} noValidate>
              <label className="field">
                <span className="field-label">Meal description</span>
                <span className="nut-agent-box">
                  <textarea
                    value={aiText}
                    rows={3}
                    maxLength={500}
                    placeholder="Describe your meal, e.g., Chicken katsu curry with rice or 3 scrambled eggs on 2 slices sourdough"
                    onChange={(event) => {
                      setAiText(event.target.value);
                      if (aiError) setAiError(null);
                    }}
                    disabled={aiBusy}
                  />
                </span>
              </label>
              {aiError && (
                <div className="form-error" role="alert">
                  {aiError}
                </div>
              )}
              <div className="nut-agent-actions">
                <span className="nut-agent-hint">One whole dish, at a typical portion.</span>
                <button type="submit" className="btn btn-primary btn-sm" disabled={aiBusy || aiText.trim().length < 2}>
                  {aiBusy ? (
                    <Loader2 size={14} className="spin" aria-hidden="true" />
                  ) : (
                    <Sparkles size={14} aria-hidden="true" />
                  )}
                  {aiBusy ? 'Estimating…' : 'Estimate macros'}
                </button>
              </div>
            </form>
            {aiMeta && (
              <div className={`nut-agent-result ${aiMeta.engine === 'ai' ? 'is-ai' : 'is-builtin'}`} role="status">
                <div className="nut-agent-result-main">
                  <span className="nut-agent-result-icon" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span>
                    {aiMeta.engine === 'ai' ? 'AI estimate' : 'Built-in estimate'} filled into the meal fields below.
                    Edit anything before you log it.
                  </span>
                  <span className="nut-engine-tag">{aiMeta.engine === 'ai' ? 'AI' : 'Built-in'}</span>
                </div>
                {aiMeta.notice && <p className="nut-agent-notice">{aiMeta.notice}</p>}
              </div>
            )}
            <p className="nut-agent-footnote">
              Estimates are a starting point. Check the numbers in the meal fields below and adjust them before you save.
            </p>
          </section>

          <section className="card nut-meal-card" aria-labelledby="meal-logger-title">
            <div className="card-head">
              <div className="card-title-wrap">
                <span className="card-icon" aria-hidden="true">
                  <UtensilsCrossed size={17} />
                </span>
                <div>
                  <h2 id="meal-logger-title" className="card-title">
                    Manual Meal Logger
                  </h2>
                  <p className="card-sub">
                    Enter the meal name and macros. It logs{' '}
                    {isToday(selectedDate) ? 'today' : `on ${formatMediumDate(selectedDate)}`} and updates your daily
                    progress.
                  </p>
                </div>
              </div>
            </div>
            <form className="nut-meal-form" onSubmit={handleMealSubmit} noValidate>
              <label className="field">
                <span className="field-label">Meal name</span>
                <span className="input-wrap">
                  <input
                    type="text"
                    value={mealName}
                    maxLength={80}
                    placeholder="e.g. Chicken rice bowl"
                    onChange={(event) => {
                      setMealName(event.target.value);
                      if (mealError) setMealError(null);
                    }}
                    disabled={mealBusy}
                  />
                </span>
              </label>
              <div className="field-row">
                <label className="field">
                  <span className="field-label">Calories</span>
                  <span className="input-wrap">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={5000}
                      step={1}
                      value={mealCalories}
                      placeholder="0"
                      onChange={(event) => {
                        setMealCalories(event.target.value);
                        if (mealError) setMealError(null);
                      }}
                      disabled={mealBusy}
                    />
                    <span className="input-suffix">kcal</span>
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">Protein</span>
                  <span className="input-wrap">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={500}
                      step={0.1}
                      value={mealProtein}
                      placeholder="0"
                      onChange={(event) => {
                        setMealProtein(event.target.value);
                        if (mealError) setMealError(null);
                      }}
                      disabled={mealBusy}
                    />
                    <span className="input-suffix">g</span>
                  </span>
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span className="field-label">
                    Carbs <span className="field-optional">optional</span>
                  </span>
                  <span className="input-wrap">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={800}
                      step={0.1}
                      value={mealCarbs}
                      placeholder="0"
                      onChange={(event) => {
                        setMealCarbs(event.target.value);
                        if (mealError) setMealError(null);
                      }}
                      disabled={mealBusy}
                    />
                    <span className="input-suffix">g</span>
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">
                    Fats <span className="field-optional">optional</span>
                  </span>
                  <span className="input-wrap">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={500}
                      step={0.1}
                      value={mealFats}
                      placeholder="0"
                      onChange={(event) => {
                        setMealFats(event.target.value);
                        if (mealError) setMealError(null);
                      }}
                      disabled={mealBusy}
                    />
                    <span className="input-suffix">g</span>
                  </span>
                </label>
              </div>
              {mealError && (
                <div className="form-error" role="alert">
                  {mealError}
                </div>
              )}
              <div className="nut-meal-actions">
                <label className="nut-meal-save">
                  <input
                    type="checkbox"
                    checked={mealSaveToSaved}
                    onChange={(event) => setMealSaveToSaved(event.target.checked)}
                    disabled={mealBusy}
                  />
                  <BookmarkPlus size={14} aria-hidden="true" />
                  <span>Save to Saved Meals</span>
                </label>
                <button type="submit" className="btn btn-primary btn-sm" disabled={mealBusy || !mealName.trim()}>
                  {mealBusy ? (
                    <Loader2 size={14} className="spin" aria-hidden="true" />
                  ) : (
                    <Plus size={14} aria-hidden="true" />
                  )}
                  Log meal
                </button>
              </div>
            </form>
          </section>

          <section className="card nut-food-card" aria-labelledby="food-title">
            <div className="card-head">
              <div className="card-title-wrap">
                <span className="card-icon" aria-hidden="true">
                  <UtensilsCrossed size={17} />
                </span>
                <div>
                  <h2 id="food-title" className="card-title">
                    Food list · {isToday(selectedDate) ? 'Today' : formatMediumDate(selectedDate)}
                  </h2>
                  <p className="card-sub">
                    {nutrition.entries.length === 0
                      ? 'Food items you log appear here and stay editable.'
                      : `${nutrition.entries.length} ${nutrition.entries.length === 1 ? 'item' : 'items'} · ${Math.round(
                          nutrition.calories
                        )} kcal · ${formatNum(nutrition.protein, 1)}g protein`}
                  </p>
                </div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFoodModal({ entry: null })}>
                <Plus size={14} aria-hidden="true" />
                Add item
              </button>
            </div>

            {nutrition.entries.length === 0 ? (
              <div className="card-empty nut-food-empty">
                <span className="empty-icon" aria-hidden="true">
                  <Apple size={22} />
                </span>
                <p className="empty-title">Nothing logged yet</p>
                <p className="empty-text">
                  Describe a meal above or add an item by hand. Every entry can be edited or removed here.
                </p>
              </div>
            ) : (
              <>
                <ul className="nut-food-list">
                  {nutrition.entries.map((item) => (
                    <li key={item.id} className="nut-food-row">
                      <div className="nut-food-main">
                        <span className="nut-food-name">{item.name}</span>
                        <span className="nut-food-meta">
                          {item.quantity ? `${item.quantity} · ` : ''}
                          {item.source === 'ai'
                            ? 'Agent estimate'
                            : item.source === 'saved'
                              ? 'Saved meal'
                              : 'Added by hand'}
                        </span>
                      </div>
                      <div className="nut-food-macros">
                        <span className="nut-food-kcal">{Math.round(item.calories)} kcal</span>
                        <span>P {formatNum(item.protein, 1)}g</span>
                        <span>C {formatNum(item.carbs, 1)}g</span>
                        <span>F {formatNum(item.fats, 1)}g</span>
                      </div>
                      <div className="nut-food-actions">
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          onClick={() => void saveFoodToSaved(item)}
                          disabled={savedBusy === `save-${item.id}`}
                          aria-label={`Save ${item.name} to Saved Meals`}
                          title="Save to Saved Meals"
                        >
                          {savedBusy === `save-${item.id}` ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <BookmarkPlus size={14} />
                          )}
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          onClick={() => setFoodModal({ entry: item })}
                          aria-label={`Edit ${item.name}`}
                          title="Edit item"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm btn-danger-text"
                          onClick={() => void deleteFood(item)}
                          disabled={foodBusy === `delete-${item.id}`}
                          aria-label={`Delete ${item.name}`}
                          title="Delete item"
                        >
                          {foodBusy === `delete-${item.id}` ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="nut-food-total">
                  <span className="nut-food-total-label">Daily total</span>
                  <span className="nut-food-total-kcal">{Math.round(nutrition.calories)} kcal</span>
                  <span>Protein {formatNum(nutrition.protein, 1)}g</span>
                  <span>Carbs {formatNum(nutrition.carbs, 1)}g</span>
                  <span>Fats {formatNum(nutrition.fats, 1)}g</span>
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="nut-side">
          <section className="card nut-goals-card" aria-labelledby="nut-goals-title">
            <div className="card-head">
              <div className="card-title-wrap">
                <span className="card-icon" aria-hidden="true">
                  <Flame size={17} />
                </span>
                <div>
                  <h2 id="nut-goals-title" className="card-title">
                    Daily nutrition goals
                  </h2>
                  <p className="card-sub">
                    {hasNutritionGoal
                      ? goals.calories !== null && goals.protein !== null
                        ? `${goals.calories.toLocaleString()} kcal · ${goals.protein}g protein`
                        : 'Your daily targets'
                      : 'Calories, protein, carbs & fats'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                onClick={() => setGoalEditor(true)}
                aria-label="Edit nutrition goals"
                title="Edit nutrition goals"
              >
                <SlidersHorizontal size={15} />
              </button>
            </div>

            {hasNutritionGoal ? (
              <div className="nut-macro-list">
                {macroRows.map((row) => {
                  const goal = row.goal as number;
                  const percent = macroPercent(row.value, goal);
                  const over = row.value > goal;
                  const remaining = goal - row.value;
                  return (
                    <div key={row.key} className="nut-macro-row">
                      <div className="nut-macro-head">
                        <span className="nut-macro-name">{row.label}</span>
                        <span className="nut-macro-value">
                          {row.key === 'calories' ? Math.round(row.value).toLocaleString() : formatNum(row.value, 1)}
                          <span className="nut-macro-unit">
                            {' '}
                            / {row.key === 'calories' ? goal.toLocaleString() : goal} {row.unit}
                          </span>
                        </span>
                      </div>
                      <div
                        className="meter nut-macro-meter"
                        role="progressbar"
                        aria-label={`${row.label} progress`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(percent)}
                      >
                        <div
                          className={`meter-fill ${percent >= 100 && !(row.key === 'calories' && over) ? 'is-full' : ''} ${
                            row.key === 'calories' && over ? 'is-over' : ''
                          }`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <div className="nut-macro-foot">
                        {row.key === 'calories' ? (
                          over ? (
                            <span className="nut-macro-over">
                              {Math.round(-remaining).toLocaleString()} kcal over goal
                            </span>
                          ) : (
                            <span>
                              {Math.round(remaining).toLocaleString()} kcal left
                              {nutrition.entries.length > 0 && goal > 0 ? ` · ${Math.round(percent)}%` : ''}
                            </span>
                          )
                        ) : remaining > 0 ? (
                          <span>
                            {formatNum(remaining, 1)}
                            {row.unit} left
                          </span>
                        ) : (
                          <span className="nut-macro-met">
                            <Check size={12} aria-hidden="true" /> Goal met
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                <button type="button" className="btn btn-secondary btn-sm nut-goals-edit" onClick={() => setGoalEditor(true)}>
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  Edit goals
                </button>
              </div>
            ) : (
              <div className="card-empty nut-goals-empty">
                <span className="empty-icon" aria-hidden="true">
                  <Target size={22} />
                </span>
                <p className="empty-title">Set your daily targets</p>
                <p className="empty-text">
                  Choose a calorie goal and a protein goal to start tracking. Carbs and fats are optional extras.
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGoalEditor(true)}>
                  Set nutrition goals
                </button>
              </div>
            )}
          </section>

          <section className="card nut-saved-card" aria-labelledby="nut-saved-title">
            <div className="card-head">
              <div className="card-title-wrap">
                <span className="card-icon" aria-hidden="true">
                  <Bookmark size={17} />
                </span>
                <div>
                  <h2 id="nut-saved-title" className="card-title">
                    Saved Meals
                  </h2>
                  <p className="card-sub">Save a meal once, then log it again in one click.</p>
                </div>
              </div>
              {savedMeals.length > 0 && (
                <span className="count-pill">
                  {savedMeals.length} {savedMeals.length === 1 ? 'meal' : 'meals'}
                </span>
              )}
            </div>
            {savedError && savedMeals.length === 0 && !savedLoading ? (
              <div className="nut-saved-state" role="alert">
                <span>{savedError}</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSavedRefresh((value) => value + 1)}>
                  <RotateCw size={13} aria-hidden="true" />
                  Try again
                </button>
              </div>
            ) : savedLoading && savedMeals.length === 0 ? (
              <p className="nut-saved-empty">
                <Loader2 size={14} className="spin" aria-hidden="true" /> Loading saved meals…
              </p>
            ) : savedMeals.length === 0 ? (
              <div className="card-empty nut-saved-empty-wrap">
                <span className="empty-icon" aria-hidden="true">
                  <Bookmark size={22} />
                </span>
                <p className="empty-title">No saved meals yet</p>
                <p className="empty-text">
                  Tap the bookmark icon on any logged food item. It lands here with its calories and macros, ready to log
                  again on another day.
                </p>
              </div>
            ) : (
              <ul className="nut-saved-list">
                {savedMeals.map((meal) => (
                  <li key={meal.id} className="nut-saved-row">
                    <div className="nut-saved-main">
                      <span className="nut-saved-name">{meal.name}</span>
                      <span className="nut-saved-meta">
                        {meal.quantity ? `${meal.quantity} · ` : ''}
                        {Math.round(meal.calories)} kcal
                      </span>
                      <span className="nut-saved-macros">
                        P {formatNum(meal.protein, 1)}g · C {formatNum(meal.carbs, 1)}g · F {formatNum(meal.fats, 1)}g
                      </span>
                    </div>
                    <div className="nut-saved-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm nut-saved-log"
                        onClick={() => void logSavedMeal(meal)}
                        disabled={savedBusy !== null}
                        title={`Log ${meal.name} on ${formatMediumDate(selectedDate)}`}
                      >
                        {savedBusy === `log-${meal.id}` ? (
                          <Loader2 size={13} className="spin" aria-hidden="true" />
                        ) : (
                          <Plus size={13} aria-hidden="true" />
                        )}
                        Log
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm btn-danger-text"
                        onClick={() => void deleteSavedMeal(meal)}
                        disabled={savedBusy !== null}
                        aria-label={`Remove ${meal.name} from Saved Meals`}
                        title="Remove saved meal"
                      >
                        {savedBusy === `delete-saved-${meal.id}` ? (
                          <Loader2 size={14} className="spin" />
                        ) : (
                          <Trash2 size={14} />
                        )}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </section>
      ) : (
      <section className="card mp-card" id="nut-panel-plan" role="tabpanel" aria-labelledby="nut-tab-plan">
        <div className="card-head">
          <div className="card-title-wrap">
            <span className="card-icon" aria-hidden="true">
              <CalendarDays size={17} />
            </span>
            <div>
              <h2 id="meal-plan-title" className="card-title">
                Weekly Meal Plan
              </h2>
              <p className="card-sub">
                Plan breakfast, lunch, dinner and snacks from Saved Meals, then log any meal to today in one click.
              </p>
            </div>
          </div>
          <div className="mp-week-nav">
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={() => setPlanWeek((value) => addDaysKey(value, -7))}
              aria-label="Previous week"
              title="Previous week"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="mp-week-label">
              {formatMonthDay(planWeek)} – {formatMonthDay(addDaysKey(planWeek, 6))}
              {planWeek === thisWeekStart ? ' · This week' : ''}
            </span>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={() => setPlanWeek((value) => addDaysKey(value, 7))}
              aria-label="Next week"
              title="Next week"
            >
              <ChevronRight size={16} />
            </button>
            {planWeek !== thisWeekStart && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPlanWeek(thisWeekStart)}>
                This week
              </button>
            )}
          </div>
        </div>

        {mpError ? (
          <div className="nut-saved-state" role="alert">
            <span>{mpError}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setPlanRefresh((value) => value + 1)}
            >
              <RotateCw size={13} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : savedLoading && savedMeals.length === 0 ? (
          <p className="nut-saved-empty">
            <Loader2 size={14} className="spin" aria-hidden="true" /> Loading saved meals…
          </p>
        ) : savedError && savedMeals.length === 0 ? (
          <div className="nut-saved-state" role="alert">
            <span>{savedError}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSavedRefresh((value) => value + 1)}
            >
              <RotateCw size={13} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : savedMeals.length === 0 ? (
          <div className="card-empty mp-empty">
            <span className="empty-icon" aria-hidden="true">
              <Bookmark size={22} />
            </span>
            <p className="empty-title">Save a meal first</p>
            <p className="empty-text">
              The planner fills each slot from your Saved Meals. Log a meal with “Save to Saved Meals” ticked, then come
              back here to plan your week.
            </p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setNutTab('log')}>
              Go to Meal log
            </button>
          </div>
        ) : mpLoading && planEntries.length === 0 ? (
          <p className="nut-saved-empty">
            <Loader2 size={14} className="spin" aria-hidden="true" /> Loading meal plan…
          </p>
        ) : (
          <div className="mp-scroll">
            <div className="mp-grid" role="group" aria-label="Meal plan for the week">
              <div className="mp-corner" aria-hidden="true" />
              {WEEKDAY_ORDER.map((weekday, dayIndex) => {
                const dateKey = addDaysKey(planWeek, dayIndex);
                return (
                  <div key={weekday} className={`mp-day-head ${isToday(dateKey) ? 'is-today' : ''}`}>
                    <span className="mp-day-name">{WEEKDAY_SHORT[weekday]}</span>
                    <span className="mp-day-date">{formatMonthDay(dateKey)}</span>
                  </div>
                );
              })}
              {MEAL_PLAN_SLOTS.map((slot) => (
                <Fragment key={slot.key}>
                  <div className="mp-slot-label">
                    <span>{slot.label}</span>
                  </div>
                  {WEEKDAY_ORDER.map((weekday, dayIndex) => {
                    const entry =
                      planEntries.find((item) => item.dayIndex === dayIndex && item.slot === slot.key) ?? null;
                    return (
                      <div key={`${dayIndex}-${slot.key}`} className={`mp-cell ${entry ? 'is-filled' : ''}`}>
                        {entry ? (
                          <>
                            <button
                              type="button"
                              className="mp-cell-main"
                              onClick={() => setPlanPicker({ dayIndex, slot: slot.key })}
                              title="Change meal"
                            >
                              <span className="mp-meal-name">{entry.name}</span>
                              <span className="mp-meal-meta">
                                {Math.round(entry.calories)} kcal · P {formatNum(entry.protein, 0)}g
                              </span>
                            </button>
                            <div className="mp-cell-actions">
                              <button
                                type="button"
                                className="mp-log-btn"
                                onClick={() => void logPlanEntry(entry)}
                                disabled={mpBusy !== null}
                                title="Log to Today"
                              >
                                {mpBusy === `log-${entry.id}` ? (
                                  <Loader2 size={12} className="spin" aria-hidden="true" />
                                ) : (
                                  <Plus size={12} aria-hidden="true" />
                                )}
                                Log to Today
                              </button>
                              <button
                                type="button"
                                className="mp-clear-btn"
                                onClick={() => void clearPlanCell(dayIndex, slot.key)}
                                disabled={mpBusy !== null}
                                aria-label={`Remove ${entry.name} from ${WEEKDAY_LONG[weekday]} ${slot.label}`}
                                title="Remove meal"
                              >
                                {mpBusy === `clear-${dayIndex}-${slot.key}` ? (
                                  <Loader2 size={12} className="spin" aria-hidden="true" />
                                ) : (
                                  <X size={12} aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="mp-cell-add"
                            onClick={() => setPlanPicker({ dayIndex, slot: slot.key })}
                            aria-label={`Add a meal for ${WEEKDAY_LONG[weekday]} ${slot.label}`}
                          >
                            <Plus size={13} aria-hidden="true" />
                            Add
                          </button>
                        )}
                      </div>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          </div>
        )}
        <p className="mp-footnote">
          Tap a filled cell to swap the meal. “Log to Today” adds it to today&apos;s food list, wherever you are in the
          week.
        </p>
      </section>
      )}

      <datalist id="fit-exercise-options">
        {EXERCISE_SUGGESTIONS.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {swapIndex !== null && entries[swapIndex] && (
        <Modal
          open
          title="Swap exercise"
          description={`Replace ${entries[swapIndex].name} for this day only. Your weekly split stays the same.`}
          onClose={() => {
            if (!swapBusy) setSwapIndex(null);
          }}
        >
          <form className="form-stack" onSubmit={handleSwapSubmit}>
            <label className="field">
              <span className="field-label">Replacement exercise</span>
              <span className="input-wrap">
                <input
                  type="text"
                  list="fit-exercise-options"
                  value={swapName}
                  maxLength={60}
                  placeholder="e.g. Incline Dumbbell Press"
                  onChange={(event) => {
                    setSwapName(event.target.value);
                    if (swapError) setSwapError(null);
                  }}
                  autoFocus
                />
              </span>
            </label>
            {swapError && (
              <div className="form-error" role="alert">
                {swapError}
              </div>
            )}
            <div className="modal-actions">
              <div />
              <div className="modal-actions-right">
                <button type="button" className="btn btn-secondary" onClick={() => setSwapIndex(null)} disabled={swapBusy}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={swapBusy}>
                  {swapBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                  Swap exercise
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {addOpen && (
        <Modal
          open
          title="Add exercise"
          description="Add an extra exercise to this day only. It will not change your weekly split."
          onClose={() => {
            if (!addBusy) setAddOpen(false);
          }}
        >
          <form className="form-stack" onSubmit={handleAddSubmit}>
            <label className="field">
              <span className="field-label">Exercise name</span>
              <span className="input-wrap">
                <input
                  type="text"
                  list="fit-exercise-options"
                  value={addName}
                  maxLength={60}
                  placeholder="e.g. Bicep Curls"
                  onChange={(event) => {
                    setAddName(event.target.value);
                    if (addError) setAddError(null);
                  }}
                  autoFocus
                />
              </span>
            </label>
            {addTracking === 'cardio' ? (
              <div className="field-row">
                <label className="field">
                  <span className="field-label">
                    Distance <span className="field-optional">optional</span>
                  </span>
                  <span className="input-wrap">
                    <input
                      type="text"
                      value={addDistance}
                      maxLength={20}
                      placeholder="5km / 500m"
                      onChange={(event) => {
                        setAddDistance(event.target.value);
                        if (addError) setAddError(null);
                      }}
                    />
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">
                    Time <span className="field-optional">optional</span>
                  </span>
                  <span className="input-wrap">
                    <input
                      type="text"
                      value={addDuration}
                      maxLength={20}
                      placeholder="24:30 or 90s"
                      onChange={(event) => {
                        setAddDuration(event.target.value);
                        if (addError) setAddError(null);
                      }}
                    />
                  </span>
                </label>
              </div>
            ) : (
              <div className="field-row">
                <label className="field">
                  <span className="field-label">Target sets</span>
                  <span className="input-wrap">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={20}
                      step={1}
                      value={addSets}
                      onChange={(event) => {
                        setAddSets(event.target.value);
                        if (addError) setAddError(null);
                      }}
                    />
                    <span className="input-suffix">sets</span>
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">Target reps</span>
                  <span className="input-wrap">
                    <input
                      type="text"
                      value={addReps}
                      maxLength={20}
                      placeholder="8-12"
                      onChange={(event) => {
                        setAddReps(event.target.value);
                        if (addError) setAddError(null);
                      }}
                    />
                  </span>
                </label>
              </div>
            )}
            {addError && (
              <div className="form-error" role="alert">
                {addError}
              </div>
            )}
            <div className="modal-actions">
              <div />
              <div className="modal-actions-right">
                <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)} disabled={addBusy}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={addBusy}>
                  {addBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                  Add exercise
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {foodModal && (
        <FoodEntryModal
          date={selectedDate}
          entry={foodModal.entry}
          onClose={() => setFoodModal(null)}
          onSaved={onDayUpdate}
        />
      )}

      {planPicker && (
        <Modal
          open
          title={`${WEEKDAY_LONG[WEEKDAY_ORDER[planPicker.dayIndex]]} · ${
            MEAL_PLAN_SLOTS.find((slot) => slot.key === planPicker.slot)?.label ?? ''
          }`}
          description="Pick a Saved Meal for this slot."
          onClose={() => {
            if (!mpBusy) setPlanPicker(null);
          }}
          size="md"
        >
          {savedLoading && savedMeals.length === 0 ? (
            <p className="nut-saved-empty">
              <Loader2 size={14} className="spin" aria-hidden="true" /> Loading saved meals…
            </p>
          ) : savedMeals.length === 0 ? (
            <div className="card-empty mp-empty">
              <span className="empty-icon" aria-hidden="true">
                <Bookmark size={22} />
              </span>
              <p className="empty-title">No saved meals yet</p>
              <p className="empty-text">Save a meal from your food list first, then pick it here.</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setPlanPicker(null);
                  setNutTab('log');
                }}
              >
                Go to Meal log
              </button>
            </div>
          ) : (
            <ul className="mp-picker-list">
              {savedMeals.map((meal) => (
                <li key={meal.id}>
                  <button
                    type="button"
                    className="mp-picker-item"
                    disabled={mpBusy !== null}
                    onClick={() => void setPlanCell(planPicker.dayIndex, planPicker.slot, meal)}
                  >
                    <span className="mp-picker-main">
                      <span className="nut-saved-name">{meal.name}</span>
                      <span className="nut-saved-meta">
                        {Math.round(meal.calories)} kcal · P {formatNum(meal.protein, 1)}g · C {formatNum(meal.carbs, 1)}g
                        · F {formatNum(meal.fats, 1)}g
                      </span>
                    </span>
                    {mpBusy === pickerBusyKey ? (
                      <Loader2 size={15} className="spin" aria-hidden="true" />
                    ) : (
                      <Plus size={15} aria-hidden="true" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {goalEditor && (
        <GoalModals.Nutrition
          date={selectedDate}
          settings={day.settings}
          onClose={() => setGoalEditor(false)}
          onSaved={onDayUpdate}
        />
      )}
    </div>
  );
}
