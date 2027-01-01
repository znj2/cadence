/*
 * Demo Mode sandbox for screen recording.
 *
 * Demo Mode is available only to the demo account (maya@example.com). It lives
 * fully in memory on this device: an API interceptor answers every request from
 * this store, so no call reaches the server and no real database record is read
 * or written while Demo Mode is on. Leaving Demo Mode removes the interceptor
 * and the app reloads the signed-in user's real workspace.
 */

import { setApiInterceptor, type ApiInterceptorOptions } from '../api';
import {
  addDaysKey,
  daysBetweenKeys,
  formatNum,
  startOfWeekMonday,
  todayKey,
  weekdayOf,
} from './date';
import type {
  AnalyticsResponse,
  Companion,
  CompanionItem,
  CompanionType,
  DailyQuote,
  DayBundle,
  EveningCheckin,
  Exercise,
  FitnessResponse,
  FoodEntry,
  Habit,
  HeatmapCell,
  HeatmapWeek,
  LastExerciseLog,
  PlanningBlock,
  PlanningTask,
  Progress,
  ProgressComponent,
  ProgressionPoint,
  ProgressionResponse,
  Settings,
  StudyColor,
  StudySession,
  StudySubject,
  StudyWindow,
  SubjectBreakdown,
  TrendPoint,
  WeeklyAnalysis,
  WeeklyWrap,
  WeeklyWin,
  WorkoutConsistency,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSessionExercise,
} from '../types';

export const DEMO_ACCOUNT_EMAIL = 'maya@example.com';

/** Only the demo account can use Demo Mode. Regular accounts never see its controls. */
export function isDemoAccount(user: { email?: string | null } | null | undefined): boolean {
  return Boolean(user && typeof user.email === 'string' && user.email.trim().toLowerCase() === DEMO_ACCOUNT_EMAIL);
}

/* --------------------------------- Types ---------------------------------- */

interface DemoHabit extends Habit {
  streak: number;
}

interface DemoCompanionState {
  xp: number;
  coins: number;
  type: CompanionType;
  outfit: string | null;
  haircut: string | null;
  lastMeal: string | null;
  unlocked: string[];
  rewardedDates: string[];
}

interface RawDemo {
  date: string;
  settings: Settings;
  habits: DemoHabit[];
  waterMl: number;
  readingPages: number;
  sleepHours: number | null;
  screenMin: number | null;
  foodEntries: FoodEntry[];
  studySessions: StudySession[];
  studySubjects: StudySubject[];
  workoutExercises: WorkoutSessionExercise[];
  restDay: boolean;
  tasks: PlanningTask[];
  wins: WeeklyWin[];
  blocks: PlanningBlock[];
  checkin: EveningCheckin | null;
  notes: string;
  companion: DemoCompanionState;
  quoteIndex: number;
  heatTodayPercent: number;
  statsConsistency: number;
  statsStudyMin: number;
  wrapRevealed: boolean;
  nextId: number;
}

interface DemoRuntime {
  active: boolean;
  auto: boolean;
  raw: RawDemo | null;
  day: DayBundle | null;
  statsRev: number;
}

export interface DemoSnapshot {
  active: boolean;
  auto: boolean;
  date: string;
  day: DayBundle | null;
  wrapRevealed: boolean;
  statsRev: number;
}

/* ------------------------------- Constants -------------------------------- */

const COMPANION_REWARD = { xp: 50, coins: 30 };
const WATER_GOAL_ML = 2500;
const READING_GOAL = 20;
const SCREEN_GOAL_MIN = 90;
const STUDY_TARGET_MIN = 240;
// The sandbox's scripted daily study block completes once 2h 15m is logged so the
// Reel can climb to 100% without adding an extra, unshown study session.
const STUDY_BLOCK_MIN = 135;
const STUDY_DAY = 240;
const CALORIE_GOAL = 2100;
const PROTEIN_GOAL = 110;
const CARBS_GOAL = 240;
const FATS_GOAL = 70;
const HEATMAP_WEEKS = 16;
const TREND_DAYS = 28;

const DEMO_CATALOG: CompanionItem[] = [
  { id: 'dango', category: 'meal', tier: 'basic', name: 'Sweet Dango', description: 'Three little skewers of joy.', cost: 10, icon: 'candy' },
  { id: 'onigiri', category: 'meal', tier: 'basic', name: 'Rice Ball', description: 'A warm, savory snack.', cost: 15, icon: 'rice' },
  { id: 'sushi', category: 'meal', tier: 'premium', name: 'Sushi Platter', description: 'A tidy row of fresh rolls.', cost: 60, icon: 'sushi' },
  { id: 'bandana', category: 'outfit', tier: 'basic', name: 'Bandana', description: 'A crisp everyday neckerchief.', cost: 20, icon: 'bandana' },
  { id: 'hoodie', category: 'outfit', tier: 'premium', name: 'Hoodie', description: 'Soft, structured, always ready.', cost: 70, icon: 'hoodie' },
  { id: 'fluffy', category: 'haircut', tier: 'basic', name: 'Fluffy Cut', description: 'A little extra volume.', cost: 20, icon: 'fluffy' },
];

const DEMO_QUOTES = [
  'Small days, repeated, become a life you are proud of.',
  'Discipline is choosing between what you want now and what you want most.',
  'You do not need a new plan. You need one more quiet hour.',
  'The pace that lasts is the pace you can keep tomorrow.',
];

const DEMO_SUBJECTS: StudySubject[] = [
  { id: 1, name: 'Mathematics', color: 'sky', createdAt: '2026-11-01T08:00:00.000Z' },
  { id: 2, name: 'Computer Science', color: 'sage', createdAt: '2026-11-01T08:00:00.000Z' },
  { id: 3, name: 'Physics', color: 'violet', createdAt: '2026-11-01T08:00:00.000Z' },
  { id: 4, name: 'Spanish', color: 'amber', createdAt: '2026-11-01T08:00:00.000Z' },
];

const DEMO_SETTINGS: Settings = {
  waterUnit: 'ml',
  waterGoal: WATER_GOAL_ML,
  glassMl: 250,
  readingGoal: READING_GOAL,
  screenGoalMin: SCREEN_GOAL_MIN,
  studyTargetMin: STUDY_TARGET_MIN,
  nutritionGoal: 3,
  calorieGoal: CALORIE_GOAL,
  proteinGoal: PROTEIN_GOAL,
  carbsGoal: CARBS_GOAL,
  fatsGoal: FATS_GOAL,
  companionType: 'shiba',
};

function demoMealEntries(): FoodEntry[] {
  return [
    { id: 1, name: 'Overnight oats with banana & peanut butter', quantity: '1 jar', calories: 430, protein: 18, carbs: 58, fats: 14, source: 'saved' },
    { id: 2, name: 'Flat white', quantity: '1 cup', calories: 110, protein: 6, carbs: 9, fats: 6, source: 'manual' },
    { id: 3, name: 'Chicken quinoa bowl', quantity: '1 bowl', calories: 570, protein: 43, carbs: 56, fats: 17, source: 'saved' },
    { id: 4, name: 'Protein shake', quantity: '1 scoop + milk', calories: 190, protein: 28, carbs: 10, fats: 4, source: 'saved' },
    { id: 5, name: 'Dark chocolate', quantity: '2 squares', calories: 85, protein: 1, carbs: 8, fats: 6, source: 'manual' },
    { id: 6, name: 'Salmon, brown rice & broccoli', quantity: '1 plate', calories: 600, protein: 42, carbs: 58, fats: 22, source: 'saved' },
    { id: 7, name: 'Greek yogurt', quantity: '1 pot', calories: 150, protein: 15, carbs: 8, fats: 5, source: 'manual' },
  ];
}

const DEMO_STUDY_SESSIONS = (date: string): StudySession[] => [
  {
    id: 1,
    date,
    minutes: 50,
    label: 'Calculus: integration by parts',
    subjectId: 1,
    subjectName: 'Mathematics',
    subjectColor: 'sky',
    mode: 'countdown',
    createdAt: `${date}T09:00:00.000Z`,
  },
  {
    id: 2,
    date,
    minutes: 25,
    label: 'Spanish vocabulary review',
    subjectId: 4,
    subjectName: 'Spanish',
    subjectColor: 'amber',
    mode: 'stopwatch',
    createdAt: `${date}T11:30:00.000Z`,
  },
];

