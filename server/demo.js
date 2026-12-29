/*
 * Internal showcase account ("Maya") for marketing screenshots, reels and carousels.
 *
 * The account keeps Founder Lifetime Free access and can sign in while Waitlist Mode is on.
 * It is not an owner account, it never shows on the login page, and it never takes one of
 * the 20 Founding spots.
 *
 * Only the salted scrypt hash of the password is stored in this file, never the password.
 * The sample workspace is seeded once, when the account has no data. Call
 * seedDemoWorkspace again (POST /api/demo/reset from the demo account) to rebuild a fresh
 * eight-week showcase around the current day.
 */

import { computeProgress } from './progress.js';
import { REWARD, findItem } from './catalog.js';

export const DEMO_ACCOUNT = {
  username: 'Maya',
  email: 'maya@example.com',
  passwordHash:
    '8d097c939c22f53a4b4325bf2cce723a:04a3412ecc31651644c4942d1fe3f780da27c39a67eb5594a1b38ef08a811a4b13a1a9c8565a86a0ced178d3d7f8834772541334dac834824c2c5f6af107c7e3',
};

export function isDemoEmail(email) {
  return typeof email === 'string' && email.trim().toLowerCase() === DEMO_ACCOUNT.email;
}

const HISTORY_DAYS = 56;
const STREAK_DAYS = 12;

const DEMO_SETTINGS = {
  waterUnit: 'glasses',
  waterGoal: 8,
  glassMl: 250,
  readingGoal: 20,
  screenGoalMin: 120,
  studyTargetMin: 120,
  nutritionGoal: 3,
  calorieGoal: 2100,
  proteinGoal: 110,
  carbsGoal: 240,
  fatsGoal: 70,
  companionType: 'shiba',
};

/* Showcase rows for the weekly wins and evening check-in features. */
const DEMO_WEEKLY_WINS = [
  ['Finish the calculus problem set', true],
  ['Send the thesis outline to my supervisor', false],
  ['Five gym sessions and lights out by 11', false],
];

const DEMO_EVENING_CHECKINS = [
  [6, 4, 'Two deep work blocks before lunch. Phone stayed in the drawer.'],
  [5, 3, 'Slow start after a short night. The timed past paper saved the day.'],
  [4, 5, 'Best focus of the week — calculus finally clicked.'],
  [3, 4, 'Gym in the morning set up a calm afternoon.'],
  [2, 2, 'Too much scrolling after dinner. Start with the thesis outline tomorrow.'],
  [1, 4, 'Library session with Priya. Fewer tab switches without my phone.'],
  [0, 4, 'Strong day. Tomorrow: finish the problem set before the gym.'],
];

/* Showcase rows for the Goals & Vision page. */
const DEMO_GOALS = [
  {
    title: 'Finish the first draft of my thesis',
    why: 'I want to hand in work I am proud of, and prove to myself that steady days beat last-minute panic.',
    notes: 'Supervisor meeting is every second Thursday. Send the outline before the next one.',
    milestones: [
      ['Write the literature review', true],
      ['Finish chapter 2 methods', true],
      ['Run the main analysis', false],
      ['Draft the discussion', false],
      ['Send the full draft to my supervisor', false],
    ],
  },
  {
    title: 'Build a stronger, calmer body',
    why: 'Training four times a week keeps my head clear and my energy steady through exam season.',
    notes: 'Morning sessions work best. Prep lunch the night before.',
    milestones: [
      ['Train four weeks without missing a planned day', true],
      ['Add 10 kg to my squat', false],
      ['Run 5K in under 28 minutes', false],
    ],
  },
  {
    title: 'Read 12 books this year',
    why: 'I want to trade late-night scrolling for pages that actually stay with me.',
    notes: '',
    milestones: [
      ['Read 3 books', true],
      ['Read 6 books', false],
      ['Read 9 books', false],
      ['Read 12 books', false],
    ],
  },
];

const DEMO_VISION_PINS = [
  { kind: 'quote', text: 'Discipline is choosing between what you want now and what you want most.' },
  { kind: 'reminder', text: 'Phone in the drawer for the first deep work block.' },
  { kind: 'quote', text: 'Small days, repeated, become a life you are proud of.' },
  { kind: 'reminder', text: 'Lights out by 11. Tomorrow starts tonight.' },
];

function insertDemoGoals(db, userId) {
  const now = new Date().toISOString();
  const insertGoal = db.prepare(
    'INSERT INTO goals (user_id, title, why, notes, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertStep = db.prepare(
    'INSERT INTO goal_milestones (user_id, goal_id, title, done, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  DEMO_GOALS.forEach((goal, position) => {
    const info = insertGoal.run(userId, goal.title, goal.why, goal.notes, position, now, now);
    const goalId = Number(info.lastInsertRowid);
    goal.milestones.forEach(([title, done], stepPosition) => {
      insertStep.run(userId, goalId, title, done ? 1 : 0, stepPosition, now, now);
    });
  });
}

function insertDemoVisionPins(db, userId) {
  const now = new Date().toISOString();
  const insertPin = db.prepare(
    "INSERT INTO vision_pins (user_id, kind, text, image_url, created_at) VALUES (?, ?, ?, '', ?)"
  );
  // Insert in reverse so the first quote shows at the top (the list is newest first).
  [...DEMO_VISION_PINS].reverse().forEach((pin) => insertPin.run(userId, pin.kind, pin.text, now));
}

function insertDemoMealPlan(db, userId, today) {
  const meals = db.prepare('SELECT * FROM saved_meals WHERE user_id = ? ORDER BY id ASC').all(userId);
  if (meals.length < 5) return;
  const now = new Date().toISOString();
  const weekStart = addDays(today, -((weekdayFor(today) + 6) % 7));
  const insertPlan = db.prepare(
    `INSERT INTO meal_plan_entries (user_id, week_start, day_index, slot, saved_meal_id, name, quantity, calories, protein, carbs, fats, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, week_start, day_index, slot) DO NOTHING`
  );
  // Saved meal index per day (Monday first): breakfast, lunch, dinner, snacks.
  const week = [
    [4, 1, 3, 2],
    [0, 1, 1, 2],
    [4, 1, 3, 0],
    [0, 1, 1, 2],
    [4, 1, 3, 2],
    [0, 1, 3, null],
    [4, 1, 3, null],
  ];
  const slots = ['breakfast', 'lunch', 'dinner', 'snacks'];
  week.forEach((mealIndexes, dayIndex) => {
    slots.forEach((slot, slotIndex) => {
      const mealIndex = mealIndexes[slotIndex];
      if (mealIndex === null || mealIndex === undefined) return;
      const meal = meals[mealIndex % meals.length];
      insertPlan.run(
        userId,
        weekStart,
        dayIndex,
        slot,
        meal.id,
        meal.name,
        meal.quantity || '',
        meal.calories,
        meal.protein,
        meal.carbs,
        meal.fats,
        now,
        now
      );
    });
  });
}

