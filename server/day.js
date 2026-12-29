import { db } from './db.js';
import { computeProgress, trimNumber } from './progress.js';
import { getCompanion } from './companion.js';

const STUDY_COLORS = ['sage', 'sky', 'amber', 'violet', 'slate', 'clay'];
const HEATMAP_WEEKS = 16;
const TREND_DAYS = 28;

export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function addDays(dateKey, delta) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return date.toISOString().slice(0, 10);
}

export function weekdayForDate(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function isRestSplitName(name) {
  const clean = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return clean === 'rest' || clean === 'rest day';
}

// Names that read as cardio or timed work. The UI also lets the user switch any
// exercise between Strength and Cardio, and that stored choice always wins.
const CARDIO_TOKENS = new Set([
  'run', 'running', 'jog', 'jogging', 'sprint', 'sprints', 'sprinting',
  'rowing', 'cycling', 'cycle', 'bike', 'biking', 'spin',
  'swimming', 'swim', 'walking', 'walk', 'plank', 'planks',
  'elliptical', 'treadmill', 'hiking', 'hike', 'skipping', 'cardio', 'aerobics', 'stairmaster',
]);
const CARDIO_PHRASES = ['jump rope', 'stair climber', 'stair master', 'assault bike', 'air bike', 'rowing machine', 'exercise bike'];
const STRENGTH_HINTS = new Set([
  'lunge', 'lunges', 'squat', 'squats', 'press', 'curl', 'curls', 'extension', 'extensions',
  'raise', 'raises', 'fly', 'flyes', 'deadlift', 'deadlifts', 'bench', 'pushup', 'pushups', 'pullup', 'pullups',
]);

export function isCardioExerciseName(name) {
  const clean = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return false;
  const tokens = clean.split(/[^a-z]+/).filter(Boolean);
  if (tokens.some((token) => STRENGTH_HINTS.has(token))) return false;
  if (CARDIO_PHRASES.some((phrase) => clean.includes(phrase))) return true;
  return tokens.some((token) => CARDIO_TOKENS.has(token));
}

export function normalizeExerciseTracking(value, name) {
  if (value === 'cardio' || value === 'strength') return value;
  return isCardioExerciseName(name) ? 'cardio' : 'strength';
}

export function startOfWeek(dateKey) {
  const weekday = weekdayForDate(dateKey);
  const offset = (weekday + 6) % 7; // Monday = 0
  return addDays(dateKey, -offset);
}

/* --------------------------- Tasks: repeating series ----------------------- */

const TASK_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

// Returns a sorted list of unique weekday numbers (0 = Sunday … 6 = Saturday), or null when invalid.
export function normalizeRepeatDays(value) {
  if (!Array.isArray(value) || value.length > 7) return null;
  const days = [];
  for (const item of value) {
    const day = typeof item === 'number' ? item : Number(item);
    if (!Number.isInteger(day) || !TASK_WEEKDAYS.includes(day)) return null;
    if (!days.includes(day)) days.push(day);
  }
  return days.sort((a, b) => a - b);
}

export function parseRepeatDays(raw) {
  if (Array.isArray(raw)) return normalizeRepeatDays(raw) ?? [];
  try {
    const parsed = JSON.parse(raw || '[]');
    return normalizeRepeatDays(parsed) ?? [];
  } catch {
    return [];
  }
}

export function taskFromRow(row) {
  const seriesId = row.series_id ?? null;
  return {
    id: row.id,
    date: row.plan_date,
    title: row.title,
    position: row.position,
    done: Number(row.done) === 1,
    seriesId,
    repeatDays: seriesId === null ? [] : parseRepeatDays(row.repeat_days),
  };
}

// A repeating task is a series row plus one task row per matching day. This fills in any
// missing days in the range, so each day has its own tick, carry-forward and progress entry.
export function materializeTaskSeries(userId, from, to) {
  if (!from || !to || to < from) return;
  const series = db
    .prepare('SELECT id, title, days, start_date FROM task_series WHERE user_id = ? AND start_date <= ?')
    .all(userId, to);
  if (series.length === 0) return;
  const existing = db.prepare(
    'SELECT 1 AS found FROM planning_tasks WHERE user_id = ? AND series_id = ? AND plan_date = ?'
  );
  const maxPosition = db.prepare(
    'SELECT COALESCE(MAX(position), -1) AS max FROM planning_tasks WHERE user_id = ? AND plan_date = ?'
  );
  const insert = db.prepare(
    `INSERT OR IGNORE INTO planning_tasks (user_id, plan_date, title, position, done, series_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?)`
  );
  const now = new Date().toISOString();
  for (const entry of series) {
    const days = parseRepeatDays(entry.days);
    if (days.length === 0) continue;
    const start = from > entry.start_date ? from : entry.start_date;
    for (let date = start; date <= to; date = addDays(date, 1)) {
      if (!days.includes(weekdayForDate(date))) continue;
      if (existing.get(userId, entry.id, date)) continue;
      const position = Number(maxPosition.get(userId, date).max) + 1;
      insert.run(userId, date, entry.title, position, entry.id, now, now);
    }
  }
}

// Visible tasks for a date range, after filling in any repeating tasks due in that range.
export function listTasks(userId, from, to) {
  materializeTaskSeries(userId, from, to);
  return db
    .prepare(
      `SELECT t.id, t.plan_date, t.title, t.position, t.done, t.series_id, s.days AS repeat_days
       FROM planning_tasks t
       LEFT JOIN task_series s ON s.id = t.series_id
       WHERE t.user_id = ? AND t.plan_date BETWEEN ? AND ? AND t.hidden = 0
       ORDER BY t.plan_date ASC, t.position ASC, t.id ASC`
    )
    .all(userId, from, to)
    .map(taskFromRow);
}

/* ----------------------------- Evening check-in ---------------------------- */

export function getCheckin(userId, date) {
  const row = db
    .prepare('SELECT date, mood, note, updated_at FROM day_checkins WHERE user_id = ? AND date = ?')
    .get(userId, date);
  if (!row) return null;
  const mood = row.mood === null || row.mood === undefined ? null : Number(row.mood);
  const note = row.note || '';
  if (mood === null && !note) return null;
  return { date: row.date, mood, note, updatedAt: row.updated_at };
}

function round1(value) {
  return Math.round(Number(value) * 10) / 10;
}

function parseExercises(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseIdList(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parsePlanExercises(raw) {
  return parseExercises(raw)
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry, index) => {
      const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : 'Exercise';
      const tracking = normalizeExerciseTracking(entry.tracking, name);
      const id = typeof entry.id === 'string' && entry.id ? entry.id : `ex-${index}`;
      if (tracking === 'cardio') {
        return {
          id,
          name,
          tracking,
          sets: 0,
          reps: '',
          distance: typeof entry.distance === 'string' ? entry.distance.trim().slice(0, 20) : '',
          duration: typeof entry.duration === 'string' ? entry.duration.trim().slice(0, 20) : '',
        };
      }
      const sets = Number(entry.sets);
      return {
        id,
        name,
        tracking,
        sets: Number.isFinite(sets) && sets > 0 ? Math.round(sets) : 3,
        reps: typeof entry.reps === 'string' && entry.reps.trim() ? entry.reps.trim().slice(0, 20) : '8-12',
        distance: '',
        duration: '',
      };
    });
}

function normalizeStoredSessionExercises(raw) {
  return parseExercises(raw)
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry, index) => {
      const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : 'Exercise';
      const tracking = normalizeExerciseTracking(entry.tracking, name);
      const targetSets = Number(entry.targetSets ?? entry.sets);
      const weight = nullableNumber(entry.weight);
      const reps = typeof entry.reps === 'string' ? entry.reps : '';
      const base = {
        id: typeof entry.id === 'string' && entry.id ? entry.id : `ex-${index}`,
        planId: typeof entry.planId === 'string' && entry.planId ? entry.planId : null,
        name,
        tracking,
      };
      if (tracking === 'cardio') {
        return {
          ...base,
          targetSets: 0,
          targetReps: '',
          targetDistance: typeof entry.targetDistance === 'string' ? entry.targetDistance.trim().slice(0, 20) : '',
          targetDuration: typeof entry.targetDuration === 'string' ? entry.targetDuration.trim().slice(0, 20) : '',
          weight: null,
          reps,
          distance: typeof entry.distance === 'string' ? entry.distance.trim().slice(0, 30) : '',
          duration: typeof entry.duration === 'string' ? entry.duration.trim().slice(0, 30) : '',
          done: entry.done === true,
        };
      }
      return {
        ...base,
        targetSets: Number.isFinite(targetSets) && targetSets > 0 ? Math.round(targetSets) : 3,
        targetReps: typeof entry.targetReps === 'string' ? entry.targetReps : typeof entry.reps === 'string' && typeof entry.targetSets === 'string' ? entry.reps : '8-12',
        targetDistance: '',
        targetDuration: '',
        weight,
        reps,
        distance: '',
        duration: '',
        done: entry.done === true,
      };
    });
}