const DEMO_WORKOUT = (): WorkoutSessionExercise[] => [
  {
    id: 'demo-bench',
    planId: 'demo-bench',
    name: 'Bench Press',
    tracking: 'strength',
    targetSets: 4,
    targetReps: '6-8',
    targetDistance: '',
    targetDuration: '',
    weight: 52.5,
    reps: '8,8,8,7',
    distance: '',
    duration: '',
    done: true,
  },
  {
    id: 'demo-incline',
    planId: 'demo-incline',
    name: 'Incline Dumbbell Press',
    tracking: 'strength',
    targetSets: 3,
    targetReps: '8-10',
    targetDistance: '',
    targetDuration: '',
    weight: null,
    reps: '',
    distance: '',
    duration: '',
    done: false,
  },
  {
    id: 'demo-shoulder',
    planId: 'demo-shoulder',
    name: 'Seated Shoulder Press',
    tracking: 'strength',
    targetSets: 3,
    targetReps: '8-10',
    targetDistance: '',
    targetDuration: '',
    weight: 30,
    reps: '8,8,7',
    distance: '',
    duration: '',
    done: true,
  },
];

const DEMO_EXERCISE_NAMES = ['Bench Press', 'Incline Dumbbell Press', 'Seated Shoulder Press'];

function createRaw(date: string): RawDemo {
  // Fourteen past days plus today (added on level up) give a 15-day streak.
  const rewardedDates = Array.from({ length: 14 }, (_, index) => addDaysKey(date, -(index + 1)));
  return {
    date,
    settings: { ...DEMO_SETTINGS },
    habits: [
      { id: 1, name: 'Wake up at 6:30', createdDate: addDaysKey(date, -30), done: false, streak: 11 },
      { id: 2, name: 'Deep work session', createdDate: addDaysKey(date, -30), done: false, streak: 14 },
      { id: 3, name: 'Stretch for 10 minutes', createdDate: addDaysKey(date, -30), done: false, streak: 7 },
      { id: 4, name: 'No screens after 10 pm', createdDate: addDaysKey(date, -30), done: false, streak: 4 },
    ],
    waterMl: 1000,
    readingPages: 5,
    sleepHours: 8,
    screenMin: 38,
    foodEntries: demoMealEntries(),
    studySessions: DEMO_STUDY_SESSIONS(date),
    studySubjects: DEMO_SUBJECTS.map((subject) => ({ ...subject })),
    workoutExercises: DEMO_WORKOUT(),
    restDay: false,
    tasks: [
      { id: 1, date, title: 'Review lecture notes: thermodynamics', position: 0, done: true, seriesId: null, repeatDays: [] },
      { id: 2, date, title: 'Send thesis outline to supervisor', position: 1, done: true, seriesId: null, repeatDays: [] },
      { id: 3, date, title: 'Book dentist appointment', position: 2, done: true, seriesId: null, repeatDays: [] },
      { id: 4, date, title: 'Finish calculus problem set 4', position: 3, done: false, seriesId: null, repeatDays: [] },
      { id: 5, date, title: 'Meal prep for tomorrow', position: 4, done: false, seriesId: null, repeatDays: [] },
    ],
    wins: [
      { position: 0, title: 'Finish the calculus problem set', done: false },
      { position: 1, title: 'Send the thesis outline to my supervisor', done: false },
      { position: 2, title: 'Five gym sessions and lights out by 11', done: false },
    ],
    blocks: [
      { id: 1, date, title: 'Deep work: thesis outline', startTime: '08:00', endTime: '10:00', category: 'deep', notes: 'Two Pomodoros. Phone in the drawer.' },
      { id: 2, date, title: 'Calculus revision', startTime: '10:15', endTime: '11:45', category: 'study', notes: 'Integration by parts — past paper questions.' },
      { id: 3, date, title: 'Lunch + short walk', startTime: '12:00', endTime: '12:45', category: 'break', notes: '' },
      { id: 4, date, title: 'Gym: Push day', startTime: '16:00', endTime: '17:00', category: 'fitness', notes: 'Bench, incline press, shoulders.' },
      { id: 5, date, title: 'Read & wind down', startTime: '20:30', endTime: '21:15', category: 'personal', notes: '' },
    ],
    checkin: {
      date,
      mood: 4,
      note: 'Two deep work blocks before lunch. Phone stayed in the drawer.',
      updatedAt: `${date}T13:10:00.000Z`,
    },
    notes: '',
    companion: {
      xp: 1980,
      coins: 120,
      type: 'shiba',
      outfit: 'bandana',
      haircut: null,
      lastMeal: 'onigiri',
      unlocked: ['onigiri', 'bandana', 'fluffy'],
      rewardedDates,
    },
    quoteIndex: 0,
    heatTodayPercent: 64,
    statsConsistency: 78,
    statsStudyMin: 990,
    wrapRevealed: false,
    nextId: 1000,
  };
}

/* ------------------------------ Store plumbing ----------------------------- */

let runtime: DemoRuntime = { active: false, auto: false, raw: null, day: null, statsRev: 0 };
let snapshot: DemoSnapshot = { active: false, auto: false, date: '', day: null, wrapRevealed: false, statsRev: 0 };
const listeners = new Set<() => void>();

function emit(): void {
  snapshot = {
    active: runtime.active,
    auto: runtime.auto,
    date: runtime.raw?.date ?? '',
    day: runtime.day,
    wrapRevealed: runtime.raw?.wrapRevealed ?? false,
    statsRev: runtime.statsRev,
  };
  listeners.forEach((listener) => listener());
}