// Existing demo workspaces seeded before newer showcase features existed get those rows
// once. Only runs for the demo account, and only when a table is empty for it, so nothing
// a person entered is ever overwritten.
export function backfillDemoShowcase(db, userId, today) {
  let changed = false;
  const countOf = (table) =>
    Number(db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id = ?`).get(userId)?.count || 0);
  if (countOf('weekly_wins') === 0 && countOf('day_checkins') === 0) {
    const now = new Date().toISOString();
    const weekStart = addDays(today, -((weekdayFor(today) + 6) % 7));
    const insertWin = db.prepare(
      'INSERT INTO weekly_wins (user_id, week_start, position, title, done, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    DEMO_WEEKLY_WINS.forEach(([title, done], position) => {
      insertWin.run(userId, weekStart, position, title, done ? 1 : 0, now);
    });
    const insertCheckin = db.prepare(
      'INSERT INTO day_checkins (user_id, date, mood, note, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const [offset, mood, note] of DEMO_EVENING_CHECKINS) {
      const date = addDays(today, -offset);
      insertCheckin.run(userId, date, mood, note, `${date}T21:45:00.000Z`);
    }
    changed = true;
  }
  if (countOf('goals') === 0) {
    insertDemoGoals(db, userId);
    changed = true;
  }
  if (countOf('vision_pins') === 0) {
    insertDemoVisionPins(db, userId);
    changed = true;
  }
  if (countOf('meal_plan_entries') === 0) {
    insertDemoMealPlan(db, userId, today);
    changed = true;
  }
  return changed;
}

function addDays(dateKey, delta) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + delta)).toISOString().slice(0, 10);
}

function weekdayFor(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round1(value) {
  return Math.round(Number(value) * 10) / 10;
}

function round2(value) {
  return Math.round(Number(value) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function levelForXp(xp) {
  let level = 1;
  while (50 * level * (level + 1) <= xp) level += 1;
  return level;
}

/* ------------------------------- Workout plan ------------------------------- */

function strength(id, name, sets, reps) {
  return { id, name, tracking: 'strength', sets, reps, distance: '', duration: '' };
}

function cardio(id, name, distance, duration) {
  return { id, name, tracking: 'cardio', sets: 0, reps: '', distance, duration };
}

const PLAN = [
  { weekday: 0, name: 'Rest', exercises: [] },
  {
    weekday: 1,
    name: 'Push',
    exercises: [
      strength('ex-push-bench', 'Bench Press', 4, '6-8'),
      strength('ex-push-incline', 'Incline Dumbbell Press', 3, '8-10'),
      strength('ex-push-shoulder', 'Seated Shoulder Press', 3, '8-10'),
      strength('ex-push-lateral', 'Lateral Raises', 3, '12-15'),
      strength('ex-push-triceps', 'Tricep Pushdowns', 3, '10-12'),
    ],
  },
  {
    weekday: 2,
    name: 'Pull',
    exercises: [
      strength('ex-pull-deadlift', 'Deadlift', 3, '5'),
      strength('ex-pull-lat', 'Lat Pulldown', 3, '8-10'),
      strength('ex-pull-row', 'Seated Cable Row', 3, '10-12'),
      strength('ex-pull-face', 'Face Pulls', 3, '12-15'),
      strength('ex-pull-curl', 'Bicep Curls', 3, '10-12'),
    ],
  },
  {
    weekday: 3,
    name: 'Zone 2 Run',
    exercises: [
      cardio('ex-wed-run', 'Running', '5 km', '32 min'),
      strength('ex-wed-legraise', 'Hanging Leg Raises', 3, '10-12'),
      strength('ex-wed-twist', 'Russian Twists', 3, '20'),
    ],
  },
  {
    weekday: 4,
    name: 'Legs',
    exercises: [
      strength('ex-legs-squat', 'Back Squat', 4, '6-8'),
      strength('ex-legs-rdl', 'Romanian Deadlift', 3, '8-10'),
      strength('ex-legs-lunge', 'Walking Lunges', 3, '10-12'),
      strength('ex-legs-press', 'Leg Press', 3, '10-12'),
      strength('ex-legs-calf', 'Calf Raises', 4, '12-15'),
    ],
  },
  {
    weekday: 5,
    name: 'Upper Body',
    exercises: [
      strength('ex-fri-ohp', 'Overhead Press', 3, '6-8'),
      strength('ex-fri-pullup', 'Pull-Ups', 3, '6-10'),
      strength('ex-fri-incline', 'Incline Dumbbell Press', 3, '8-10'),
      strength('ex-fri-row', 'Cable Row', 3, '10-12'),
      strength('ex-fri-lateral', 'Lateral Raises', 3, '12-15'),
    ],
  },
  { weekday: 6, name: 'Rest', exercises: [] },
];

// Logged numbers for each planned exercise, by training week (0 to 7).
const LOG_SPECS = {
  'ex-push-bench': { base: 52.5, step: 1.25, reps: ['8,8,8,7', '8,8,7,7', '8,8,8,8', '9,8,8,8'] },
  'ex-push-incline': { base: 20, step: 1, reps: ['10,9,8', '9,9,8', '10,10,8', '9,8,8'] },
  'ex-push-shoulder': { base: 32.5, step: 1.25, reps: ['8,8,7', '8,7,7', '8,8,8', '9,8,7'] },
  'ex-push-lateral': { base: 8, step: 0.5, reps: ['15,14,12', '14,12,12', '15,15,12', '12,12,12'] },
  'ex-push-triceps': { base: 22.5, step: 1.25, reps: ['12,12,10', '12,10,10', '12,12,12', '14,12,12'] },
  'ex-pull-deadlift': { base: 90, step: 2.5, reps: ['5,5,5', '5,5,4', '5,5,5', '6,5,5'] },
  'ex-pull-lat': { base: 45, step: 1.25, reps: ['10,10,8', '10,9,8', '10,10,10', '11,10,9'] },
  'ex-pull-row': { base: 47.5, step: 1.25, reps: ['12,10,10', '12,11,10', '12,12,10', '12,12,12'] },
  'ex-pull-face': { base: 20, step: 1.25, reps: ['15,15,12', '15,13,12', '15,15,15', '16,15,12'] },
  'ex-pull-curl': { base: 10, step: 0.5, reps: ['12,10,8', '12,10,10', '12,11,10', '12,12,10'] },
  'ex-wed-run': { baseDistance: 5.2, stepDistance: 0.15, baseDuration: 31, stepDuration: 0.8 },
  'ex-wed-legraise': { bodyweight: true, reps: ['12,10,10', '12,12,10', '12,12,12', '14,12,12'] },
  'ex-wed-twist': { base: 8, step: 0.5, reps: ['20,20,18', '20,18,18', '20,20,20', '22,20,20'] },
  'ex-legs-squat': { base: 70, step: 2.5, reps: ['8,8,7,6', '8,7,7,6', '8,8,8,6', '8,8,8,8'] },
  'ex-legs-rdl': { base: 60, step: 2.5, reps: ['10,9,8', '10,8,8', '10,10,8', '10,10,10'] },
  'ex-legs-lunge': { base: 12, step: 0.5, reps: ['12,12,10', '12,10,10', '12,12,12', '14,12,12'] },
  'ex-legs-press': { base: 110, step: 5, reps: ['12,12,10', '12,10,10', '12,12,12', '12,12,12'] },
  'ex-legs-calf': { base: 40, step: 2.5, reps: ['15,15,12', '15,12,12', '15,15,15', '16,15,12'] },
  'ex-fri-ohp': { base: 32.5, step: 1.25, reps: ['8,8,6', '8,7,6', '8,8,7', '9,8,7'] },
  'ex-fri-pullup': { bodyweight: true, reps: ['8,7,6', '8,8,6', '8,8,7', '9,8,7'] },
  'ex-fri-incline': { base: 20, step: 1, reps: ['10,9,8', '10,9,9', '10,10,8', '10,10,10'] },
  'ex-fri-row': { base: 47.5, step: 1.25, reps: ['10,10,10', '10,10,8', '12,10,10', '12,12,10'] },
  'ex-fri-lateral': { base: 8, step: 0.5, reps: ['15,14,12', '14,12,12', '15,15,12', '12,12,12'] },
};

function sessionExercise(exercise, week, done) {
  const spec = LOG_SPECS[exercise.id] || {};
  const base = { id: exercise.id, planId: exercise.id, name: exercise.name, tracking: exercise.tracking };
  if (exercise.tracking === 'cardio') {
    return {
      ...base,
      targetSets: 0,
      targetReps: '',
      targetDistance: exercise.distance,
      targetDuration: exercise.duration,
      weight: null,
      reps: '',
      distance: done ? `${(spec.baseDistance + spec.stepDistance * week).toFixed(1)} km` : '',
      duration: done ? `${Math.round(spec.baseDuration + spec.stepDuration * week)} min` : '',
      done,
    };
  }
  const weight = done && !spec.bodyweight ? round2(spec.base + spec.step * week) : null;
  return {
    ...base,
    targetSets: exercise.sets,
    targetReps: exercise.reps,
    targetDistance: '',
    targetDuration: '',
    weight,
    reps: done ? spec.reps[week % spec.reps.length] : '',
    distance: '',
    duration: '',
    done,
  };
}

/* ------------------------------ Study material ------------------------------ */

const SUBJECTS = [
  ['Mathematics', 'sky'],
  ['Computer Science', 'sage'],
  ['Physics', 'violet'],
  ['Spanish', 'amber'],
  ['Essay Writing', 'clay'],
];

const SUBJECT_LABELS = {
  Mathematics: [
    'Calculus: integration by parts',
    'Linear algebra: eigenvalues',
    'Probability problem set',
    'Past paper: Pure Maths 1',
    'Calculus: series and limits',
    'Statistics: hypothesis testing',
  ],
  'Computer Science': [
    'Algorithms: graph traversal',
    'Data structures: hash maps',
    'Systems: virtual memory',
    'LeetCode: dynamic programming',
    'Project: API design',
    'Databases: indexing',
  ],
  Physics: [
    'Thermodynamics revision',
    'Mechanics problem set',
    'Electromagnetism notes',
    'Quantum intro: wave functions',
    'Past paper: Physics 2',
  ],
  Spanish: [
    'Spanish listening practice',
    'Vocabulary: 20 new words',
    'Grammar: subjunctive drill',
    'Speaking practice: daily routine',
    'Reading: short story',
  ],
  'Essay Writing': [
    'Essay draft: section 2',
    'Literature review notes',
    'Outline: argument map',
    'Edit: introduction',
    'Source notes: chapter 4',
  ],
};

// Subject and minute range for each weekday, Sunday first.
const STUDY_PATTERN = {
  0: [['Computer Science', 35, 45], ['Mathematics', 30, 45]],
  1: [['Mathematics', 50, 60], ['Computer Science', 50, 65], ['Spanish', 30, 40]],
  2: [['Physics', 55, 65], ['Spanish', 35, 45], ['Essay Writing', 35, 45]],
  3: [['Computer Science', 60, 70], ['Mathematics', 40, 50]],
  4: [['Essay Writing', 50, 60], ['Spanish', 35, 45], ['Physics', 30, 40]],
  5: [['Mathematics', 50, 60], ['Physics', 40, 50], ['Computer Science', 30, 40]],
  6: [['Spanish', 30, 40], ['Essay Writing', 40, 50]],
};

const TODAY_SESSIONS = [
  ['Mathematics', 50, 'Calculus: integration by parts', 'countdown'],
  ['Computer Science', 60, 'Algorithms: graph traversal', 'countdown'],
  ['Spanish', 40, 'Spanish listening practice', 'stopwatch'],
];

const SESSION_TIMES = ['13:00', '16:00', '19:30'];

const REFLECTION_DAYS = [55, 54, 52, 49, 46, 42, 37, 31, 24, 17];
const REFLECTION_NOTES = [
  'Two Pomodoros on integration by parts and it finally clicked.',
  'Best session this week. Phone in the drawer made the difference.',
  'Slow start, strong finish. The first ten minutes are the hardest.',
  'Got stuck on graph traversal, drew it out, and then it made sense.',
  'Listened to a Spanish podcast on the walk and understood most of it.',
  'Essay outline is done. Section 2 needs one more source.',
  'Short session but full focus. Quality over length today.',
  'Lost fifteen minutes to notifications. Do not disturb next time.',
  'Past paper felt easier than last week. The reps are working.',
  'Quiet library, lo-fi on, sixty minutes flew by.',
];
const DISTRACTORS = ['Phone notifications', 'Social media', 'Messages', 'Background noise', 'YouTube'];
const HELPERS = ['Pomodoro timer', 'Lo-fi playlist', 'Library seat', 'Phone in another room', 'Water bottle on the desk'];

/* ------------------------------ Food and meals ------------------------------ */

const MENUS = {
  A: [
    ['Greek yogurt with berries & granola', '1 bowl', 380, 25, 46, 11],
    ['Flat white', '1 cup', 110, 6, 9, 6],
    ['Chicken quinoa bowl', '1 bowl', 570, 43, 56, 17],
    ['Protein shake', '1 scoop + milk', 190, 28, 10, 4],
    ['Salmon, brown rice & broccoli', '1 plate', 600, 42, 58, 22],
    ['Dark chocolate', '2 squares', 85, 1, 8, 6],
  ],
  B: [
    ['Overnight oats with banana & peanut butter', '1 jar', 430, 18, 58, 14],
    ['Flat white', '1 cup', 110, 6, 9, 6],
    ['Turkey & avocado wrap', '1 wrap', 520, 38, 46, 20],
    ['Greek yogurt', '1 pot', 150, 15, 8, 5],
    ['Beef stir-fry with rice', '1 bowl', 680, 45, 72, 22],
    ['Apple', '1 medium', 80, 0.4, 21, 0.3],
  ],
  C: [
    ['Scrambled eggs on sourdough', '2 eggs, 1 slice', 410, 24, 34, 19],
    ['Orange juice', '1 glass', 110, 2, 26, 0],
    ['Lentil & feta salad bowl', '1 bowl', 520, 28, 54, 20],
    ['Protein shake', '1 scoop + milk', 190, 28, 10, 4],
    ['Chicken traybake with sweet potato', '1 plate', 650, 48, 60, 22],
    ['Dark chocolate', '2 squares', 95, 1, 8, 7],
  ],
  D: [
    ['Protein pancakes with berries', '1 stack', 450, 30, 52, 12],
    ['Flat white', '1 cup', 110, 6, 9, 6],
    ['Poke bowl', '1 bowl', 610, 38, 66, 18],
    ['Trail mix', '1 handful', 210, 6, 18, 13],
    ['Homemade pizza & rocket salad', '1/2 pizza', 720, 32, 78, 28],
  ],
};

// Sunday first. Monday uses menu A, the same menu as today.
const MENU_BY_WEEKDAY = ['C', 'A', 'B', 'C', 'A', 'D', 'B'];

const SAVED_MEALS = [
  ['Greek yogurt with berries & granola', '1 bowl', 380, 25, 46, 11],
  ['Chicken quinoa bowl', '1 bowl', 570, 43, 56, 17],
  ['Protein shake', '1 scoop + milk', 190, 28, 10, 4],
  ['Salmon, brown rice & broccoli', '1 plate', 600, 42, 58, 22],
  ['Overnight oats with banana & peanut butter', '1 jar', 430, 18, 58, 14],
];

/* -------------------------------- Planning -------------------------------- */

// [start, end, title, category, notes] for each weekday, Sunday first.
const WEEKDAY_BLOCKS = {
  1: [
    ['06:30', '07:15', 'Morning walk + stretch', 'fitness', 'Easy pace. No phone for the first hour.'],
    ['08:00', '10:00', 'Deep work: thesis outline', 'deep', 'Two Pomodoros. Phone in the drawer.'],
    ['10:15', '11:45', 'Calculus revision', 'study', 'Integration by parts — past paper Q3 to Q6.'],
    ['12:00', '12:45', 'Lunch + short walk', 'break', ''],
    ['13:00', '14:00', 'Admin: inbox & errands', 'admin', 'Clear the inbox. Book the dentist.'],
    ['14:15', '15:45', 'Deep work: project build', 'deep', 'Ship the first working screen.'],
    ['16:00', '17:00', 'Gym: Push day', 'fitness', 'Bench, incline press, shoulders, arms.'],
    ['18:30', '19:30', 'Spanish practice', 'study', 'Listening drills + 20 new words.'],
    ['20:30', '21:15', 'Read & wind down', 'personal', ''],
  ],
  2: [
    ['06:30', '07:15', 'Morning walk + stretch', 'fitness', 'Easy pace. No phone for the first hour.'],
    ['08:00', '10:00', 'Deep work: literature review', 'deep', 'Three sources, one page of notes.'],
    ['10:15', '11:45', 'Physics problem set', 'study', 'Chapter 6 — thermodynamics, questions 1 to 8.'],
    ['12:00', '12:45', 'Lunch + short walk', 'break', ''],
    ['13:00', '14:00', 'Admin: inbox & errands', 'admin', ''],
    ['14:15', '15:45', 'Deep work: thesis outline', 'deep', 'Draft section 2.'],
    ['16:00', '17:00', 'Gym: Pull day', 'fitness', 'Deadlift, pull-downs, rows.'],
    ['18:30', '19:30', 'Essay writing', 'study', '500 words before dinner.'],
    ['20:30', '21:15', 'Read & wind down', 'personal', ''],
  ],
  3: [
    ['06:30', '07:15', 'Morning walk + stretch', 'fitness', 'Easy pace. No phone for the first hour.'],
    ['08:00', '10:00', 'Deep work: project build', 'deep', ''],
    ['10:15', '11:45', 'Algorithms practice', 'study', 'Graph traversal — BFS and DFS drills.'],
    ['12:00', '12:45', 'Lunch + short walk', 'break', ''],
    ['13:00', '14:00', 'Admin: inbox & errands', 'admin', ''],
    ['14:15', '15:45', 'Deep work: literature review', 'deep', ''],
    ['16:00', '17:00', 'Zone 2 run', 'fitness', '30 minutes easy. Keep the heart rate low.'],
    ['18:30', '19:30', 'Spanish listening', 'study', 'One podcast, one short clip.'],
    ['20:30', '21:15', 'Read & wind down', 'personal', ''],
  ],
  4: [
    ['06:30', '07:15', 'Morning walk + stretch', 'fitness', 'Easy pace. No phone for the first hour.'],
    ['08:00', '10:00', 'Deep work: thesis outline', 'deep', 'Section 2, first full pass.'],
    ['10:15', '11:45', 'Essay writing', 'study', 'Draft section 2 — 500 words before lunch.'],
    ['12:00', '12:45', 'Lunch + short walk', 'break', ''],
    ['13:00', '14:00', 'Admin: inbox & errands', 'admin', ''],
    ['14:15', '15:45', 'Deep work: project build', 'deep', ''],
    ['16:00', '17:00', 'Gym: Legs', 'fitness', 'Squat, RDL, lunges, calves.'],
    ['18:30', '19:30', 'Physics review', 'study', 'Flashcards + one past paper question.'],
    ['20:30', '21:15', 'Read & wind down', 'personal', ''],
  ],
  5: [
    ['06:30', '07:15', 'Morning walk + stretch', 'fitness', 'Easy pace. No phone for the first hour.'],
    ['08:00', '10:00', 'Deep work: literature review', 'deep', ''],
    ['10:15', '11:45', 'Calculus past paper', 'study', 'Timed paper. 45 minutes, no notes.'],
    ['12:00', '12:45', 'Lunch + short walk', 'break', ''],
    ['13:00', '14:00', 'Admin: inbox & errands', 'admin', 'Clear the week, plan next week.'],
    ['14:15', '15:45', 'Deep work: weekly review', 'deep', 'What worked, what leaked time.'],
    ['16:00', '17:00', 'Gym: Upper body', 'fitness', 'Press, pull-ups, rows, arms.'],
    ['18:30', '19:30', 'Spanish speaking', 'study', 'Out-loud practice, ten minutes of drill.'],
    ['20:30', '21:15', 'Read & wind down', 'personal', ''],
  ],
  6: [
    ['09:00', '10:30', 'Deep work: weekly review', 'deep', 'What worked, what leaked time.'],
    ['11:00', '12:00', 'Spanish reading', 'study', 'One short story, no dictionary.'],
    ['13:00', '14:30', 'Long walk + coffee', 'personal', ''],
    ['15:00', '16:00', 'Admin: weekly finances', 'admin', ''],
    ['17:00', '18:00', 'Meal prep', 'personal', 'Three lunches for the week.'],
  ],
  0: [
    ['09:30', '11:00', 'Deep work: plan the week', 'deep', 'Three priorities. One big rock a day.'],
    ['11:30', '12:30', 'Physics review', 'study', 'Flashcards + one past paper question.'],
    ['12:30', '13:30', 'Sunday brunch', 'break', ''],
    ['15:00', '16:00', 'Yoga + stretch', 'fitness', 'Twenty minutes slow flow.'],
    ['18:00', '19:00', 'Call family', 'personal', ''],
  ],
};

// [day offset from today, title, done]
const TASKS = [
  [-1, 'Review lecture notes: thermodynamics', true],
  [-1, 'Book gym induction', true],
  [-1, 'Draft weekly plan', true],
  [0, 'Finish calculus problem set 4', false],
  [0, 'Send thesis outline to supervisor', true],
  [0, 'Book dentist appointment', true],
  [0, 'Meal prep for tomorrow', false],
  [1, 'Write 500 words of literature review', false],
  [1, 'Return library books', false],
  [1, 'Review physics notes — chapter 6', false],
  [2, 'Calculus past paper — timed', false],
  [2, 'Order protein powder', false],
  [3, 'Plan weekend study block', false],
  [4, 'Spanish listening drill', false],
  [4, 'Backup laptop files', false],
];

// [day offset from today, title, kind]
const EVENTS = [
  [-10, 'Module registration closes', 'deadline'],
  [-3, 'Gym induction', 'event'],
  [1, 'Study group: Physics', 'event'],
  [2, 'Calculus coursework — final draft', 'deadline'],
  [4, 'Coffee with Priya', 'event'],
  [6, 'Project demo day', 'deadline'],
  [9, 'Spanish mock exam', 'deadline'],
  [12, 'Thesis proposal due', 'deadline'],
  [16, 'Book club: chapter 7', 'event'],
  [21, '10K tune-up race', 'event'],
];

/* --------------------------------- Clearing --------------------------------- */

const USER_TABLES = [
  'day_logs',
  'study_reflections',
  'study_sessions',
  'study_subjects',
  'calendar_events',
  'task_series',
  'planning_tasks',
  'weekly_wins',
  'day_checkins',
  'planning_blocks',
  'workout_plans',
  'workout_sessions',
  'food_entries',
  'saved_meals',
  'goal_milestones',
  'goals',
  'vision_pins',
  'meal_plan_entries',
  'companion_rewards',
  'companion_unlocks',
  'planning_notes',
  'time_capsules',
  'milestones',
  'daily_quotes',
  'quote_seen',
];

export function hasDemoData(db, userId) {
  const tables = ['habits', 'day_logs', 'planning_blocks', 'study_sessions', 'workout_plans', 'workout_sessions', 'food_entries'];
  return tables.some((table) => Number(db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id = ?`).get(userId)?.count || 0) > 0);
}