export function getSettings(userId) {
  const row = db
    .prepare(
      `SELECT water_unit, water_goal, glass_ml, reading_goal, screen_goal_min,
              study_target_min, nutrition_goal, calorie_goal, protein_goal, carbs_goal,
              fats_goal, fitness_start_date, companion_type
       FROM settings WHERE user_id = ?`
    )
    .get(userId);
  return {
    waterUnit: row?.water_unit === 'ml' || row?.water_unit === 'glasses' ? row.water_unit : null,
    waterGoal: row?.water_goal ?? null,
    glassMl: row?.glass_ml ?? 250,
    readingGoal: row?.reading_goal ?? null,
    screenGoalMin: row?.screen_goal_min ?? null,
    studyTargetMin: row?.study_target_min ?? null,
    nutritionGoal: row?.nutrition_goal ?? null,
    calorieGoal: row?.calorie_goal ?? null,
    proteinGoal: row?.protein_goal ?? null,
    carbsGoal: row?.carbs_goal ?? null,
    fatsGoal: row?.fats_goal ?? null,
    fitnessStartDate: row?.fitness_start_date ?? null,
    companionType: row?.companion_type === 'chick' ? 'chick' : 'shiba',
  };
}

export function getWeeklyPlan(userId) {
  const rows = db
    .prepare('SELECT weekday, split_name, exercises, updated_at FROM workout_plans WHERE user_id = ?')
    .all(userId);
  const byDay = new Map(rows.map((row) => [row.weekday, row]));
  return Array.from({ length: 7 }, (_, weekday) => {
    const row = byDay.get(weekday);
    return {
      weekday,
      name: row?.split_name || '',
      exercises: row ? parsePlanExercises(row.exercises) : [],
      updatedAt: row?.updated_at || null,
    };
  });
}