export function subscribeDemo(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDemoSnapshot(): DemoSnapshot {
  return snapshot;
}

function refreshDay(): void {
  if (runtime.raw) runtime.day = buildDemoDay(runtime.raw);
}

function commit(options: { stats?: boolean } = {}): void {
  if (!runtime.raw || !runtime.active) return;
  refreshDay();
  if (options.stats) runtime.statsRev += 1;
  emit();
}

function formatStudyClock(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return `${hours}h ${String(rest).padStart(2, '0')}m`;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function nutritionTotals(entries: FoodEntry[]): { calories: number; protein: number; carbs: number; fats: number } {
  return entries.reduce(
    (totals, entry) => ({
      calories: round1(totals.calories + entry.calories),
      protein: round1(totals.protein + entry.protein),
      carbs: round1(totals.carbs + entry.carbs),
      fats: round1(totals.fats + entry.fats),
    }),
    { calories: 0, protein: 0, carbs: 0, fats: 0 }
  );
}

/* --------------------------------- Progress -------------------------------- */

function buildDemoProgress(raw: RawDemo): Progress {
  const components: ProgressComponent[] = [];
  const tasksToday = raw.tasks.filter((task) => task.date === raw.date);
  if (tasksToday.length > 0) {
    const done = tasksToday.filter((task) => task.done).length;
    components.push({
      key: 'tasks',
      label: 'Tasks',
      active: true,
      value: round4(done / tasksToday.length),
      met: done === tasksToday.length,
      detail: `${done}/${tasksToday.length} done`,
    });
  }
  if (raw.habits.length > 0) {
    const done = raw.habits.filter((habit) => habit.done).length;
    components.push({
      key: 'habits',
      label: 'Habits',
      active: true,
      value: round4(done / raw.habits.length),
      met: done === raw.habits.length,
      detail: `${done}/${raw.habits.length} done`,
    });
  } else {
    components.push({ key: 'habits', label: 'Habits', active: false, value: 0, met: false, detail: 'No habits yet' });
  }

  const waterRatio = clamp(raw.waterMl / WATER_GOAL_ML, 0, 1);
  components.push({
    key: 'water',
    label: 'Water',
    active: true,
    value: round4(waterRatio),
    met: raw.waterMl >= WATER_GOAL_ML,
    detail: `${formatNum(raw.waterMl / 1000, 2)} / ${formatNum(WATER_GOAL_ML / 1000, 2)} L`,
  });

  const readingRatio = clamp(raw.readingPages / READING_GOAL, 0, 1);
  components.push({
    key: 'reading',
    label: 'Reading',
    active: true,
    value: round4(readingRatio),
    met: raw.readingPages >= READING_GOAL,
    detail: `${raw.readingPages}/${READING_GOAL} pages`,
  });

  const sleepMet = raw.sleepHours !== null && raw.sleepHours >= 7.5;
  components.push({
    key: 'sleep',
    label: 'Sleep',
    active: true,
    value: sleepMet ? 1 : 0,
    met: sleepMet,
    detail: raw.sleepHours === null ? 'Not logged · 7.5h target' : `${raw.sleepHours}h / 7.5h`,
  });

  const screenMet = raw.screenMin !== null && raw.screenMin <= SCREEN_GOAL_MIN;
  components.push({
    key: 'screen',
    label: 'Screen time',
    active: true,
    value: screenMet ? 1 : 0,
    met: screenMet,
    detail: raw.screenMin === null ? 'Not logged · max 1h 30m' : `${Math.round(raw.screenMin)}m / max 1h 30m`,
  });

  const studyMinutes = raw.studySessions.reduce((total, session) => total + session.minutes, 0);
  const studyDone = studyMinutes >= STUDY_BLOCK_MIN;
  components.push({
    key: 'study',
    label: 'Study',
    active: true,
    value: studyDone ? 1 : round4(clamp(studyMinutes / STUDY_DAY, 0, 1)),
    met: studyDone,
    detail: `${formatStudyClock(studyMinutes)} / ${formatStudyClock(STUDY_TARGET_MIN)}`,
  });

  if (raw.restDay) {
    components.push({ key: 'workout', label: 'Workout', active: true, value: 1, met: true, detail: 'Rest day' });
  } else if (raw.workoutExercises.length > 0) {
    const done = raw.workoutExercises.filter((exercise) => exercise.done).length;
    const total = raw.workoutExercises.length;
    components.push({
      key: 'workout',
      label: 'Workout',
      active: true,
      value: round4(done / total),
      met: done === total,
      detail: `${done}/${total} exercises`,
    });
  } else {
    components.push({ key: 'workout', label: 'Workout', active: false, value: 0, met: false, detail: 'No session planned' });
  }

  const totals = nutritionTotals(raw.foodEntries);
  const calorieMet = totals.calories >= CALORIE_GOAL;
  const proteinMet = totals.protein >= PROTEIN_GOAL;
  components.push({
    key: 'nutrition',
    label: 'Nutrition',
    active: true,
    value: round4(clamp(totals.calories / CALORIE_GOAL, 0, 1)),
    met: calorieMet && proteinMet,
    detail: `${Math.round(totals.calories)}/${CALORIE_GOAL} kcal · ${Math.round(totals.protein)}/${PROTEIN_GOAL}g protein`,
  });

  const active = components.filter((component) => component.active);
  const sum = active.reduce((total, component) => total + component.value, 0);
  return {
    percent: active.length > 0 ? Math.round((sum / active.length) * 100) : 0,
    completed: active.filter((component) => component.met).length,
    total: active.length,
    components,
  };
}

/* -------------------------------- Companion -------------------------------- */

function xpForLevel(level: number): number {
  return 50 * (level - 1) * level;
}

function levelForXp(xp: number): Pick<Companion, 'level' | 'levelFloor' | 'nextLevelXp' | 'xpToNext' | 'levelProgress'> {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level += 1;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    level,
    levelFloor: floor,
    nextLevelXp: next,
    xpToNext: next - xp,
    levelProgress: next > floor ? Math.min(1, (xp - floor) / (next - floor)) : 0,
  };
}

function buildCompanion(raw: RawDemo): Companion {
  return {
    xp: raw.companion.xp,
    coins: raw.companion.coins,
    type: raw.companion.type,
    outfit: raw.companion.outfit,
    haircut: raw.companion.haircut,
    lastMeal: raw.companion.lastMeal,
    unlocked: [...raw.companion.unlocked],
    rewardedDates: [...raw.companion.rewardedDates],
    ...levelForXp(raw.companion.xp),
    catalog: DEMO_CATALOG,
    reward: COMPANION_REWARD,
  };
}

function streakFor(raw: RawDemo): number {
  const rewarded = new Set(raw.companion.rewardedDates);
  let cursor = raw.date;
  if (!rewarded.has(cursor)) cursor = addDaysKey(cursor, -1);
  let streak = 0;
  while (rewarded.has(cursor)) {
    streak += 1;
    cursor = addDaysKey(cursor, -1);
  }
  return streak;
}

/* ---------------------------------- Day ------------------------------------ */

function buildDemoDay(raw: RawDemo): DayBundle {
  const date = raw.date;
  const habits: DemoHabit[] = raw.habits.map((habit) => ({ ...habit }));
  const totals = nutritionTotals(raw.foodEntries);
  const studyMinutes = raw.studySessions.reduce((total, session) => total + session.minutes, 0);
  const sessionExercises = raw.workoutExercises.map((exercise) => ({ ...exercise }));
  const doneCount = sessionExercises.filter((exercise) => exercise.done).length;
  const totalExercises = sessionExercises.length;
  const allDone = totalExercises > 0 && doneCount === totalExercises;
  const planExercises: Exercise[] = sessionExercises.map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    tracking: exercise.tracking,
    sets: exercise.targetSets,
    reps: exercise.targetReps,
    distance: exercise.targetDistance,
    duration: exercise.targetDuration,
  }));
  const session: WorkoutSession = {
    splitName: 'Push',
    exercises: sessionExercises,
    completed: allDone,
    skipped: false,
    hasLog: true,
    scheduled: true,
    planRest: false,
    rest: raw.restDay,
    manualRest: raw.restDay,
    total: totalExercises,
    doneCount,
  };
  const progress = buildDemoProgress(raw);
  return {
    date,
    settings: { ...raw.settings },
    habits,
    water: { actualMl: raw.waterMl },
    reading: { pages: raw.readingPages },
    sleep: { hours: raw.sleepHours },
    screen: { actualMin: raw.screenMin },
    nutrition: {
      meals: 3,
      ...totals,
      entries: raw.foodEntries.map((entry) => ({ ...entry })),
      goals: { calories: CALORIE_GOAL, protein: PROTEIN_GOAL, carbs: CARBS_GOAL, fats: FATS_GOAL },
    },
    restDay: raw.restDay,
    study: {
      targetMin: raw.settings.studyTargetMin ?? STUDY_TARGET_MIN,
      minutes: studyMinutes,
      sessions: [...raw.studySessions].sort((a, b) => b.id - a.id).map((item) => ({ ...item })),
    },
    workout: {
      weekday: weekdayOf(date),
      plan: { weekday: weekdayOf(date), name: 'Push', exercises: planExercises },
      session,
      completedExerciseIds: sessionExercises.filter((exercise) => exercise.done).map((exercise) => exercise.id),
      checkedCount: doneCount,
      totalExercises,
    },
    blocks: raw.blocks.filter((block) => block.date === date).map((block) => ({ ...block })),
    tasks: raw.tasks.filter((task) => task.date === date).map((task) => ({ ...task })),
    checkin: raw.checkin ? { ...raw.checkin } : null,
    progress,
    companion: buildCompanion(raw),
  };
}

/* ------------------------------ Workout helpers ----------------------------- */

function consistencyOf(raw: RawDemo): WorkoutConsistency {
  const start = addDaysKey(raw.date, -12);
  if (raw.restDay) {
    return { percent: 100, completed: 3, skipped: 0, scheduled: 3, pending: 0, start, end: raw.date };
  }
  const total = raw.workoutExercises.length;
  const done = raw.workoutExercises.filter((exercise) => exercise.done).length;
  const allDone = total > 0 && done === total;
  // Two earlier sessions are complete. Today is open until its last set is logged,
  // so adherence climbs from 67% to 100% when the session completes.
  const completed = 2 + (allDone ? 1 : 0);
  const pending = allDone ? 0 : 1;
  const skipped = 0;
  const scheduled = completed + skipped + pending;
  return {
    percent: scheduled > 0 ? Math.round((completed / scheduled) * 100) : null,
    completed,
    skipped,
    scheduled,
    pending,
    start,
    end: raw.date,
  };
}