function clearDemoWorkspace(db, userId, now) {
  db.prepare('DELETE FROM habit_logs WHERE habit_id IN (SELECT id FROM habits WHERE user_id = ?)').run(userId);
  db.prepare('DELETE FROM habits WHERE user_id = ?').run(userId);
  for (const table of USER_TABLES) {
    db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
  }
  db.prepare(
    `UPDATE settings
     SET water_unit = NULL, water_goal = NULL, glass_ml = 250, reading_goal = NULL, screen_goal_min = NULL,
         study_target_min = NULL, nutrition_goal = NULL, calorie_goal = NULL, protein_goal = NULL,
         carbs_goal = NULL, fats_goal = NULL, fitness_start_date = NULL, companion_type = 'shiba', updated_at = ?
     WHERE user_id = ?`
  ).run(now, userId);
  db.prepare(
    `UPDATE companion SET xp = 0, coins = 0, outfit = NULL, haircut = NULL, last_meal = NULL, updated_at = ?
     WHERE user_id = ?`
  ).run(now, userId);
}

/* --------------------------------- Seeding --------------------------------- */

// Clear the demo workspace and rebuild eight weeks of sample data around `today`.
// The caller owns the transaction, so this can run inside the boot migration or an
// HTTP request. Nothing here touches other users.
export function seedDemoWorkspace(db, userId, today) {
  const now = new Date().toISOString();
  clearDemoWorkspace(db, userId, now);
  const rand = mulberry32(20261228);
  const firstDate = addDays(today, -(HISTORY_DAYS - 1));
  const lastIndex = HISTORY_DAYS - 1;
  const dateAt = (index) => addDays(today, index - lastIndex);

  /* Companion reward days: a 12-day streak ending today, plus every third day before it. */
  const rewardIndexes = new Set();
  for (let i = HISTORY_DAYS - STREAK_DAYS; i < HISTORY_DAYS; i += 1) rewardIndexes.add(i);
  for (let i = 0; i < HISTORY_DAYS - STREAK_DAYS; i += 1) {
    if (i % 3 === 0) rewardIndexes.add(i);
  }
  const rewardIndexList = Array.from(rewardIndexes).sort((a, b) => a - b);

  /* Habits and daily ticks */
  const HABITS = [
    ['Wake up at 6:30', 0.84],
    ['Morning walk', 0.88],
    ['Read 20 pages', 0.95],
    ['Deep work session', 0.9],
    ['Stretch for 10 minutes', 0.76],
    ['No screens after 10 pm', 0.7],
  ];
  const insertHabit = db.prepare('INSERT INTO habits (user_id, name, created_date, created_at) VALUES (?, ?, ?, ?)');
  const habitIds = HABITS.map(([name]) =>
    Number(insertHabit.run(userId, name, firstDate, `${firstDate}T07:00:00.000Z`).lastInsertRowid)
  );
  const insertHabitLog = db.prepare('INSERT INTO habit_logs (habit_id, date, done) VALUES (?, ?, ?)');
  const habitMatrix = [];
  const habitsDoneByDay = [];
  for (let i = 0; i < HISTORY_DAYS; i += 1) {
    const date = dateAt(i);
    const row = [];
    HABITS.forEach(([, rate], h) => {
      const early = i < 14 ? 0.12 : 0;
      let done = rewardIndexes.has(i) || rand() < rate - early;
      if (i === lastIndex) done = true;
      row.push(done);
      insertHabitLog.run(habitIds[h], date, done ? 1 : 0);
    });
    habitMatrix.push(row);
    habitsDoneByDay.push(row.filter(Boolean).length);
  }

  /* Scheduled training days, plus the few skipped days and chosen rest days. */
  const scheduled = [];
  for (let i = 0; i < HISTORY_DAYS; i += 1) {
    const weekday = weekdayFor(dateAt(i));
    if (weekday >= 1 && weekday <= 5) scheduled.push(i);
  }
  const pickScheduled = (positions) =>
    positions.map((position) => scheduled[position]).filter((value) => value !== undefined && value !== lastIndex);
  const skipSet = new Set(pickScheduled([9, 22, 31]));
  const restSet = new Set(pickScheduled([14, 27]));

  /* Daily body logs */
  const insertDay = db.prepare(
    `INSERT INTO day_logs (user_id, date, water_ml, reading_pages, sleep_hours, screen_actual_min, nutrition_meals,
                           rest_day, completed_exercise_ids, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)`
  );
  const waterByDay = [];
  const readingByDay = [];
  const sleepByDay = [];
  const screenByDay = [];
  for (let i = 0; i < HISTORY_DAYS; i += 1) {
    const date = dateAt(i);
    const reward = rewardIndexes.has(i);
    let water = reward
      ? 2000 + Math.floor(rand() * 3) * 250
      : [1500, 1750, 2000, 2000, 2250][Math.floor(rand() * 5)];
    let reading = reward ? 20 + Math.floor(rand() * 13) : 8 + Math.floor(rand() * 17);
    if (habitMatrix[i][2] && reading < 20) reading = 20 + Math.floor(rand() * 6);
    let sleep = round1(6.9 + rand() * 1.4);
    let screen = 88 + Math.floor(rand() * 85);
    if (i === lastIndex) {
      water = 2000;
      reading = 26;
      sleep = 7.8;
      screen = 105;
    }
    waterByDay.push(water);
    readingByDay.push(reading);
    sleepByDay.push(sleep);
    screenByDay.push(screen);
    insertDay.run(userId, date, water, reading, sleep, screen, 3, restSet.has(i) ? 1 : 0, `${date}T21:45:00.000Z`);
  }

  /* Study subjects and sessions */
  const insertSubject = db.prepare(
    'INSERT INTO study_subjects (user_id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
  );
  const subjects = {};
  for (const [name, color] of SUBJECTS) {
    const info = insertSubject.run(userId, name, color, `${firstDate}T08:00:00.000Z`, `${firstDate}T08:00:00.000Z`);
    subjects[name] = { id: Number(info.lastInsertRowid), name, color };
  }
  const insertSession = db.prepare(
    `INSERT INTO study_sessions (user_id, date, minutes, label, subject_id, subject_name, subject_color, mode, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const labelCursor = {};
  const nextLabel = (name) => {
    const labels = SUBJECT_LABELS[name];
    const index = (labelCursor[name] ?? 0) % labels.length;
    labelCursor[name] = index + 1;
    return labels[index];
  };
  const studyMinutesByDay = [];
  const firstSessionByDay = [];
  for (let i = 0; i < HISTORY_DAYS; i += 1) {
    const date = dateAt(i);
    const weekday = weekdayFor(date);
    const slots =
      i === lastIndex
        ? TODAY_SESSIONS.map(([name, minutes, label, mode]) => ({ name, minutes, label, mode }))
        : STUDY_PATTERN[weekday].map(([name, min, max], slot) => ({
            name,
            minutes: min + Math.floor(rand() * (max - min + 1)),
            label: nextLabel(name),
            mode: rand() < 0.16 ? 'manual' : slot === 2 || rand() < 0.2 ? 'stopwatch' : 'countdown',
          }));
    let minutes = 0;
    let first = null;
    slots.forEach((slot, index) => {
      const subject = subjects[slot.name];
      const createdAt = `${date}T${SESSION_TIMES[index] ?? '20:00'}:00.000Z`;
      const info = insertSession.run(
        userId,
        date,
        slot.minutes,
        slot.label,
        subject.id,
        subject.name,
        subject.color,
        slot.mode,
        createdAt
      );
      minutes += slot.minutes;
      if (!first) {
        first = { id: Number(info.lastInsertRowid), subject: slot.name, minutes: slot.minutes, mode: slot.mode };
      }
    });
    studyMinutesByDay.push(minutes);
    firstSessionByDay.push(first);
  }

  /* Study reflections on recent sessions */
  const insertReflection = db.prepare(
    `INSERT INTO study_reflections (user_id, session_id, date, subject_name, minutes, mode, focus, productivity,
                                    distractors, helpers, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  REFLECTION_DAYS.forEach((dayIndex, order) => {
    const first = firstSessionByDay[dayIndex];
    if (!first) return;
    const date = dateAt(dayIndex);
    const focus = clamp(3 + (rand() < 0.65 ? 1 : 0) + (rand() < 0.3 ? 1 : 0), 1, 5);
    const productivity = clamp(3 + (rand() < 0.6 ? 1 : 0) + (rand() < 0.35 ? 1 : 0), 1, 5);
    const distractors = rand() < 0.25 ? [] : DISTRACTORS.filter(() => rand() < 0.35).slice(0, 2);
    const helpers = HELPERS.filter(() => rand() < 0.4).slice(0, 2);
    if (helpers.length === 0) helpers.push(HELPERS[order % HELPERS.length]);
    insertReflection.run(
      userId,
      first.id,
      date,
      first.subject,
      studyMinutesByDay[dayIndex],
      'countdown',
      focus,
      productivity,
      JSON.stringify(distractors),
      JSON.stringify(helpers),
      REFLECTION_NOTES[order % REFLECTION_NOTES.length],
      `${date}T21:10:00.000Z`
    );
  });

  /* Weekly workout plan and logged sessions */
  const insertPlan = db.prepare(
    'INSERT INTO workout_plans (user_id, weekday, split_name, exercises, updated_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const entry of PLAN) {
    insertPlan.run(userId, entry.weekday, entry.name, JSON.stringify(entry.exercises), `${firstDate}T06:00:00.000Z`);
  }
  const insertWorkoutSession = db.prepare(
    `INSERT INTO workout_sessions (user_id, date, split_name, exercises, completed, skipped, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const workoutDoneByDay = new Array(HISTORY_DAYS).fill(0);
  const workoutTotalByDay = new Array(HISTORY_DAYS).fill(0);
  for (let i = 0; i < HISTORY_DAYS; i += 1) {
    const date = dateAt(i);
    const entry = PLAN[weekdayFor(date)];
    if (!entry || entry.exercises.length === 0) continue;
    workoutTotalByDay[i] = entry.exercises.length;
    if (restSet.has(i)) continue;
    const week = clamp(Math.floor(i / 7), 0, 7);
    const skipped = skipSet.has(i);
    const exercises = entry.exercises.map((exercise) => sessionExercise(exercise, week, !skipped));
    if (!skipped) workoutDoneByDay[i] = exercises.length;
    insertWorkoutSession.run(
      userId,
      date,
      entry.name,
      JSON.stringify(exercises),
      skipped ? 0 : 1,
      skipped ? 1 : 0,
      `${date}T18:30:00.000Z`
    );
  }

  /* Meals: six entries a day on weekdays, five on the weekend menu */
  const insertFood = db.prepare(
    `INSERT INTO food_entries (user_id, date, name, quantity, calories, protein, carbs, fats, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?)`
  );
  const caloriesByDay = [];
  const proteinByDay = [];
  for (let i = 0; i < HISTORY_DAYS; i += 1) {
    const date = dateAt(i);
    const key = i === lastIndex ? 'A' : MENU_BY_WEEKDAY[weekdayFor(date)];
    let calories = 0;
    let protein = 0;
    for (const [name, quantity, kcal, p, carbs, fats] of MENUS[key]) {
      insertFood.run(userId, date, name, quantity, kcal, p, carbs, fats, `${date}T08:05:00.000Z`, `${date}T08:05:00.000Z`);
      calories += kcal;
      protein += p;
    }
    caloriesByDay.push(Math.round(calories));
    proteinByDay.push(round1(protein));
  }
  const insertSavedMeal = db.prepare(
    'INSERT INTO saved_meals (user_id, name, quantity, calories, protein, carbs, fats, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const [name, quantity, kcal, p, carbs, fats] of SAVED_MEALS) {
    insertSavedMeal.run(userId, name, quantity, kcal, p, carbs, fats, `${firstDate}T12:00:00.000Z`);
  }

  /* Time blocks for last week, this week and next week */
  const insertBlock = db.prepare(
    `INSERT INTO planning_blocks (user_id, date, title, start_time, end_time, category, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const weekStart = addDays(today, -((weekdayFor(today) + 6) % 7));
  const restDates = new Set(Array.from(restSet).map(dateAt));
  for (let offset = -7; offset <= 13; offset += 1) {
    const date = addDays(weekStart, offset);
    for (const [start, end, title, category, notes] of WEEKDAY_BLOCKS[weekdayFor(date)]) {
      // A chosen rest day keeps its easy morning walk, but no gym or run block.
      if (restDates.has(date) && category === 'fitness' && (title.startsWith('Gym:') || title === 'Zone 2 run')) continue;
      insertBlock.run(userId, date, title, start, end, category, notes, `${date}T06:00:00.000Z`, `${date}T06:00:00.000Z`);
    }
  }

  /* Today, tomorrow and upcoming task lists */
  const insertTask = db.prepare(
    'INSERT INTO planning_tasks (user_id, plan_date, title, position, done, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const positions = new Map();
  for (const [offset, title, done] of TASKS) {
    const date = addDays(today, offset);
    const position = positions.get(date) ?? 0;
    positions.set(date, position + 1);
    insertTask.run(userId, date, title, position, done ? 1 : 0, `${date}T07:30:00.000Z`, `${date}T07:30:00.000Z`);
  }

  /* Calendar events and deadlines */
  const insertEvent = db.prepare(
    'INSERT INTO calendar_events (user_id, date, title, kind, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const [offset, title, kind] of EVENTS) {
    const date = addDays(today, offset);
    insertEvent.run(userId, date, title, kind, `${date}T09:00:00.000Z`, `${date}T09:00:00.000Z`);
  }

  /* Scratchpad */
  db.prepare('INSERT INTO planning_notes (user_id, content, updated_at) VALUES (?, ?, ?)').run(
    userId,
    [
      'TERM FOCUS — THIS WEEK',
      '• Thesis: finish section 2 draft by Friday',
      '• Calculus: past papers Q3–Q6 (integration by parts)',
      '• Spanish: 20 words a day + one listening drill',
      '• Gym: five sessions. Add 2.5 kg to bench and squat',
      '• Sleep: lights out by 11, no screens after 10',
      '',
      'Ideas to remember',
      '— Try one 90-minute deep work block before the first coffee',
      '— Sunday review: what worked, what leaked time',
    ].join('\n'),
    now
  );

  /* Weekly wins: three things that would make this week a win */
  const insertWin = db.prepare(
    'INSERT INTO weekly_wins (user_id, week_start, position, title, done, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  DEMO_WEEKLY_WINS.forEach(([title, done], position) => {
    insertWin.run(userId, weekStart, position, title, done ? 1 : 0, now);
  });

  /* Evening check-ins: a mood score and one honest line for each of the last seven days */
  const insertCheckin = db.prepare(
    'INSERT INTO day_checkins (user_id, date, mood, note, updated_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const [offset, mood, note] of DEMO_EVENING_CHECKINS) {
    const date = addDays(today, -offset);
    insertCheckin.run(userId, date, mood, note, `${date}T21:45:00.000Z`);
  }

  /* Companion: reward history, unlocks and what it is wearing now */
  const insertReward = db.prepare(
    'INSERT INTO companion_rewards (user_id, date, xp, coins, awarded_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const index of rewardIndexList) {
    const date = dateAt(index);
    insertReward.run(userId, date, REWARD.xp, REWARD.coins, `${date}T21:50:00.000Z`);
  }
  const UNLOCKS = ['fluffy', 'ramen', 'sushi', 'ponytail', 'sweater'];
  const insertUnlock = db.prepare('INSERT INTO companion_unlocks (user_id, item_id, unlocked_at) VALUES (?, ?, ?)');
  let spent = 0;
  UNLOCKS.forEach((itemId, order) => {
    spent += findItem(itemId)?.cost ?? 0;
    insertUnlock.run(userId, itemId, `${addDays(today, -40 + order * 8)}T12:00:00.000Z`);
  });
  db.prepare(
    'UPDATE companion SET xp = ?, coins = ?, outfit = ?, haircut = ?, last_meal = ?, updated_at = ? WHERE user_id = ?'
  ).run(
    rewardIndexList.length * REWARD.xp,
    rewardIndexList.length * REWARD.coins - spent,
    'sweater',
    'ponytail',
    'ramen',
    now,
    userId
  );

  /* Time capsules and the milestone countdown */
  const snapshotIndex = 10;
  const snapshot = (() => {
    const weekday = weekdayFor(dateAt(snapshotIndex));
    const plan = PLAN[weekday];
    const isRest = restSet.has(snapshotIndex) || plan.exercises.length === 0;
    const total = plan.exercises.length;
    const done = isRest ? 0 : workoutDoneByDay[snapshotIndex];
    const progress = computeProgress({
      habits: habitMatrix[snapshotIndex].map((doneFlag) => ({ done: doneFlag })),
      settings: DEMO_SETTINGS,
      waterMl: waterByDay[snapshotIndex],
      readingPages: readingByDay[snapshotIndex],
      sleepHours: sleepByDay[snapshotIndex],
      screenActualMin: screenByDay[snapshotIndex],
      studyMinutes: studyMinutesByDay[snapshotIndex],
      restDay: isRest,
      workoutPlan: { weekday, name: plan.name, exercises: plan.exercises },
      completedExerciseIds: [],
      nutritionMeals: 3,
      nutritionTotals: { calories: caloriesByDay[snapshotIndex], protein: proteinByDay[snapshotIndex] },
      workoutSession: { total, done, completed: !isRest && total > 0 && done === total, rest: isRest, scheduled: total > 0 },
    });
    const xpAtDate = rewardIndexList.filter((index) => index <= snapshotIndex).length * REWARD.xp;
    return {
      date: dateAt(snapshotIndex),
      progressPercent: progress.percent,
      studyMinutes: studyMinutesByDay[snapshotIndex],
      sleepHours: sleepByDay[snapshotIndex],
      screenMin: screenByDay[snapshotIndex],
      waterMl: waterByDay[snapshotIndex],
      habitsDone: habitsDoneByDay[snapshotIndex],
      habitsTotal: habitIds.length,
      workoutDone: done,
      workoutTotal: total,
      workoutName: plan.name || '',
      calories: caloriesByDay[snapshotIndex],
      protein: proteinByDay[snapshotIndex],
      companionLevel: levelForXp(xpAtDate),
    };
  })();
  const insertCapsule = db.prepare(
    `INSERT INTO time_capsules (user_id, title, body, unlock_date, written_date, snapshot, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insertCapsule.run(
    userId,
    'A note to future me',
    [
      'Hey Maya,',
      '',
      'It is the start of the term and you are trying to do everything at once. Slow down. The 6:30 alarm, the morning walk and two honest hours of deep work will do more for you than any all-nighter.',
      '',
      'Keep showing up. Future you is watching.',
    ].join('\n'),
    addDays(today, -5),
    dateAt(snapshotIndex),
    JSON.stringify(snapshot),
    `${dateAt(snapshotIndex)}T21:00:00.000Z`
  );
  insertCapsule.run(
    userId,
    'One year from today',
    [
      'Read this on the same day next year.',
      '',
      'Where do you hope to be by then? Stronger, calmer, and a lot closer to the work you want to do. Keep the promises you make to yourself.',
    ].join('\n'),
    addDays(today, 365),
    today,
    '{}',
    now
  );
  db.prepare('INSERT INTO milestones (user_id, name, target_date, updated_at) VALUES (?, ?, ?, ?)').run(
    userId,
    'Thesis first draft',
    addDays(today, 45),
    now
  );

  /* Goals & Vision showcase, plus this week's meal plan */
  insertDemoGoals(db, userId);
  insertDemoVisionPins(db, userId);
  insertDemoMealPlan(db, userId, today);

  /* Goals and preferences */
  db.prepare(
    `UPDATE settings
     SET water_unit = 'glasses', water_goal = 8, glass_ml = 250, reading_goal = 20, screen_goal_min = 120,
         study_target_min = 120, nutrition_goal = 3, calorie_goal = 2100, protein_goal = 110, carbs_goal = 240,
         fats_goal = 70, fitness_start_date = ?, companion_type = 'shiba', updated_at = ?
     WHERE user_id = ?`
  ).run(firstDate, now, userId);
}