export function buildDay(userId, date) {
  const settings = getSettings(userId);

  const habits = db
    .prepare(
      `SELECT h.id, h.name, h.created_date AS createdDate, COALESCE(l.done, 0) AS done
       FROM habits h
       LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.date = ?
       WHERE h.user_id = ? AND h.created_date <= ?
       ORDER BY h.id ASC`
    )
    .all(date, userId, date)
    .map((row) => ({ id: row.id, name: row.name, createdDate: row.createdDate, done: Number(row.done) === 1 }));

  const log = db
    .prepare(
      `SELECT water_ml, reading_pages, sleep_hours, screen_actual_min, nutrition_meals,
              rest_day, completed_exercise_ids
       FROM day_logs WHERE user_id = ? AND date = ?`
    )
    .get(userId, date);

  const waterMl = Math.max(0, Number(log?.water_ml ?? 0));
  const readingPages = Math.max(0, Number(log?.reading_pages ?? 0));
  const sleepHours = log?.sleep_hours ?? null;
  const screenActualMin = log?.screen_actual_min ?? null;
  const nutritionMeals = Math.max(0, Number(log?.nutrition_meals ?? 0));
  const loggedRestDay = Number(log?.rest_day ?? 0) === 1;
  const completedExerciseIds = parseIdList(log?.completed_exercise_ids);

  const foodRows = db
    .prepare(
      `SELECT id, name, quantity, calories, protein, carbs, fats, source
       FROM food_entries WHERE user_id = ? AND date = ? ORDER BY id ASC`
    )
    .all(userId, date)
    .map((row) => ({
      id: row.id,
      name: row.name,
      quantity: row.quantity || '',
      calories: round1(row.calories),
      protein: round1(row.protein),
      carbs: round1(row.carbs),
      fats: round1(row.fats),
      source: row.source || 'manual',
    }));
  const foodTotals = foodRows.reduce(
    (totals, item) => ({
      calories: totals.calories + item.calories,
      protein: totals.protein + item.protein,
      carbs: totals.carbs + item.carbs,
      fats: totals.fats + item.fats,
    }),
    { calories: 0, protein: 0, carbs: 0, fats: 0 }
  );
  const nutritionTotals = {
    calories: round1(foodTotals.calories),
    protein: round1(foodTotals.protein),
    carbs: round1(foodTotals.carbs),
    fats: round1(foodTotals.fats),
  };

  const sessions = db
    .prepare(
      `SELECT id, date, minutes, label, subject_id AS subjectId, subject_name AS subjectName,
              subject_color AS subjectColor, mode, created_at AS createdAt
       FROM study_sessions WHERE user_id = ? AND date = ? ORDER BY id DESC`
    )
    .all(userId, date)
    .map((row) => ({
      ...row,
      subjectId: row.subjectId ?? null,
      subjectName: row.subjectName || '',
      subjectColor: row.subjectColor || '',
      mode: row.mode || 'manual',
    }));
  const studyMinutes = sessions.reduce((total, session) => total + session.minutes, 0);

  const blocks = db
    .prepare(
      `SELECT id, date, title, start_time AS startTime, end_time AS endTime, category, notes
       FROM planning_blocks WHERE user_id = ? AND date = ? ORDER BY start_time ASC, id ASC`
    )
    .all(userId, date)
    .map((row) => ({ ...row }));

  // Repeating tasks fill in for any matching day before the list and progress are read.
  const tasks = listTasks(userId, date, date);
  const checkin = getCheckin(userId, date);

  const weekday = weekdayForDate(date);
  const planRow = db
    .prepare('SELECT split_name, exercises FROM workout_plans WHERE user_id = ? AND weekday = ?')
    .get(userId, weekday);
  const planName = planRow?.split_name || '';
  const planExercises = planRow ? parsePlanExercises(planRow.exercises) : [];
  const planRest = isRestSplitName(planName) && planExercises.length === 0;

  const sessionRow = db
    .prepare('SELECT split_name, exercises, completed, skipped FROM workout_sessions WHERE user_id = ? AND date = ?')
    .get(userId, date);

  let sessionExercises;
  let sessionSplitName;
  let sessionCompleted;
  let sessionSkipped;

  if (sessionRow) {
    sessionExercises = normalizeStoredSessionExercises(sessionRow.exercises);
    sessionSplitName = sessionRow.split_name || planName;
    const allDone = sessionExercises.length > 0 && sessionExercises.every((entry) => entry.done);
    sessionCompleted = Number(sessionRow.completed) === 1 || allDone;
    sessionSkipped = Number(sessionRow.skipped) === 1 && !sessionCompleted;
  } else {
    const validIds = new Set(planExercises.map((exercise) => exercise.id));
    const checked = new Set(completedExerciseIds.filter((id) => validIds.has(id)));
    sessionExercises = planExercises.map((exercise) => {
      const cardio = exercise.tracking === 'cardio';
      return {
        id: exercise.id,
        planId: exercise.id,
        name: exercise.name,
        tracking: exercise.tracking,
        targetSets: cardio ? 0 : exercise.sets,
        targetReps: cardio ? '' : exercise.reps,
        targetDistance: cardio ? exercise.distance : '',
        targetDuration: cardio ? exercise.duration : '',
        weight: null,
        reps: '',
        distance: '',
        duration: '',
        done: checked.has(exercise.id),
      };
    });
    sessionSplitName = planName;
    sessionCompleted = !planRest && sessionExercises.length > 0 && sessionExercises.every((entry) => entry.done);
    sessionSkipped = false;
  }

  const restDay = planRest || loggedRestDay;
  const doneCount = sessionExercises.filter((entry) => entry.done).length;
  const sessionTotal = sessionExercises.length;
  const completedIds = sessionExercises.filter((entry) => entry.done).map((entry) => entry.id);
  const workoutPlan = {
    weekday,
    name: sessionSplitName,
    exercises: sessionExercises.map((entry) => ({
      id: entry.id,
      name: entry.name,
      tracking: entry.tracking,
      sets: entry.targetSets,
      reps: entry.targetReps,
      distance: entry.targetDistance || '',
      duration: entry.targetDuration || '',
    })),
  };

  const progress = computeProgress({
    habits,
    settings,
    waterMl,
    readingPages,
    sleepHours,
    screenActualMin,
    studyMinutes,
    restDay,
    workoutPlan,
    completedExerciseIds: completedIds,
    nutritionMeals,
    nutritionTotals,
    workoutSession: {
      total: sessionTotal,
      done: doneCount,
      completed: sessionCompleted,
      rest: restDay,
      scheduled: planExercises.length > 0 && !planRest,
    },
    tasks,
  });

  return {
    date,
    settings,
    habits,
    water: { actualMl: waterMl },
    reading: { pages: readingPages },
    sleep: { hours: sleepHours },
    screen: { actualMin: screenActualMin },
    nutrition: {
      meals: nutritionMeals,
      ...nutritionTotals,
      entries: foodRows,
      goals: {
        calories: settings.calorieGoal,
        protein: settings.proteinGoal,
        carbs: settings.carbsGoal,
        fats: settings.fatsGoal,
      },
    },
    restDay,
    study: {
      targetMin: settings.studyTargetMin,
      minutes: studyMinutes,
      sessions,
    },
    workout: {
      weekday,
      plan: workoutPlan,
      session: {
        splitName: sessionSplitName,
        exercises: sessionExercises,
        completed: sessionCompleted,
        skipped: sessionSkipped,
        hasLog: Boolean(sessionRow),
        scheduled: planExercises.length > 0 && !planRest,
        planRest,
        rest: restDay,
        manualRest: loggedRestDay,
        total: sessionTotal,
        doneCount,
      },
      completedExerciseIds: completedIds,
      checkedCount: doneCount,
      totalExercises: sessionTotal,
    },
    blocks,
    tasks,
    checkin,
    progress,
    companion: getCompanion(userId),
  };
}