function buildWorkoutPlans(raw: RawDemo): WorkoutPlan[] {
  const todayWeekday = weekdayOf(raw.date);
  const templates: Record<number, { name: string; exercises: Exercise[] }> = {
    1: {
      name: 'Push',
      exercises: [
        { id: 'tpl-push-bench', name: 'Bench Press', tracking: 'strength', sets: 4, reps: '6-8', distance: '', duration: '' },
        { id: 'tpl-push-incline', name: 'Incline Dumbbell Press', tracking: 'strength', sets: 3, reps: '8-10', distance: '', duration: '' },
        { id: 'tpl-push-shoulder', name: 'Seated Shoulder Press', tracking: 'strength', sets: 3, reps: '8-10', distance: '', duration: '' },
      ],
    },
    2: {
      name: 'Pull',
      exercises: [
        { id: 'tpl-pull-deadlift', name: 'Deadlift', tracking: 'strength', sets: 3, reps: '5', distance: '', duration: '' },
        { id: 'tpl-pull-lat', name: 'Lat Pulldown', tracking: 'strength', sets: 3, reps: '8-10', distance: '', duration: '' },
        { id: 'tpl-pull-row', name: 'Seated Cable Row', tracking: 'strength', sets: 3, reps: '10-12', distance: '', duration: '' },
      ],
    },
    3: {
      name: 'Zone 2 Run',
      exercises: [
        { id: 'tpl-wed-run', name: 'Running', tracking: 'cardio', sets: 0, reps: '', distance: '5 km', duration: '32 min' },
        { id: 'tpl-wed-legraise', name: 'Hanging Leg Raises', tracking: 'strength', sets: 3, reps: '10-12', distance: '', duration: '' },
      ],
    },
    4: {
      name: 'Legs',
      exercises: [
        { id: 'tpl-legs-squat', name: 'Back Squat', tracking: 'strength', sets: 4, reps: '6-8', distance: '', duration: '' },
        { id: 'tpl-legs-rdl', name: 'Romanian Deadlift', tracking: 'strength', sets: 3, reps: '8-10', distance: '', duration: '' },
        { id: 'tpl-legs-lunge', name: 'Walking Lunges', tracking: 'strength', sets: 3, reps: '10-12', distance: '', duration: '' },
      ],
    },
    5: {
      name: 'Upper Body',
      exercises: [
        { id: 'tpl-fri-ohp', name: 'Overhead Press', tracking: 'strength', sets: 3, reps: '6-8', distance: '', duration: '' },
        { id: 'tpl-fri-pullup', name: 'Pull-Ups', tracking: 'strength', sets: 3, reps: '6-10', distance: '', duration: '' },
        { id: 'tpl-fri-row', name: 'Cable Row', tracking: 'strength', sets: 3, reps: '10-12', distance: '', duration: '' },
      ],
    },
    0: { name: 'Rest', exercises: [] },
    6: { name: 'Rest', exercises: [] },
  };
  return Array.from({ length: 7 }, (_, weekday) => {
    if (weekday === todayWeekday) {
      return {
        weekday,
        name: 'Push',
        exercises: raw.workoutExercises.map((exercise) => ({
          id: exercise.id,
          name: exercise.name,
          tracking: exercise.tracking,
          sets: exercise.targetSets,
          reps: exercise.targetReps,
          distance: exercise.targetDistance,
          duration: exercise.targetDuration,
        })),
        updatedAt: null,
      };
    }
    const template = templates[weekday];
    return {
      weekday,
      name: template.name,
      exercises: template.exercises.map((exercise) => ({ ...exercise })),
      updatedAt: null,
    };
  });
}

function demoLastLogs(raw: RawDemo): Record<string, LastExerciseLog> {
  const previous = addDaysKey(raw.date, -7);
  return {
    'bench press': { date: previous, weight: 51.25, reps: '8,8,8,7', distance: '', duration: '' },
    'incline dumbbell press': { date: previous, weight: 10, reps: '10,10,8', distance: '', duration: '' },
    'seated shoulder press': { date: previous, weight: 28.75, reps: '8,8,7', distance: '', duration: '' },
  };
}

function normalizeSessionExercise(entry: unknown, index: number, fallback: WorkoutSessionExercise | undefined): WorkoutSessionExercise {
  const item = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
  const base: WorkoutSessionExercise =
    fallback ?? {
      id: `demo-extra-${index}`,
      planId: null,
      name: 'Exercise',
      tracking: 'strength',
      targetSets: 3,
      targetReps: '8-12',
      targetDistance: '',
      targetDuration: '',
      weight: null,
      reps: '',
      distance: '',
      duration: '',
      done: false,
    };
  const tracking = item.tracking === 'cardio' ? 'cardio' : base.tracking;
  const rawWeight = item.weight;
  const weight = rawWeight === null || rawWeight === undefined || rawWeight === '' ? null : Number(rawWeight);
  return {
    ...base,
    id: typeof item.id === 'string' && item.id ? item.id : base.id,
    planId: base.planId,
    name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 60) : base.name,
    tracking,
    targetSets: Number.isFinite(Number(item.targetSets)) ? Math.max(0, Number(item.targetSets)) : base.targetSets,
    targetReps: typeof item.targetReps === 'string' ? item.targetReps : base.targetReps,
    targetDistance: typeof item.targetDistance === 'string' ? item.targetDistance : base.targetDistance,
    targetDuration: typeof item.targetDuration === 'string' ? item.targetDuration : base.targetDuration,
    weight: weight !== null && Number.isFinite(weight) ? weight : null,
    reps: typeof item.reps === 'string' ? item.reps : base.reps,
    distance: typeof item.distance === 'string' ? item.distance : base.distance,
    duration: typeof item.duration === 'string' ? item.duration : base.duration,
    done: typeof item.done === 'boolean' ? item.done : base.done,
  };
}

/* --------------------------------- Analytics -------------------------------- */

function seeded(key: string, salt: number): number {
  let hash = (2166136261 ^ salt) >>> 0;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0x5bd1e995);
  hash ^= hash >>> 15;
  return (hash >>> 0) / 4294967296;
}

function studyWindow(totalMinutes: number, sessions: number, start: string | null, end: string | null): StudyWindow {
  const shares: { name: string; color: StudyColor; share: number }[] = [
    { name: 'Mathematics', color: 'sky', share: 0.4 },
    { name: 'Computer Science', color: 'sage', share: 0.27 },
    { name: 'Spanish', color: 'amber', share: 0.16 },
    { name: 'Physics', color: 'violet', share: 0.17 },
  ];
  const subjects: SubjectBreakdown[] = [];
  let allocated = 0;
  shares.forEach((share, index) => {
    const minutes = index === shares.length - 1 ? totalMinutes - allocated : Math.round(totalMinutes * share.share);
    allocated += minutes;
    subjects.push({
      key: `${share.name}|||${share.color}`,
      name: share.name,
      color: share.color,
      minutes,
      sessions: Math.max(1, Math.round(sessions * share.share)),
      percent: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0,
    });
  });
  return { start, end, totalMinutes, sessions, subjects };
}

function average(values: (number | null)[]): number | null {
  const logged = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (logged.length === 0) return null;
  return round1(logged.reduce((total, value) => total + value, 0) / logged.length);
}