/* ---------------------- Fitness adherence and progression ---------------------- */

export function computeWorkoutConsistency(userId, endDate) {
  const today = todayKey();
  const end = endDate > today ? today : endDate;
  const plan = getWeeklyPlan(userId);
  const planByDay = new Map(plan.map((entry) => [entry.weekday, entry]));
  const hasScheduled = plan.some((entry) => entry.exercises.length > 0 && !isRestSplitName(entry.name));
  const empty = {
    percent: null,
    completed: 0,
    skipped: 0,
    scheduled: 0,
    pending: 0,
    start: null,
    end: endDate,
  };
  if (!hasScheduled) return empty;

  const settings = getSettings(userId);
  let start = settings.fitnessStartDate || null;
  if (!start) {
    const dates = plan
      .map((entry) => (entry.updatedAt ? String(entry.updatedAt).slice(0, 10) : null))
      .filter((value) => value && isDateKey(value))
      .sort();
    start = dates[0] || null;
  }
  if (!start || start > end) return { ...empty, start };
  const earliest = addDays(end, -399);
  if (start < earliest) start = earliest;

  const sessionRows = db
    .prepare('SELECT date, completed, skipped, exercises FROM workout_sessions WHERE user_id = ? AND date >= ? AND date <= ?')
    .all(userId, start, end);
  const sessionByDate = new Map(sessionRows.map((row) => [row.date, row]));
  const logRows = db
    .prepare('SELECT date, rest_day, completed_exercise_ids FROM day_logs WHERE user_id = ? AND date >= ? AND date <= ?')
    .all(userId, start, end);
  const logByDate = new Map(logRows.map((row) => [row.date, row]));

  let completed = 0;
  let skipped = 0;
  let pending = 0;

  for (let date = start; date <= end; date = addDays(date, 1)) {
    const entry = planByDay.get(weekdayForDate(date));
    if (!entry || entry.exercises.length === 0 || isRestSplitName(entry.name)) continue;
    const log = logByDate.get(date);
    if (log && Number(log.rest_day) === 1) continue; // a chosen recovery day is not a missed workout
    const session = sessionByDate.get(date);
    let isCompleted = false;
    if (session) {
      const entries = normalizeStoredSessionExercises(session.exercises);
      isCompleted =
        Number(session.completed) === 1 ||
        (entries.length > 0 && entries.every((exercise) => exercise.done));
    } else if (log) {
      const completedIds = new Set(parseIdList(log.completed_exercise_ids));
      isCompleted = entry.exercises.every((exercise) => completedIds.has(exercise.id));
    }

    if (isCompleted) {
      completed += 1;
    } else if (session && Number(session.skipped) === 1) {
      skipped += 1;
    } else if (date < end) {
      skipped += 1;
    } else {
      pending += 1; // the current day is still open
    }
  }

  const scheduled = completed + skipped;
  return {
    percent: scheduled > 0 ? Math.round((completed / scheduled) * 100) : null,
    completed,
    skipped,
    scheduled,
    pending,
    start,
    end: endDate,
  };
}