function buildAnalytics(raw: RawDemo, end: string): AnalyticsResponse {
  const weekStart = startOfWeekMonday(end);
  const gridStart = addDaysKey(weekStart, -(HEATMAP_WEEKS - 1) * 7);
  const gridEnd = addDaysKey(weekStart, 6);
  const weeks: HeatmapWeek[] = [];
  for (let weekIndex = 0; weekIndex < HEATMAP_WEEKS; weekIndex += 1) {
    const start = addDaysKey(gridStart, weekIndex * 7);
    const days: HeatmapCell[] = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const date = addDaysKey(start, offset);
      if (date > end) {
        days.push({ date, percent: null, completed: 0, total: 0, hasData: false, future: true });
        continue;
      }
      let percent: number;
      if (date === raw.date) {
        percent = raw.heatTodayPercent;
      } else {
        const roll = seeded(date, 7);
        percent = 54 + Math.round(roll * 43);
        if (seeded(date, 3) < 0.07) percent = 32 + Math.round(roll * 16);
      }
      days.push({
        date,
        percent,
        completed: Math.round((percent / 100) * 9),
        total: 9,
        hasData: true,
        future: false,
      });
    }
    weeks.push({ start, days });
  }

  const trendStart = addDaysKey(end, -(TREND_DAYS - 1));
  const todayStudy = raw.studySessions.reduce((total, session) => total + session.minutes, 0);
  const todayTotals = nutritionTotals(raw.foodEntries);
  const points: TrendPoint[] = [];
  for (let index = 0; index < TREND_DAYS; index += 1) {
    const date = addDaysKey(trendStart, index);
    const isToday = date === raw.date;
    const r1 = seeded(date, 11);
    const r2 = seeded(date, 23);
    const r3 = seeded(date, 37);
    points.push({
      date,
      sleepHours: isToday ? raw.sleepHours : round1(7.1 + r1 * 1.2),
      screenMin: isToday ? raw.screenMin : 38 + Math.round(r2 * 44),
      screenGoalMin: SCREEN_GOAL_MIN,
      waterMl: isToday ? raw.waterMl : [1750, 2000, 2250, 2500][Math.floor(r1 * 4)],
      waterGoalMl: WATER_GOAL_ML,
      calories: isToday ? round1(todayTotals.calories) : 1950 + Math.round(r3 * 240),
      protein: isToday ? round1(todayTotals.protein) : 100 + Math.round(r1 * 35),
      carbs: isToday ? round1(todayTotals.carbs) : 200 + Math.round(r2 * 50),
      fats: isToday ? round1(todayTotals.fats) : 62 + Math.round(r3 * 18),
      calorieGoal: CALORIE_GOAL,
      proteinGoal: PROTEIN_GOAL,
      carbsGoal: CARBS_GOAL,
      fatsGoal: FATS_GOAL,
      hasFood: true,
      studyMinutes: isToday ? todayStudy : 60 + Math.round(r3 * 110),
    });
  }
  const weekPoints = points.slice(-7);
  const weeklyStudyTotal = raw.statsStudyMin;
  const monthTotal = weeklyStudyTotal + 2640;
  const allTimeTotal = weeklyStudyTotal + 3240;

  return {
    end,
    heatmap: {
      start: gridStart,
      end: gridEnd,
      today: end,
      weeks,
      hasAnyData: true,
    },
    study: {
      week: studyWindow(weeklyStudyTotal, Math.max(1, Math.round(weeklyStudyTotal / 100)), weekStart, end),
      month: studyWindow(monthTotal, Math.round(monthTotal / 95), `${end.slice(0, 7)}-01`, end),
      allTime: studyWindow(allTimeTotal, Math.round(allTimeTotal / 100), null, null),
    },
    trends: {
      start: trendStart,
      end,
      points,
      weekly: {
        start: addDaysKey(end, -6),
        end,
        sleepAvg: average(weekPoints.map((point) => point.sleepHours)),
        sleepDays: weekPoints.filter((point) => point.sleepHours !== null).length,
        screenAvg: average(weekPoints.map((point) => point.screenMin)),
        screenDays: weekPoints.filter((point) => point.screenMin !== null).length,
        waterAvg: average(weekPoints.map((point) => (point.waterMl > 0 ? point.waterMl : null))),
        waterDays: weekPoints.filter((point) => point.waterMl > 0).length,
        caloriesAvg: average(weekPoints.map((point) => (point.hasFood ? point.calories : null))),
        calorieDays: weekPoints.filter((point) => point.hasFood).length,
        proteinAvg: average(weekPoints.map((point) => (point.hasFood ? point.protein : null))),
        proteinDays: weekPoints.filter((point) => point.hasFood).length,
      },
    },
    fitness: {
      consistency: consistencyOf(raw),
      exerciseNames: [...DEMO_EXERCISE_NAMES],
    },
  };
}

function buildWrap(raw: RawDemo, start: string): WeeklyWrap {
  const currentStart = startOfWeekMonday(raw.date);
  const end = addDaysKey(start, 6);
  const consistency = consistencyOf(raw);
  const level = levelForXp(raw.companion.xp).level;
  const streak = streakFor(raw);
  if (start === currentStart) {
    const elapsedDays = ((weekdayOf(raw.date) + 6) % 7) + 1;
    return {
      start,
      end,
      isCurrent: true,
      consistency: { percent: raw.statsConsistency, daysLogged: elapsedDays },
      study: {
        minutes: raw.statsStudyMin,
        topSubject: { name: 'Mathematics', color: 'sky', minutes: Math.round(raw.statsStudyMin * 0.4) },
      },
      workout: {
        percent: consistency.percent,
        completed: consistency.completed,
        skipped: consistency.skipped,
        scheduled: consistency.scheduled,
      },
      sleep: { avgHours: 7.9, days: elapsedDays },
      screen: { avgMin: 52, days: elapsedDays },
      companion: { level, streak },
    };
  }
  const weeksAgo = Math.max(1, Math.round(daysBetweenKeys(start, currentStart) / 7));
  const studyMinutes = Math.max(600, 840 - weeksAgo * 25);
  return {
    start,
    end,
    isCurrent: false,
    consistency: { percent: Math.max(58, 74 - weeksAgo * 2), daysLogged: 7 },
    study: {
      minutes: studyMinutes,
      topSubject: { name: 'Computer Science', color: 'sage', minutes: Math.round(studyMinutes * 0.36) },
    },
    workout: { percent: 90, completed: 9, skipped: 0, scheduled: 10 },
    sleep: { avgHours: 7.8, days: 7 },
    screen: { avgMin: 56, days: 7 },
    companion: { level, streak },
  };
}

function buildProgression(raw: RawDemo, name: string): ProgressionResponse {
  const target = DEMO_EXERCISE_NAMES.find((item) => item.toLowerCase() === name.trim().toLowerCase()) ?? DEMO_EXERCISE_NAMES[0];
  const bases: Record<string, { start: number; step: number; reps: string }> = {
    'Bench Press': { start: 50, step: 1.25, reps: '8,8,8,7' },
    'Incline Dumbbell Press': { start: 6, step: 1.2, reps: '10,10,8' },
    'Seated Shoulder Press': { start: 26, step: 1.25, reps: '8,8,7' },
  };
  const spec = bases[target];
  const points: ProgressionPoint[] = Array.from({ length: 6 }, (_, index) => {
    const date = addDaysKey(raw.date, -(35 - index * 7));
    const weight = round2(spec.start + spec.step * index);
    const reps = index === 5 && target === 'Incline Dumbbell Press' ? '12' : spec.reps;
    const totalReps = reps === '12' ? 12 : 31;
    return {
      date,
      splitName: 'Push',
      weight,
      reps,
      totalReps,
      volume: round1(weight * totalReps),
    };
  });
  return { exerciseNames: [...DEMO_EXERCISE_NAMES], name: target, points };
}

function buildAnalysis(raw: RawDemo, start: string): WeeklyAnalysis {
  const end = addDaysKey(start, 6);
  const wrap = buildWrap(raw, start);
  return {
    weekStart: start,
    weekEnd: end,
    generatedBy: 'builtin',
    model: null,
    headline: 'A steady week. The daily basics are carrying your consistency now.',
    wins: [
      `${wrap.consistency.percent}% overall consistency with ${wrap.consistency.daysLogged} days logged.`,
      `${formatNum(wrap.study.minutes / 60, 1)}h of focused study, led by Mathematics.`,
      'All four daily habits, water, reading and the full workout session closed out today.',
    ],
    honest: [
      'Screen time still sits close to the 1h 30m limit on a few days.',
      'Sleep is strong this week. Keep lights out at the same time to protect it.',
    ],
    tips: [
      'Start tomorrow with the hardest 50-minute study block before checking messages.',
      'Keep the phone in the drawer for the first deep work block.',
    ],
    historyUsed: true,
    weeksWithData: 8,
    checkinsUsed: 5,
    notice: null,
  };
}

/* ------------------------------ Raw mutations ------------------------------ */

function ensureRaw(): RawDemo | null {
  return runtime.active ? runtime.raw : null;
}

function nextId(raw: RawDemo): number {
  const id = raw.nextId;
  raw.nextId += 1;
  return id;
}

function quoteFor(raw: RawDemo): DailyQuote {
  return { text: DEMO_QUOTES[raw.quoteIndex % DEMO_QUOTES.length], source: 'library', date: raw.date };
}

/* -------------------------------- Actions ---------------------------------- */

export const demoActions = {
  start(email: string | null | undefined, auto: boolean): boolean {
    if (!isDemoAccount({ email })) return false;
    const date = todayKey();
    runtime = { active: true, auto, raw: createRaw(date), day: null, statsRev: runtime.statsRev + 1 };
    refreshDay();
    setApiInterceptor(demoRequest);
    emit();
    return true;
  },

  exit(): void {
    setApiInterceptor(null);
    runtime = { active: false, auto: false, raw: null, day: null, statsRev: runtime.statsRev + 1 };
    emit();
  },

  tickHabit(id: number): void {
    const raw = ensureRaw();
    if (!raw) return;
    const habit = raw.habits.find((item) => item.id === id);
    if (!habit || habit.done) return;
    habit.done = true;
    habit.streak += 1;
    commit();
  },

  logWater(ml: number): void {
    const raw = ensureRaw();
    if (!raw) return;
    raw.waterMl = Math.max(0, Math.round(ml));
    commit();
  },

  logReading(pages: number): void {
    const raw = ensureRaw();
    if (!raw) return;
    raw.readingPages = Math.max(0, Math.round(pages));
    commit();
  },

  completeTask(id: number): void {
    const raw = ensureRaw();
    if (!raw) return;
    const task = raw.tasks.find((item) => item.id === id);
    if (!task || task.done) return;
    task.done = true;
    commit();
  },

  addStudy(minutes: number): void {
    const raw = ensureRaw();
    if (!raw) return;
    raw.studySessions.push({
      id: nextId(raw),
      date: raw.date,
      minutes: Math.max(1, Math.round(minutes)),
      label: 'Algorithms: graph traversal',
      subjectId: 2,
      subjectName: 'Computer Science',
      subjectColor: 'sage',
      mode: 'countdown',
      createdAt: `${raw.date}T14:00:00.000Z`,
    });
    commit();
  },

  logWorkoutSet(): void {
    const raw = ensureRaw();
    if (!raw) return;
    const exercise = raw.workoutExercises.find((item) => item.id === 'demo-incline');
    if (!exercise) return;
    exercise.weight = 12;
    exercise.reps = '12';
    exercise.done = true;
    commit();
  },

  levelUpCompanion(): void {
    const raw = ensureRaw();
    if (!raw) return;
    raw.companion.xp += 200;
    raw.companion.coins += COMPANION_REWARD.coins;
    if (!raw.companion.rewardedDates.includes(raw.date)) {
      raw.companion.rewardedDates = [raw.date, ...raw.companion.rewardedDates];
    }
    commit();
  },

  completeWin(position: number): void {
    const raw = ensureRaw();
    if (!raw) return;
    const win = raw.wins.find((item) => item.position === position);
    if (win) win.done = true;
  },

  illuminateToday(): void {
    const raw = ensureRaw();
    if (!raw) return;
    raw.heatTodayPercent = 100;
    commit({ stats: true });
  },

  revealWrap(): void {
    const raw = ensureRaw();
    if (!raw) return;
    raw.wrapRevealed = true;
    emit();
  },

  boostStats(): void {
    const raw = ensureRaw();
    if (!raw) return;
    raw.statsConsistency = 84;
    raw.statsStudyMin = 1110;
    commit({ stats: true });
  },
};

/* ------------------------------ Demo transport ----------------------------- */