function parseRepsTotal(raw) {
  const text = String(raw || '').trim();
  if (!text) return 0;
  let total = 0;
  for (const part of text.split(/[,;+]/).map((value) => value.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)$/);
    if (range) {
      total += (Number(range[1]) + Number(range[2])) / 2;
      continue;
    }
    const numberMatch = part.match(/\d+(?:\.\d+)?/);
    if (numberMatch) total += Number(numberMatch[0]);
  }
  return round1(total);
}

// Latest logged values for each exercise before a date (lower-case name key).
export function buildLastExerciseLogs(userId, beforeDate) {
  const rows = db
    .prepare('SELECT date, exercises FROM workout_sessions WHERE user_id = ? AND date < ? ORDER BY date DESC')
    .all(userId, beforeDate);
  const found = new Map();
  for (const row of rows) {
    for (const entry of normalizeStoredSessionExercises(row.exercises)) {
      const hasValue =
        entry.weight !== null ||
        entry.reps.trim() !== '' ||
        entry.distance !== '' ||
        entry.duration !== '';
      if (!hasValue) continue;
      const key = entry.name.trim().toLowerCase();
      if (!key || found.has(key)) continue;
      found.set(key, {
        date: row.date,
        weight: entry.weight,
        reps: entry.reps.trim(),
        distance: entry.distance,
        duration: entry.duration,
      });
    }
  }
  return Object.fromEntries(found);
}

export function listLoggedExercises(userId) {
  const rows = db
    .prepare('SELECT exercises FROM workout_sessions WHERE user_id = ? ORDER BY date ASC')
    .all(userId);
  const names = new Map();
  for (const row of rows) {
    for (const entry of normalizeStoredSessionExercises(row.exercises)) {
      if (entry.tracking === 'cardio') continue;
      if (entry.weight === null && entry.reps.trim() === '') continue;
      const key = entry.name.trim().toLowerCase();
      if (!key) continue;
      if (!names.has(key)) names.set(key, entry.name.trim());
    }
  }
  return Array.from(names.values()).sort((a, b) => a.localeCompare(b));
}