function asBody(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function asNumber(value: unknown, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

// Every API call made while Demo Mode is on is answered here in memory.
function demoRequest(path: string, options: ApiInterceptorOptions): Promise<unknown> {
  const raw = runtime.raw;
  if (!raw || !runtime.active) return Promise.resolve({});
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(path, 'http://demo.cindell.local');
  const p = url.pathname;
  const body = asBody(options.body);
  const respond = (data: unknown) => Promise.resolve(data);
  const dayWithExtra = (extra: Record<string, unknown>) => ({ day: runtime.day, ...extra });
  let match: RegExpMatchArray | null = null;

  /* Day logs and settings */
  if (p === '/api/settings' && method === 'PUT') {
    const target = raw.settings as unknown as Record<string, unknown>;
    for (const key of Object.keys(target)) {
      if (key in body) target[key] = body[key];
    }
    commit();
    return respond({ day: runtime.day });
  }
  if (/^\/api\/day\/[^/]+$/.test(p) && method === 'GET') return respond({ day: runtime.day });
  if (/^\/api\/day\/[^/]+\/water$/.test(p) && method === 'PUT') {
    raw.waterMl = Math.max(0, Math.round(asNumber(body.actualMl, raw.waterMl)));
    commit();
    return respond({ day: runtime.day });
  }
  if (/^\/api\/day\/[^/]+\/reading$/.test(p) && method === 'PUT') {
    raw.readingPages = Math.max(0, Math.round(asNumber(body.pages, raw.readingPages)));
    commit();
    return respond({ day: runtime.day });
  }
  if (/^\/api\/day\/[^/]+\/sleep$/.test(p) && method === 'PUT') {
    raw.sleepHours = body.hours === null || body.hours === undefined || body.hours === '' ? null : asNumber(body.hours, 0);
    commit();
    return respond({ day: runtime.day });
  }
  if (/^\/api\/day\/[^/]+\/screen$/.test(p) && method === 'PUT') {
    raw.screenMin = body.actualMin === null || body.actualMin === undefined || body.actualMin === '' ? null : Math.max(0, Math.round(asNumber(body.actualMin, 0)));
    commit();
    return respond({ day: runtime.day });
  }
  if (/^\/api\/day\/[^/]+\/rest$/.test(p) && method === 'PUT') {
    raw.restDay = Boolean(body.restDay);
    commit();
    return respond({ day: runtime.day, consistency: consistencyOf(raw) });
  }

  /* Habits */
  if ((match = p.match(/^\/api\/habits\/(\d+)\/log$/)) && method === 'PUT') {
    const habit = raw.habits.find((item) => item.id === Number(match![1]));
    if (habit) {
      const nextDone = Boolean(body.done);
      if (nextDone !== habit.done) {
        habit.streak = Math.max(0, habit.streak + (nextDone ? 1 : -1));
        habit.done = nextDone;
      }
    }
    commit();
    return respond({ day: runtime.day });
  }
  if (p === '/api/habits' && method === 'GET') return respond({ habits: raw.habits });
  if (p === '/api/habits' && method === 'POST') {
    const name = asString(body.name).trim().slice(0, 60) || 'New habit';
    raw.habits.push({ id: nextId(raw), name, createdDate: raw.date, done: false, streak: 0 });
    commit();
    return respond({ day: runtime.day });
  }
  if ((match = p.match(/^\/api\/habits\/(\d+)$/)) && method === 'DELETE') {
    raw.habits = raw.habits.filter((item) => item.id !== Number(match![1]));
    commit();
    return respond({ day: runtime.day });
  }

  /* Quotes and milestone */
  if (p === '/api/quotes/current' && method === 'GET') return respond({ quote: quoteFor(raw) });
  if ((p === '/api/quotes/next' || p === '/api/quotes/ai') && method === 'POST') {
    raw.quoteIndex = (raw.quoteIndex + 1) % DEMO_QUOTES.length;
    return respond({ quote: quoteFor(raw) });
  }
  if (p === '/api/milestone' && method === 'GET') return respond({ milestone: null });
  if (p === '/api/milestone' && method === 'PUT') {
    const name = asString(body.name).trim();
    return respond({
      milestone: name ? { name: name.slice(0, 60), targetDate: asString(body.targetDate, addDaysKey(raw.date, 30)) } : null,
    });
  }

  /* Companion */
  if (p === '/api/companion/check-reward' && method === 'POST') {
    return respond({ day: runtime.day, awarded: false, reward: COMPANION_REWARD });
  }
  if (p === '/api/companion/switch' && method === 'POST') {
    raw.companion.type = body.type === 'chick' ? 'chick' : 'shiba';
    raw.settings.companionType = raw.companion.type;
    commit();
    return respond({ day: runtime.day });
  }
  if (/^\/api\/companion\/(buy|equip|feed)$/.test(p) && method === 'POST') {
    if (p.endsWith('/buy')) {
      const item = DEMO_CATALOG.find((entry) => entry.id === asString(body.itemId));
      if (item && !raw.companion.unlocked.includes(item.id) && raw.companion.coins >= item.cost) {
        raw.companion.coins -= item.cost;
        raw.companion.unlocked.push(item.id);
      }
    }
    if (p.endsWith('/equip')) {
      const slot = asString(body.slot);
      const itemId = body.itemId === null || body.itemId === undefined ? null : asString(body.itemId);
      if (slot === 'outfit') raw.companion.outfit = itemId;
      if (slot === 'haircut') raw.companion.haircut = itemId;
    }
    if (p.endsWith('/feed')) raw.companion.lastMeal = asString(body.itemId, raw.companion.lastMeal ?? 'onigiri');
    commit();
    return respond({ day: runtime.day });
  }

  /* Tasks and weekly wins */
  if (p === '/api/tasks' && method === 'GET') {
    const from = url.searchParams.get('from') ?? raw.date;
    const to = url.searchParams.get('to') ?? raw.date;
    return respond({ tasks: raw.tasks.filter((task) => task.date >= from && task.date <= to) });
  }
  if (p === '/api/tasks' && method === 'POST') {
    const date = asString(body.date, raw.date);
    const position = raw.tasks.filter((task) => task.date === date).length;
    const task: PlanningTask = {
      id: nextId(raw),
      date,
      title: asString(body.title).trim().slice(0, 140) || 'New task',
      position,
      done: false,
      seriesId: null,
      repeatDays: Array.isArray(body.repeatDays) ? (body.repeatDays as number[]).filter((day) => Number.isInteger(day)) : [],
    };
    raw.tasks.push(task);
    commit();
    return respond({ task, day: runtime.day });
  }
  if (p === '/api/tasks/reorder' && method === 'PUT') {
    const date = asString(body.date, raw.date);
    const ids = Array.isArray(body.ids) ? (body.ids as number[]) : [];
    const dayTasks = raw.tasks.filter((task) => task.date === date);
    ids.forEach((id, position) => {
      const task = dayTasks.find((item) => item.id === id);
      if (task) task.position = position;
    });
    return respond({ date, tasks: dayTasks.sort((a, b) => a.position - b.position) });
  }
  if (p === '/api/tasks/carry' && method === 'POST') {
    return respond({ added: 0, skipped: 0, tasks: raw.tasks, day: runtime.day });
  }
  if ((match = p.match(/^\/api\/tasks\/series\/(\d+)$/)) && (method === 'PUT' || method === 'DELETE')) {
    // Series edits stay in the sandbox; removing a series leaves earlier days as they are.
    if (method === 'PUT' && typeof body.title === 'string') {
      const seriesId = Number(match![1]);
      for (const task of raw.tasks) {
        if (task.seriesId === seriesId) task.title = body.title.trim().slice(0, 140) || task.title;
      }
    }
    commit();
    return respond({ ok: true, day: runtime.day });
  }
  if ((match = p.match(/^\/api\/tasks\/(\d+)$/)) && method === 'PUT') {
    const task = raw.tasks.find((item) => item.id === Number(match![1]));
    if (task) {
      if (typeof body.done === 'boolean') task.done = body.done;
      if (typeof body.title === 'string') task.title = body.title.trim().slice(0, 140);
    }
    commit();
    return respond({ task, day: runtime.day });
  }
  if ((match = p.match(/^\/api\/tasks\/(\d+)$/)) && method === 'DELETE') {
    raw.tasks = raw.tasks.filter((item) => item.id !== Number(match![1]));
    commit();
    return respond({ ok: true, skipped: false, day: runtime.day });
  }
  if (p === '/api/wins' && method === 'GET') {
    const start = url.searchParams.get('start') ?? startOfWeekMonday(raw.date);
    return respond({ weekStart: start, wins: raw.wins.map((win) => ({ ...win })) });
  }
  if (p === '/api/wins' && method === 'PUT') {
    const start = asString(body.start, startOfWeekMonday(raw.date));
    const position = clamp(Math.round(asNumber(body.position, 0)), 0, 2);
    const title = asString(body.title).trim().slice(0, 100);
    let win = raw.wins.find((item) => item.position === position);
    if (!win) {
      win = { position, title: '', done: false };
      raw.wins.push(win);
    }
    win.title = title;
    win.done = title ? Boolean(body.done) : false;
    return respond({ weekStart: start, wins: raw.wins.map((item) => ({ ...item })) });
  }

  /* Planning, calendar, check-in */
  if (p === '/api/planning/week' && method === 'GET') {
    const start = url.searchParams.get('start') ?? startOfWeekMonday(raw.date);
    const end = addDaysKey(start, 6);
    return respond({
      start,
      end,
      blocks: raw.blocks.filter((block) => block.date >= start && block.date <= end).map((block) => ({ ...block })),
    });
  }
  if (p === '/api/planning/notes' && method === 'GET') {
    return respond({ content: raw.notes, updatedAt: raw.notes ? `${raw.date}T12:00:00.000Z` : null });
  }
  if (p === '/api/planning/notes' && method === 'PUT') {
    raw.notes = asString(body.content).slice(0, 4000);
    return respond({ content: raw.notes, updatedAt: new Date().toISOString() });
  }
  if (p === '/api/planning' && method === 'POST') {
    const block: PlanningBlock = {
      id: nextId(raw),
      date: asString(body.date, raw.date),
      title: asString(body.title).trim().slice(0, 80) || 'Block',
      startTime: asString(body.startTime, '09:00'),
      endTime: asString(body.endTime, '10:00'),
      category: (asString(body.category, 'personal') as PlanningBlock['category']),
      notes: asString(body.notes).slice(0, 400),
    };
    raw.blocks.push(block);
    commit();
    return respond({ day: runtime.day });
  }
  if ((match = p.match(/^\/api\/planning\/(\d+)$/)) && (method === 'PUT' || method === 'DELETE')) {
    const id = Number(match![1]);
    if (method === 'DELETE') {
      raw.blocks = raw.blocks.filter((block) => block.id !== id);
    } else {
      const block = raw.blocks.find((item) => item.id === id);
      if (block) {
        if (typeof body.title === 'string') block.title = body.title.slice(0, 80);
        if (typeof body.startTime === 'string') block.startTime = body.startTime;
        if (typeof body.endTime === 'string') block.endTime = body.endTime;
        if (typeof body.category === 'string') block.category = body.category as PlanningBlock['category'];
        if (typeof body.notes === 'string') block.notes = body.notes.slice(0, 400);
      }
    }
    commit();
    return respond({ day: runtime.day });
  }
  if (p === '/api/calendar' && method === 'GET') return respond({ events: [] });
  if (p === '/api/calendar' && method === 'POST') {
    return respond({ event: { id: nextId(raw), ...body } });
  }
  if (/^\/api\/calendar\/\d+$/.test(p)) {
    return respond(method === 'DELETE' ? { ok: true } : { event: { id: Number(p.split('/').pop()), ...body } });
  }
  if ((match = p.match(/^\/api\/checkins\/(\d{4}-\d{2}-\d{2})$/)) && method === 'PUT') {
    const mood = body.mood === null || body.mood === undefined ? null : asNumber(body.mood, 3);
    const note = asString(body.note).slice(0, 1000);
    raw.checkin = mood === null && !note ? null : { date: match![1], mood, note, updatedAt: new Date().toISOString() };
    commit();
    return respond({ day: runtime.day, checkin: raw.checkin });
  }

  /* Study */
  if (p === '/api/subjects' && method === 'GET') return respond({ subjects: raw.studySubjects });
  if (p === '/api/subjects' && method === 'POST') {
    const colors: StudyColor[] = ['sage', 'sky', 'amber', 'violet', 'slate', 'clay'];
    const subject: StudySubject = {
      id: nextId(raw),
      name: asString(body.name).trim().slice(0, 40) || 'Subject',
      color: colors.includes(body.color as StudyColor) ? (body.color as StudyColor) : 'sage',
      createdAt: new Date().toISOString(),
    };
    raw.studySubjects.push(subject);
    return respond({ subject });
  }
  if ((match = p.match(/^\/api\/subjects\/(\d+)$/)) && (method === 'PUT' || method === 'DELETE')) {
    const id = Number(match![1]);
    if (method === 'DELETE') {
      raw.studySubjects = raw.studySubjects.filter((subject) => subject.id !== id);
      return respond({ ok: true });
    }
    const subject = raw.studySubjects.find((item) => item.id === id);
    if (subject && typeof body.name === 'string') subject.name = body.name.trim().slice(0, 40) || subject.name;
    return respond({ subject });
  }
  if (p === '/api/study/sessions' && method === 'POST') {
    const subject = raw.studySubjects.find((item) => item.id === asNumber(body.subjectId, 1)) ?? raw.studySubjects[0];
    const session: StudySession = {
      id: nextId(raw),
      date: asString(body.date, raw.date),
      minutes: clamp(Math.round(asNumber(body.minutes, 25)), 1, 1440),
      label: asString(body.label, '').slice(0, 100),
      subjectId: subject?.id ?? null,
      subjectName: subject?.name ?? '',
      subjectColor: subject?.color ?? '',
      mode: body.mode === 'stopwatch' || body.mode === 'manual' ? body.mode : 'countdown',
      createdAt: new Date().toISOString(),
    };
    raw.studySessions.push(session);
    commit();
    return respond({ day: runtime.day, sessionId: session.id });
  }
  if ((match = p.match(/^\/api\/study\/sessions\/(\d+)$/)) && method === 'DELETE') {
    raw.studySessions = raw.studySessions.filter((session) => session.id !== Number(match![1]));
    commit();
    return respond({ day: runtime.day });
  }
  if (p === '/api/study/reflections' && method === 'POST') return respond({ ok: true });

  /* Fitness */
  if (p === '/api/fitness' && method === 'GET') {
    const date = url.searchParams.get('date') ?? raw.date;
    const data: FitnessResponse = { plan: buildWorkoutPlans(raw), consistency: consistencyOf(raw), lastLogs: demoLastLogs(raw), date };
    return respond(data);
  }
  if ((match = p.match(/^\/api\/fitness\/session\/[^/]+$/)) && method === 'PUT') {
    if (Array.isArray(body.exercises)) {
      raw.workoutExercises = (body.exercises as unknown[]).map((entry, index) =>
        normalizeSessionExercise(entry, index, raw.workoutExercises[index])
      );
    }
    if (body.completed === true) raw.workoutExercises = raw.workoutExercises.map((exercise) => ({ ...exercise, done: true }));
    if (body.completed === false) raw.workoutExercises = raw.workoutExercises.map((exercise) => ({ ...exercise, done: false }));
    commit();
    return respond({ day: runtime.day, consistency: consistencyOf(raw) });
  }
  if (p === '/api/fitness/progression' && method === 'GET') {
    return respond(buildProgression(raw, url.searchParams.get('name') ?? ''));
  }
  if (/^\/api\/fitness\/plan\/\d+$/.test(p) && method === 'PUT') {
    return respond({ plan: buildWorkoutPlans(raw), day: runtime.day, consistency: consistencyOf(raw) });
  }

  /* Nutrition and meal planning */
  if (p === '/api/nutrition/saved' && method === 'GET') return respond({ meals: [] });
  if (p === '/api/nutrition/saved' && method === 'POST') {
    return respond({
      meal: {
        id: nextId(raw),
        name: asString(body.name, 'Meal'),
        quantity: asString(body.quantity),
        calories: asNumber(body.calories, 0),
        protein: asNumber(body.protein, 0),
        carbs: asNumber(body.carbs, 0),
        fats: asNumber(body.fats, 0),
        createdAt: new Date().toISOString(),
      },
    });
  }
  if (/^\/api\/nutrition\/saved\/\d+\/log$/.test(p) && method === 'POST') {
    return respond({ day: runtime.day, entry: { id: nextId(raw), name: 'Saved meal', quantity: '', calories: 0, protein: 0, carbs: 0, fats: 0, source: 'saved' } });
  }
  if (/^\/api\/nutrition\/saved\/\d+$/.test(p) && method === 'DELETE') return respond({ ok: true });
  if (p === '/api/nutrition/entries' && method === 'POST') {
    const entry: FoodEntry = {
      id: nextId(raw),
      name: asString(body.name).trim().slice(0, 80) || 'Food',
      quantity: asString(body.quantity).slice(0, 60),
      calories: Math.max(0, asNumber(body.calories, 0)),
      protein: Math.max(0, asNumber(body.protein, 0)),
      carbs: Math.max(0, asNumber(body.carbs, 0)),
      fats: Math.max(0, asNumber(body.fats, 0)),
      source: asString(body.source, 'manual'),
    };
    raw.foodEntries.push(entry);
    commit();
    return respond({ day: runtime.day, entry });
  }
  if ((match = p.match(/^\/api\/nutrition\/entries\/(\d+)$/)) && method === 'PUT') {
    const entry = raw.foodEntries.find((item) => item.id === Number(match![1]));
    if (entry) {
      if (typeof body.name === 'string') entry.name = body.name.trim().slice(0, 80) || entry.name;
      if (typeof body.quantity === 'string') entry.quantity = body.quantity.slice(0, 60);
      for (const key of ['calories', 'protein', 'carbs', 'fats'] as const) {
        if (key in body) entry[key] = Math.max(0, asNumber(body[key], entry[key]));
      }
    }
    commit();
    return respond({ day: runtime.day, entry });
  }
  if ((match = p.match(/^\/api\/nutrition\/entries\/(\d+)$/)) && method === 'DELETE') {
    raw.foodEntries = raw.foodEntries.filter((item) => item.id !== Number(match![1]));
    commit();
    return respond({ day: runtime.day });
  }
  if (p === '/api/nutrition/estimate' && method === 'POST') {
    const text = asString(body.text).trim().slice(0, 160) || 'Meal';
    const estimate = { name: text, quantity: '1 serving', calories: 520, protein: 32, carbs: 48, fats: 20 };
    return respond({
      estimate,
      items: [estimate],
      totals: { calories: estimate.calories, protein: estimate.protein, carbs: estimate.carbs, fats: estimate.fats },
      engine: 'builtin',
      model: null,
      notice: null,
    });
  }
  if (p === '/api/meal-plan' && method === 'GET') {
    const weekStart = url.searchParams.get('week') ?? startOfWeekMonday(raw.date);
    return respond({ weekStart, entries: [] });
  }
  if (p === '/api/meal-plan' && method === 'PUT') {
    return respond({ entry: { id: nextId(raw), ...body } });
  }
  if (p === '/api/meal-plan' && method === 'DELETE') return respond({ ok: true });
  if (/^\/api\/meal-plan\/entries\/\d+\/log$/.test(p) && method === 'POST') {
    return respond({ day: runtime.day, entry: { id: nextId(raw), name: 'Planned meal', quantity: '', calories: 0, protein: 0, carbs: 0, fats: 0, source: 'saved' } });
  }

  /* Stats, wrap and export */
  if (p === '/api/analytics' && method === 'GET') {
    return respond(buildAnalytics(raw, url.searchParams.get('end') ?? raw.date));
  }
  if (p === '/api/weekly-wrap' && method === 'GET') {
    return respond({ wrap: buildWrap(raw, url.searchParams.get('start') ?? startOfWeekMonday(raw.date)) });
  }
  if (p === '/api/weekly-wrap/analysis' && method === 'POST') {
    return respond({ analysis: buildAnalysis(raw, asString(body.start, startOfWeekMonday(raw.date))) });
  }
  if (p === '/api/export' && method === 'GET') {
    return respond({ app: 'Cindell', exportedAt: new Date().toISOString(), demo: true });
  }

  /* Goals, vision board and time capsules */
  if (p === '/api/goals' && method === 'GET') return respond({ goals: [] });
  if (p === '/api/goals' && method === 'POST') {
    return respond({
      goal: {
        id: nextId(raw),
        title: asString(body.title, 'New goal').slice(0, 120),
        why: asString(body.why).slice(0, 600),
        notes: '',
        position: 0,
        milestones: [],
      },
    });
  }
  if (/^\/api\/goals\/\d+$/.test(p)) {
    const id = Number(p.split('/').pop());
    if (method === 'DELETE') return respond({ ok: true });
    return respond({
      goal: {
        id,
        title: asString(body.title, 'Goal'),
        why: asString(body.why),
        notes: asString(body.notes),
        position: 0,
        milestones: [],
      },
    });
  }
  if (/^\/api\/goals\/\d+\/milestones/.test(p)) {
    return respond({ goal: { id: Number(p.split('/')[3]), title: 'Goal', why: '', notes: '', position: 0, milestones: [] } });
  }
  if (p === '/api/vision' && method === 'GET') return respond({ pins: [] });
  if (p === '/api/vision' && method === 'POST') {
    return respond({ pin: { id: nextId(raw), kind: asString(body.kind, 'quote'), text: asString(body.text), imageUrl: asString(body.imageUrl), createdAt: new Date().toISOString() } });
  }
  if (/^\/api\/vision\/\d+$/.test(p) && method === 'DELETE') return respond({ ok: true });
  if (p === '/api/capsules' && method === 'GET') return respond({ capsules: [], today: raw.date });
  if (p === '/api/capsules' && method === 'POST') {
    return respond({
      capsule: {
        id: nextId(raw),
        title: asString(body.title, 'Time capsule'),
        unlockDate: asString(body.unlockDate, addDaysKey(raw.date, 365)),
        writtenDate: raw.date,
        createdAt: new Date().toISOString(),
        unlocked: false,
        body: asString(body.body),
        snapshot: null,
      },
    });
  }
  if (/^\/api\/capsules\/\d+$/.test(p) && method === 'DELETE') return respond({ ok: true });

  return respond(method === 'GET' ? {} : { ok: true, ...dayWithExtra({}) });
}