export function buildExerciseProgression(userId, exerciseName) {
  const target = String(exerciseName || '').trim().toLowerCase();
  if (!target) return [];
  const rows = db
    .prepare('SELECT date, split_name, exercises FROM workout_sessions WHERE user_id = ? ORDER BY date ASC')
    .all(userId);
  const byDate = new Map();
  for (const row of rows) {
    for (const entry of normalizeStoredSessionExercises(row.exercises)) {
      if (entry.name.trim().toLowerCase() !== target) continue;
      if (entry.tracking === 'cardio') continue;
      if (entry.weight === null && entry.reps.trim() === '') continue;
      const existing = byDate.get(row.date);
      if (existing && existing.weight !== null && (entry.weight === null || entry.weight < existing.weight)) continue;
      const totalReps = parseRepsTotal(entry.reps);
      byDate.set(row.date, {
        date: row.date,
        splitName: row.split_name || '',
        weight: entry.weight,
        reps: entry.reps,
        totalReps,
        volume: entry.weight !== null && totalReps > 0 ? round1(entry.weight * totalReps) : null,
      });
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

/* ------------------------------ Weekly wrap ------------------------------- */

function dayHasData(day) {
  return (
    day.habits.some((habit) => habit.done) ||
    day.water.actualMl > 0 ||
    day.reading.pages > 0 ||
    day.sleep.hours !== null ||
    day.screen.actualMin !== null ||
    day.study.minutes > 0 ||
    day.nutrition.entries.length > 0 ||
    day.workout.session.doneCount > 0 ||
    day.workout.session.hasLog ||
    day.workout.session.manualRest ||
    day.tasks.some((task) => task.done) ||
    Boolean(day.checkin)
  );
}

export function buildWeeklyWrap(userId, endDate) {
  const start = startOfWeek(endDate);
  const end = addDays(start, 6);
  const today = todayKey();
  const plan = getWeeklyPlan(userId);
  const planByDay = new Map(plan.map((entry) => [entry.weekday, entry]));

  let percentSum = 0;
  let consistencyDays = 0;
  let sleepSum = 0;
  let sleepDays = 0;
  let screenSum = 0;
  let screenDays = 0;
  let studyMinutes = 0;
  const subjectMap = new Map();

  for (let date = start; date <= end; date = addDays(date, 1)) {
    if (date > today) continue;
    const day = buildDay(userId, date);
    if (dayHasData(day)) {
      percentSum += day.progress.percent;
      consistencyDays += 1;
    }
    if (day.sleep.hours !== null && Number.isFinite(Number(day.sleep.hours))) {
      sleepSum += Number(day.sleep.hours);
      sleepDays += 1;
    }
    if (day.screen.actualMin !== null && Number.isFinite(Number(day.screen.actualMin))) {
      screenSum += Number(day.screen.actualMin);
      screenDays += 1;
    }
    for (const session of day.study.sessions) {
      const minutes = Math.max(0, Number(session.minutes) || 0);
      studyMinutes += minutes;
      const name = (session.subjectName || '').trim() || 'Unlabelled';
      const color = STUDY_COLORS.includes(session.subjectColor) ? session.subjectColor : 'slate';
      const key = `${name}|||${color}`;
      if (!subjectMap.has(key)) subjectMap.set(key, { name, color, minutes: 0 });
      subjectMap.get(key).minutes += minutes;
    }
  }

  const subjects = Array.from(subjectMap.values()).sort(
    (a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name)
  );
  const topSubject = subjects.length > 0 ? subjects[0] : null;

  let workoutCompleted = 0;
  let workoutSkipped = 0;
  for (let date = start; date <= end; date = addDays(date, 1)) {
    if (date > today) continue;
    const entry = planByDay.get(weekdayForDate(date));
    if (!entry || entry.exercises.length === 0 || isRestSplitName(entry.name)) continue;
    const log = db
      .prepare('SELECT rest_day, completed_exercise_ids FROM day_logs WHERE user_id = ? AND date = ?')
      .get(userId, date);
    if (log && Number(log.rest_day) === 1) continue; // a chosen recovery day is not a missed workout
    const session = db
      .prepare('SELECT completed, skipped, exercises FROM workout_sessions WHERE user_id = ? AND date = ?')
      .get(userId, date);
    let isCompleted = false;
    if (session) {
      const entries = normalizeStoredSessionExercises(session.exercises);
      isCompleted =
        Number(session.completed) === 1 ||
        (entries.length > 0 && entries.every((exercise) => exercise.done));
    } else if (log) {
      const completedIds = new Set(parseIdList(log.completed_exercise_ids));
      isCompleted = entry.exercises.every((exercise) => completedIds.has(exercise.id));
    }
    if (isCompleted) workoutCompleted += 1;
    else if (date < today) workoutSkipped += 1; // today is still open
  }
  const workoutScheduled = workoutCompleted + workoutSkipped;

  const companion = getCompanion(userId);
  const rewardDates = new Set(
    db
      .prepare('SELECT date FROM companion_rewards WHERE user_id = ?')
      .all(userId)
      .map((row) => row.date)
  );
  let cursor = today;
  if (!rewardDates.has(cursor)) cursor = addDays(cursor, -1);
  let streak = 0;
  while (rewardDates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return {
    start,
    end,
    isCurrent: start === startOfWeek(today),
    consistency: {
      percent: consistencyDays > 0 ? Math.round(percentSum / consistencyDays) : null,
      daysLogged: consistencyDays,
    },
    study: { minutes: studyMinutes, topSubject },
    workout: {
      percent: workoutScheduled > 0 ? Math.round((workoutCompleted / workoutScheduled) * 100) : null,
      completed: workoutCompleted,
      skipped: workoutSkipped,
      scheduled: workoutScheduled,
    },
    sleep: { avgHours: sleepDays > 0 ? round1(sleepSum / sleepDays) : null, days: sleepDays },
    screen: { avgMin: screenDays > 0 ? Math.round(screenSum / screenDays) : null, days: screenDays },
    companion: { level: companion.level, streak },
  };
}

/* ------------------------------- Analytics ------------------------------- */

function aggregateStudy(sessions, start, end) {
  const filtered = sessions.filter((session) => {
    if (start && session.date < start) return false;
    if (end && session.date > end) return false;
    return true;
  });
  const groups = new Map();
  let totalMinutes = 0;
  for (const session of filtered) {
    const minutes = Math.max(0, Number(session.minutes) || 0);
    totalMinutes += minutes;
    const name = (session.subjectName || '').trim() || 'Unlabelled';
    const color = STUDY_COLORS.includes(session.subjectColor) ? session.subjectColor : 'slate';
    const key = `${name}|||${color}`;
    if (!groups.has(key)) groups.set(key, { key, name, color, minutes: 0, sessions: 0 });
    const group = groups.get(key);
    group.minutes += minutes;
    group.sessions += 1;
  }
  const subjects = Array.from(groups.values())
    .map((group) => ({
      ...group,
      percent: totalMinutes > 0 ? Math.round((group.minutes / totalMinutes) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  return {
    start: start ?? null,
    end: end ?? null,
    totalMinutes,
    sessions: filtered.length,
    subjects,
  };
}

function averageLogged(values) {
  const logged = values.filter((value) => value !== null && value !== undefined && Number.isFinite(value));
  if (logged.length === 0) return { avg: null, days: 0 };
  return {
    avg: Math.round((logged.reduce((total, value) => total + value, 0) / logged.length) * 10) / 10,
    days: logged.length,
  };
}

export function buildAnalytics(userId, endDate) {
  const weekStart = startOfWeek(endDate);
  const gridStart = addDays(weekStart, -(HEATMAP_WEEKS - 1) * 7);
  const gridEnd = addDays(weekStart, 6);
  const dayByDate = new Map();
  const cellsByDate = new Map();

  for (let date = gridStart; date <= gridEnd; date = addDays(date, 1)) {
    if (date > endDate) {
      cellsByDate.set(date, { date, percent: null, completed: 0, total: 0, hasData: false, future: true });
      continue;
    }
    const day = buildDay(userId, date);
    dayByDate.set(date, day);
    const hasData =
      day.habits.some((habit) => habit.done) ||
      day.water.actualMl > 0 ||
      day.reading.pages > 0 ||
      day.sleep.hours !== null ||
      day.screen.actualMin !== null ||
      day.study.minutes > 0 ||
      day.nutrition.entries.length > 0 ||
      day.workout.session.doneCount > 0 ||
      day.workout.session.hasLog ||
      day.workout.session.manualRest ||
      day.tasks.some((task) => task.done) ||
      Boolean(day.checkin);
    // Planned rest days repeat every week, so only real activity colors a day.
    cellsByDate.set(date, {
      date,
      percent: hasData ? day.progress.percent : 0,
      completed: hasData ? day.progress.completed : 0,
      total: hasData ? day.progress.total : 0,
      hasData,
      future: false,
    });
  }

  const weeks = [];
  for (let index = 0; index < HEATMAP_WEEKS; index += 1) {
    const start = addDays(gridStart, index * 7);
    const days = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const cell = cellsByDate.get(addDays(start, offset));
      if (cell) days.push(cell);
    }
    weeks.push({ start, days });
  }
  const hasAnyData = weeks.some((week) => week.days.some((cell) => cell.hasData && !cell.future));

  const trendStart = addDays(endDate, -(TREND_DAYS - 1));
  const points = [];
  for (let date = trendStart; date <= endDate; date = addDays(date, 1)) {
    const day = dayByDate.get(date);
    if (!day) continue;
    const settings = day.settings;
    const waterGoalMl =
      settings.waterGoal !== null
        ? settings.waterUnit === 'ml'
          ? settings.waterGoal
          : settings.waterGoal * (settings.glassMl || 250)
        : null;
    points.push({
      date,
      sleepHours: day.sleep.hours,
      screenMin: day.screen.actualMin,
      screenGoalMin: settings.screenGoalMin,
      waterMl: day.water.actualMl,
      waterGoalMl,
      calories: day.nutrition.calories,
      protein: day.nutrition.protein,
      carbs: day.nutrition.carbs,
      fats: day.nutrition.fats,
      calorieGoal: settings.calorieGoal,
      proteinGoal: settings.proteinGoal,
      carbsGoal: settings.carbsGoal,
      fatsGoal: settings.fatsGoal,
      hasFood: day.nutrition.entries.length > 0,
      studyMinutes: day.study.minutes,
    });
  }
  const weekPoints = points.slice(-7);
  const sleepAvg = averageLogged(weekPoints.map((point) => point.sleepHours));
  const screenAvg = averageLogged(weekPoints.map((point) => point.screenMin));
  const waterAvg = averageLogged(weekPoints.map((point) => (point.waterMl > 0 ? point.waterMl : null)));
  const caloriesAvg = averageLogged(weekPoints.map((point) => (point.hasFood ? point.calories : null)));
  const proteinAvg = averageLogged(weekPoints.map((point) => (point.hasFood ? point.protein : null)));

  const studyRows = db
    .prepare(
      `SELECT date, minutes, subject_name AS subjectName, subject_color AS subjectColor
       FROM study_sessions WHERE user_id = ? ORDER BY date ASC, id ASC`
    )
    .all(userId);
  const monthStart = `${endDate.slice(0, 7)}-01`;

  return {
    end: endDate,
    heatmap: {
      start: gridStart,
      end: gridEnd,
      today: endDate,
      weeks,
      hasAnyData,
    },
    study: {
      week: aggregateStudy(studyRows, weekStart, endDate),
      month: aggregateStudy(studyRows, monthStart, endDate),
      allTime: aggregateStudy(studyRows.filter((row) => row.date <= endDate), null, null),
    },
    trends: {
      start: trendStart,
      end: endDate,
      points,
      weekly: {
        start: addDays(endDate, -6),
        end: endDate,
        sleepAvg: sleepAvg.avg,
        sleepDays: sleepAvg.days,
        screenAvg: screenAvg.avg,
        screenDays: screenAvg.days,
        waterAvg: waterAvg.avg,
        waterDays: waterAvg.days,
        caloriesAvg: caloriesAvg.avg,
        calorieDays: caloriesAvg.days,
        proteinAvg: proteinAvg.avg,
        proteinDays: proteinAvg.days,
      },
    },
    fitness: {
      consistency: computeWorkoutConsistency(userId, endDate),
      exerciseNames: listLoggedExercises(userId),
    },
  };
}

export function buildStats(userId, end, days) {
  const start = addDays(end, -(days - 1));
  const daily = [];
  const habitTotals = new Map();

  for (let index = 0; index < days; index += 1) {
    const date = addDays(start, index);
    const day = buildDay(userId, date);
    const components = {};
    for (const component of day.progress.components) {
      components[component.key] = {
        active: component.active,
        value: component.value,
        met: component.met,
      };
    }

    const settings = day.settings;
    const waterGoalMl =
      settings.waterGoal !== null
        ? settings.waterUnit === 'ml'
          ? settings.waterGoal
          : settings.waterGoal * (settings.glassMl || 250)
        : null;

    daily.push({
      date,
      percent: day.progress.percent,
      completed: day.progress.completed,
      total: day.progress.total,
      components,
      habitsDone: day.habits.filter((habit) => habit.done).length,
      habitsTotal: day.habits.length,
      waterMl: day.water.actualMl,
      waterGoalMl,
      readingPages: day.reading.pages,
      readingGoal: settings.readingGoal,
      sleepHours: day.sleep.hours,
      screenMin: day.screen.actualMin,
      screenGoalMin: settings.screenGoalMin,
      studyMinutes: day.study.minutes,
      studyTargetMin: settings.studyTargetMin,
      nutritionMeals: day.nutrition.meals,
      nutritionGoal: settings.nutritionGoal,
      calories: day.nutrition.calories,
      protein: day.nutrition.protein,
      carbs: day.nutrition.carbs,
      fats: day.nutrition.fats,
      calorieGoal: settings.calorieGoal,
      proteinGoal: settings.proteinGoal,
      carbsGoal: settings.carbsGoal,
      fatsGoal: settings.fatsGoal,
      restDay: day.restDay,
      workoutExercises: day.workout.totalExercises,
      workoutChecked: day.workout.checkedCount,
      workoutName: day.workout.plan.name,
      blocksCount: day.blocks.length,
      bonusClaimed: day.companion.rewardedDates.includes(date),
      tasksDone: day.tasks.filter((task) => task.done).length,
      tasksTotal: day.tasks.length,
      mood: day.checkin?.mood ?? null,
    });

    for (const habit of day.habits) {
      if (!habitTotals.has(habit.id)) {
        habitTotals.set(habit.id, { id: habit.id, name: habit.name, doneDays: 0, eligibleDays: 0 });
      }
      const entry = habitTotals.get(habit.id);
      entry.eligibleDays += 1;
      if (habit.done) entry.doneDays += 1;
    }
  }

  return {
    start,
    end,
    days,
    daily,
    habitStats: Array.from(habitTotals.values()),
  };
}

export { trimNumber };
