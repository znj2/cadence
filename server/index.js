import express from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { db, hashPassword, transaction, verifyPassword } from './db.js';
import { REWARD, findItem } from './catalog.js';
import { getCompanion } from './companion.js';
import {
  addDays,
  buildAnalytics,
  buildDay,
  buildExerciseProgression,
  buildLastExerciseLogs,
  buildStats,
  buildWeeklyWrap,
  computeWorkoutConsistency,
  getCheckin,
  getSettings,
  getWeeklyPlan,
  isDateKey,
  isRestSplitName,
  listLoggedExercises,
  listTasks,
  materializeTaskSeries,
  normalizeExerciseTracking,
  normalizeRepeatDays,
  parseRepeatDays,
  startOfWeek,
  taskFromRow,
  todayKey,
  weekdayForDate,
} from './day.js';
import { aiConfigured, estimateNutrition } from './nutrition.js';
import { buildWeeklyAnalysis } from './coach.js';
import { generateAiQuote, getDailyQuote, nextQuote, saveAiQuote } from './quotes.js';
import {
  TRIAL_ENDED_MESSAGE,
  createCheckoutSession,
  getBillingSnapshot,
  getBillingState,
  getPlan,
  getPublicPricing,
  isFounderEmail,
  normalizeEmail,
  publicUser,
} from './billing.js';
import { WAITLIST_URL, sendWaitlistBlocked, waitlistModeEnabled } from './access.js';
import { isDemoEmail, seedDemoWorkspace } from './demo.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = 'cadence_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PLANNING_CATEGORIES = ['deep', 'study', 'fitness', 'personal', 'break', 'admin'];
const STUDY_COLORS = ['sage', 'sky', 'amber', 'violet', 'slate', 'clay'];
const SESSION_MODES = ['countdown', 'stopwatch', 'manual'];
const CALENDAR_KINDS = ['event', 'deadline'];
const BLOCK_DAY_START = 6 * 60;
const BLOCK_DAY_END = 23 * 60;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
// Vision pins can carry a small uploaded image as a data URL, so this route gets a larger JSON limit.
app.use('/api/vision', express.json({ limit: '1500kb' }));
app.use(express.json({ limit: '120kb' }));

/* ------------------------------------------------------------------ */
/* Auth helpers                                                        */
/* ------------------------------------------------------------------ */

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function sessionCookieFlags(req) {
  // Render terminates HTTPS at its proxy and forwards X-Forwarded-Proto.
  return req.secure ? '; Secure' : '';
}

function setSessionCookie(req, res, token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${sessionCookieFlags(req)}`
  );
}

function clearSessionCookie(req, res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${sessionCookieFlags(req)}`);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function issueSession(req, res, userId) {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, now + SESSION_TTL_MS);
  setSessionCookie(req, res, token);
}

// Sign-up takes an optional name. Without one, the email local part becomes a friendly name.
function displayNameFor(name, email) {
  const clean = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
  if (clean) return clean.slice(0, 50);
  const local = email.split('@')[0] || '';
  const words = local
    .split(/[._\-+]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  return words.join(' ').slice(0, 40).trim() || 'Friend';
}

// usernames stay unique in the database, so two people can share a first name.
function uniqueHandle(displayName) {
  const base = displayName.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Friend';
  const taken = db.prepare('SELECT 1 AS found FROM users WHERE lower(username) = lower(?)');
  if (!taken.get(base)) return base;
  for (let n = 2; n < 200; n += 1) {
    const candidate = `${base} ${n}`;
    if (!taken.get(candidate)) return candidate;
  }
  return `${base} ${randomBytes(3).toString('hex')}`;
}

const ACCOUNT_COLUMNS = `u.id, u.username, u.display_name, u.email, u.account_status, u.trial_start_date,
  u.founding_member, u.plan, u.subscribed_at, u.created_at`;

// Small in-memory limit for the public sign-up and sign-in routes. It slows down
// password guessing and stops each scrypt hash from being called without limit.
const AUTH_RATE_WINDOW_MS = 60 * 1000;
const AUTH_RATE_MAX = 20;
const authAttempts = new Map();

function authRateLimit(req, res, next) {
  const now = Date.now();
  if (authAttempts.size > 5000) {
    for (const [key, value] of authAttempts) {
      if (value.resetAt <= now) authAttempts.delete(key);
    }
  }
  const key = req.ip || 'unknown';
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + AUTH_RATE_WINDOW_MS });
    return next();
  }
  if (entry.count >= AUTH_RATE_MAX) {
    res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
    return res.status(429).json({ error: 'Too many attempts. Wait a minute and try again.' });
  }
  entry.count += 1;
  return next();
}

function requireAuth(req, res, next) {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
  const session = db
    .prepare(
      `SELECT s.token, s.expires_at AS expiresAt, ${ACCOUNT_COLUMNS}
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    clearSessionCookie(req, res);
    return res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
  req.account = session;
  req.user = publicUser(session);
  req.sessionToken = token;
  return next();
}

/* ------------------------------------------------------------------ */
/* Validation helpers                                                  */
/* ------------------------------------------------------------------ */

function requireDate(value, label = 'date') {
  if (!isDateKey(value)) throw new HttpError(400, `A valid ${label} is required.`);
  return value;
}

function requireString(value, label, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') throw new HttpError(400, `${label} is required.`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw new HttpError(400, `${label} is required.`);
  if (trimmed.length > max) throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  return trimmed;
}

function nullableGoal(value, label, min, max, { integer = true } = {}) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new HttpError(400, `${label} must be between ${min} and ${max}.`);
  }
  if (integer && !Number.isInteger(number)) throw new HttpError(400, `${label} must be a whole number.`);
  return number;
}

function requireNumber(value, label, { min = -Infinity, max = Infinity, integer = false } = {}) {
  const number = typeof value === 'number' ? value : Number(value);
  if (value === null || value === '' || !Number.isFinite(number)) {
    throw new HttpError(400, `${label} must be a number.`);
  }
  if (number < min || number > max) throw new HttpError(400, `${label} must be between ${min} and ${max}.`);
  if (integer && !Number.isInteger(number)) throw new HttpError(400, `${label} must be a whole number.`);
  return number;
}

function parseId(value, label = 'ID') {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, `Invalid ${label}.`);
  return id;
}

function timeToMinutes(value, label) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new HttpError(400, `${label} must use HH:MM (24-hour) time.`);
  }
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function nowIso() {
  return new Date().toISOString();
}

function dateSpanDays(start, end) {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  return Math.round((endMs - startMs) / 86400000) + 1;
}

function requireRange(startValue, endValue, { label = 'date range', maxDays = 62 } = {}) {
  const start = requireDate(startValue, 'start date');
  const end = requireDate(endValue, 'end date');
  if (end < start) throw new HttpError(400, 'The end date must not be before the start date.');
  if (dateSpanDays(start, end) > maxDays) throw new HttpError(400, `Keep the ${label} to ${maxDays} days or fewer.`);
  return { start, end };
}

/* ------------------------------------------------------------------ */
/* Public routes                                                       */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Landing page data: waitlist mode, prices and founding spots. Always read fresh so a
// restart with WAITLIST_MODE=false switches the homepage straight to live sign-up.
app.get('/api/public/config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    config: {
      waitlistMode: waitlistModeEnabled(),
      waitlistUrl: WAITLIST_URL,
      pricing: getPublicPricing(),
    },
  });
});

app.post('/api/auth/signup', authRateLimit, (req, res) => {
  // Pre-launch gate. While Waitlist Mode is ON, nobody can create an account here.
  if (waitlistModeEnabled()) return sendWaitlistBlocked(res);
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new HttpError(400, 'Enter a valid email address.');
  }
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length > 200) throw new HttpError(400, 'Password must be 200 characters or fewer.');
  if (password.trim().length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');
  if (password.trim().toLowerCase() === email) {
    throw new HttpError(400, 'Choose a password that is not your email address.');
  }
  if (body.name !== undefined && body.name !== null && typeof body.name !== 'string') {
    throw new HttpError(400, 'Name must be text.');
  }
  const displayName = displayNameFor(body.name, email);
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) throw new HttpError(409, 'An account with this email already exists. Sign in instead.');

  const now = new Date().toISOString();
  const status = isFounderEmail(email) ? 'founder_lifetime' : 'trial';
  let userId = 0;
  transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO users (username, password_hash, created_at, email, display_name, trial_start_date, account_status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(uniqueHandle(displayName), hashPassword(password), now, email, displayName, todayKey(), status);
    userId = Number(info.lastInsertRowid);
    db.prepare('INSERT OR IGNORE INTO settings (user_id, updated_at) VALUES (?, ?)').run(userId, now);
    db.prepare('INSERT OR IGNORE INTO companion (user_id, updated_at) VALUES (?, ?)').run(userId, now);
  });
  issueSession(req, res, userId);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return res.status(201).json({ user: publicUser(row) });
});

app.post('/api/auth/login', authRateLimit, (req, res) => {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) throw new HttpError(400, 'Enter your email and password.');
  let user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, 'Incorrect email or password.');
  }
  // While Waitlist Mode is ON only founder accounts can sign in. Everyone else waits for launch.
  if (!isFounderEmail(email) && waitlistModeEnabled()) return sendWaitlistBlocked(res);
  // Founder emails always keep Founder Lifetime Free access.
  if (isFounderEmail(email) && (user.account_status !== 'founder_lifetime' || Number(user.founding_member) === 1)) {
    db.prepare("UPDATE users SET account_status = 'founder_lifetime', founding_member = 0 WHERE id = ?").run(user.id);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  }
  issueSession(req, res, user.id);
  return res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

/* ------------------------------------------------------------------ */
/* Everything below needs a valid session and scopes data to req.user  */
/* ------------------------------------------------------------------ */

app.use('/api', requireAuth);

// Day-8 soft lock. A locked account can still read its billing state, refresh its
// profile, change its password, start checkout and sign out. All other data stays
// in the database and returns as soon as the account is an active subscriber.
const UNLOCKED_ACCOUNT_PATHS = new Set([
  '/api/auth/password',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/billing',
  '/api/billing/checkout',
]);
app.use('/api', (req, res, next) => {
  const path = req.originalUrl.split('?')[0];
  if (req.user.hasFullAccess || UNLOCKED_ACCOUNT_PATHS.has(path)) return next();
  return res.status(402).json({ error: TRIAL_ENDED_MESSAGE, paywall: true });
});

app.put('/api/auth/password', (req, res) => {
  const userId = req.user.id;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!currentPassword || !newPassword) {
    throw new HttpError(400, 'Enter your current password and a new password.');
  }
  if (newPassword.length > 200) throw new HttpError(400, 'New password must be 200 characters or fewer.');
  if (newPassword.trim().length < 8) throw new HttpError(400, 'New password must be at least 8 characters.');

  const user = db
    .prepare('SELECT id, username, display_name, email, password_hash FROM users WHERE id = ?')
    .get(userId);
  if (!user) throw new HttpError(404, 'User not found.');
  if (!verifyPassword(currentPassword, user.password_hash)) {
    throw new HttpError(400, 'Your current password is not correct.');
  }
  if (newPassword === currentPassword) {
    throw new HttpError(400, 'New password must be different from your current password.');
  }
  const reserved = [user.email, user.username, user.display_name]
    .filter((value) => typeof value === 'string' && value.trim())
    .map((value) => value.trim().toLowerCase());
  if (reserved.includes(newPassword.toLowerCase())) {
    throw new HttpError(400, 'Choose a password that is not your email or name.');
  }

  transaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), userId);
    // Keep this session active and sign out every other session for this profile.
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(userId, req.sessionToken);
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  });
  res.json({ ok: true });
});

/* ------------------------------ Billing ------------------------------ */

app.get('/api/billing', (req, res) => {
  res.json({ billing: getBillingState(req.account) });
});

// Stripe hook. Without STRIPE_SECRET_KEY this returns a clear "coming soon" notice
// and no payment is taken. With the key set, it returns a live Checkout URL.
app.post('/api/billing/checkout', async (req, res, next) => {
  try {
    const plan = getPlan(req.body?.plan);
    if (!plan) throw new HttpError(400, 'Choose a valid plan.');
    const snapshot = getBillingSnapshot(req.account);
    if (snapshot.accountStatus === 'founder_lifetime') {
      throw new HttpError(409, 'Your Founder Lifetime Free account already has full access.');
    }
    if (snapshot.accountStatus === 'active_subscriber') {
      throw new HttpError(409, 'Your subscription is already active.');
    }
    if (plan.group === 'founding' && !snapshot.foundingOpen) {
      throw new HttpError(409, 'All 20 Founding spots are filled. Choose a standard plan instead.');
    }
    if (!snapshot.stripeConfigured) {
      return res.status(503).json({
        error: 'Stripe Checkout is coming soon. No payment was taken.',
        code: 'STRIPE_NOT_CONFIGURED',
      });
    }
    let session;
    try {
      session = await createCheckoutSession(req.account, plan, `${req.protocol}://${req.get('host')}`);
    } catch {
      throw new HttpError(502, 'Stripe Checkout could not start. Please try again in a moment.');
    }
    return res.json({ url: session.url, id: session.id });
  } catch (error) {
    return next(error);
  }
});

// Rebuild the internal demo showcase with fresh sample data around today's date.
// Only the demo account can call this.
app.post('/api/demo/reset', (req, res) => {
  if (!isDemoEmail(req.account.email)) {
    throw new HttpError(403, 'Only the Cindell demo account can refresh the demo data.');
  }
  const today = todayKey();
  transaction(() => seedDemoWorkspace(db, req.user.id, today));
  res.json({ ok: true, day: buildDay(req.user.id, today) });
});

app.get('/api/day/:date', (req, res) => {
  const date = requireDate(req.params.date);
  res.json({ day: buildDay(req.user.id, date) });
});

/* ---------------------------- Habits ------------------------------- */

app.post('/api/habits', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.body?.date);
  const createdDate = req.body?.createdDate ? requireDate(req.body.createdDate, 'created date') : date;
  const name = requireString(req.body?.name, 'Habit name', { max: 60 });

  const count = db.prepare('SELECT COUNT(*) AS count FROM habits WHERE user_id = ?').get(userId).count;
  if (count >= 40) throw new HttpError(400, 'You can keep up to 40 habits.');
  const duplicate = db
    .prepare('SELECT id FROM habits WHERE user_id = ? AND lower(name) = lower(?)')
    .get(userId, name);
  if (duplicate) throw new HttpError(409, 'That habit already exists.');

  db.prepare('INSERT INTO habits (user_id, name, created_date, created_at) VALUES (?, ?, ?, ?)').run(
    userId,
    name,
    createdDate,
    nowIso()
  );
  res.status(201).json({ day: buildDay(userId, date) });
});

app.put('/api/habits/:id/log', (req, res) => {
  const userId = req.user.id;
  const habitId = parseId(req.params.id, 'habit');
  const date = requireDate(req.body?.date);
  const done = req.body?.done === true;
  const habit = db.prepare('SELECT id, created_date FROM habits WHERE id = ? AND user_id = ?').get(habitId, userId);
  if (!habit) throw new HttpError(404, 'Habit not found.');
  if (habit.created_date > date) throw new HttpError(400, 'This habit did not exist on that date.');

  db.prepare(
    `INSERT INTO habit_logs (habit_id, date, done) VALUES (?, ?, ?)
     ON CONFLICT(habit_id, date) DO UPDATE SET done = excluded.done`
  ).run(habitId, date, done ? 1 : 0);
  res.json({ day: buildDay(userId, date) });
});

app.delete('/api/habits/:id', (req, res) => {
  const userId = req.user.id;
  const habitId = parseId(req.params.id, 'habit');
  const date = requireDate(req.query.date);
  const result = db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(habitId, userId);
  if (result.changes === 0) throw new HttpError(404, 'Habit not found.');
  res.json({ day: buildDay(userId, date) });
});

/* ------------------------- Daily body logs ------------------------- */

const DAY_UPDATERS = {
  water: {
    column: 'water_ml',
    validate: (value) => Math.round(requireNumber(value, 'Water', { min: 0, max: 20000 })),
  },
  reading: {
    column: 'reading_pages',
    validate: (value) => Math.round(requireNumber(value, 'Pages', { min: 0, max: 5000 })),
  },
  sleep: {
    column: 'sleep_hours',
    validate: (value) =>
      value === null
        ? null
        : Math.round(requireNumber(value, 'Sleep hours', { min: 0, max: 24 }) * 100) / 100,
  },
  screen: {
    column: 'screen_actual_min',
    validate: (value) =>
      value === null ? null : Math.round(requireNumber(value, 'Screen time', { min: 0, max: 1440 })),
  },
  nutrition: {
    column: 'nutrition_meals',
    validate: (value) => Math.round(requireNumber(value, 'Meals', { min: 0, max: 30 })),
  },
};

function updateDayField(req, res, config, bodyKey) {
  const userId = req.user.id;
  const date = requireDate(req.params.date);
  const value = config.validate(req.body?.[bodyKey]);
  const now = nowIso();
  db.prepare(
    `INSERT INTO day_logs (user_id, date, ${config.column}, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET ${config.column} = excluded.${config.column}, updated_at = excluded.updated_at`
  ).run(userId, date, value, now);
  res.json({ day: buildDay(userId, date) });
}

app.put('/api/day/:date/water', (req, res) => updateDayField(req, res, DAY_UPDATERS.water, 'actualMl'));
app.put('/api/day/:date/reading', (req, res) => updateDayField(req, res, DAY_UPDATERS.reading, 'pages'));
app.put('/api/day/:date/sleep', (req, res) => updateDayField(req, res, DAY_UPDATERS.sleep, 'hours'));
app.put('/api/day/:date/screen', (req, res) => updateDayField(req, res, DAY_UPDATERS.screen, 'actualMin'));
app.put('/api/day/:date/nutrition', (req, res) => updateDayField(req, res, DAY_UPDATERS.nutrition, 'meals'));

app.put('/api/day/:date/rest', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.params.date);
  if (typeof req.body?.restDay !== 'boolean') throw new HttpError(400, 'Rest day must be true or false.');
  const restValue = req.body.restDay ? 1 : 0;
  db.prepare(
    `INSERT INTO day_logs (user_id, date, rest_day, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET rest_day = excluded.rest_day, updated_at = excluded.updated_at`
  ).run(userId, date, restValue, nowIso());
  res.json({ day: buildDay(userId, date), consistency: computeWorkoutConsistency(userId, date) });
});

app.put('/api/day/:date/workout', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.params.date);
  if (!Array.isArray(req.body?.completedExerciseIds)) {
    throw new HttpError(400, 'completedExerciseIds must be a list.');
  }
  const weekday = weekdayForDate(date);
  const planRow = db
    .prepare('SELECT exercises FROM workout_plans WHERE user_id = ? AND weekday = ?')
    .get(userId, weekday);
  let validIds = [];
  try {
    validIds = JSON.parse(planRow?.exercises || '[]').map((exercise) => exercise.id);
  } catch {
    validIds = [];
  }
  const allowed = new Set(validIds);
  const requested = new Set(req.body.completedExerciseIds.filter((id) => typeof id === 'string'));
  const cleanIds = validIds.filter((id) => requested.has(id));

  db.prepare(
    `INSERT INTO day_logs (user_id, date, completed_exercise_ids, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET completed_exercise_ids = excluded.completed_exercise_ids, updated_at = excluded.updated_at`
  ).run(userId, date, JSON.stringify(cleanIds), nowIso());
  res.json({ day: buildDay(userId, date) });
});

/* ---------------------------- Settings ----------------------------- */

app.get('/api/settings', (req, res) => {
  res.json({ settings: getSettings(req.user.id) });
});

app.put('/api/settings', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const date = requireDate(body.date);
  const current = getSettings(userId);

  let waterUnit = current.waterUnit;
  let waterGoal = current.waterGoal;
  let glassMl = current.glassMl;
  let readingGoal = current.readingGoal;
  let screenGoalMin = current.screenGoalMin;
  let studyTargetMin = current.studyTargetMin;
  let nutritionGoal = current.nutritionGoal;
  let calorieGoal = current.calorieGoal;
  let proteinGoal = current.proteinGoal;
  let carbsGoal = current.carbsGoal;
  let fatsGoal = current.fatsGoal;

  if ('waterUnit' in body) {
    if (body.waterUnit !== null && body.waterUnit !== 'glasses' && body.waterUnit !== 'ml') {
      throw new HttpError(400, 'Water unit must be glasses or ml.');
    }
    waterUnit = body.waterUnit;
  }
  if ('waterGoal' in body) {
    waterGoal = body.waterGoal === null ? null : requireNumber(body.waterGoal, 'Water goal', { min: 0, max: 20000 });
  }
  if ('glassMl' in body) {
    glassMl = Math.round(requireNumber(body.glassMl, 'Glass size', { min: 50, max: 2000 }));
  }
  if ((waterUnit === null) !== (waterGoal === null)) {
    throw new HttpError(400, 'Water goal and unit must be set together.');
  }
  if (waterUnit === 'glasses' && waterGoal !== null && (!Number.isInteger(waterGoal) || waterGoal < 1 || waterGoal > 40)) {
    throw new HttpError(400, 'Glasses goal must be a whole number between 1 and 40.');
  }
  if (waterUnit === 'ml' && waterGoal !== null && (!Number.isInteger(waterGoal) || waterGoal < 50 || waterGoal > 20000)) {
    throw new HttpError(400, 'Water goal must be a whole number between 50 and 20000 ml.');
  }
  if ('readingGoal' in body) readingGoal = nullableGoal(body.readingGoal, 'Reading goal', 1, 2000, { integer: true });
  if ('screenGoalMin' in body) screenGoalMin = nullableGoal(body.screenGoalMin, 'Screen time goal', 15, 1440, { integer: true });
  if ('studyTargetMin' in body) studyTargetMin = nullableGoal(body.studyTargetMin, 'Study target', 5, 1440, { integer: true });
  if ('nutritionGoal' in body) nutritionGoal = nullableGoal(body.nutritionGoal, 'Nutrition goal', 1, 20, { integer: true });
  if ('calorieGoal' in body) calorieGoal = nullableGoal(body.calorieGoal, 'Calorie goal', 500, 15000, { integer: true });
  if ('proteinGoal' in body) proteinGoal = nullableGoal(body.proteinGoal, 'Protein goal', 10, 500, { integer: true });
  if ('carbsGoal' in body) carbsGoal = nullableGoal(body.carbsGoal, 'Carbs goal', 0, 1000, { integer: true });
  if ('fatsGoal' in body) fatsGoal = nullableGoal(body.fatsGoal, 'Fats goal', 0, 500, { integer: true });

  db.prepare(
    `UPDATE settings SET water_unit = ?, water_goal = ?, glass_ml = ?, reading_goal = ?,
       screen_goal_min = ?, study_target_min = ?, nutrition_goal = ?, calorie_goal = ?,
       protein_goal = ?, carbs_goal = ?, fats_goal = ?, updated_at = ?
     WHERE user_id = ?`
  ).run(
    waterUnit, waterGoal, glassMl, readingGoal, screenGoalMin, studyTargetMin, nutritionGoal,
    calorieGoal, proteinGoal, carbsGoal, fatsGoal, nowIso(), userId
  );

  res.json({ day: buildDay(userId, date) });
});

/* ------------------------------ Study ------------------------------ */

function subjectFromRow(row) {
  return { id: row.id, name: row.name, color: row.color, createdAt: row.created_at };
}

function requireSubjectColor(value) {
  if (typeof value !== 'string' || !STUDY_COLORS.includes(value)) {
    throw new HttpError(400, 'Choose a valid subject color.');
  }
  return value;
}

app.get('/api/subjects', (req, res) => {
  const rows = db
    .prepare('SELECT id, name, color, created_at FROM study_subjects WHERE user_id = ? ORDER BY id ASC')
    .all(req.user.id);
  res.json({ subjects: rows.map(subjectFromRow) });
});

app.post('/api/subjects', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const name = requireString(body.name, 'Subject name', { max: 40 });
  const color = body.color === undefined ? 'sage' : requireSubjectColor(body.color);
  const count = db.prepare('SELECT COUNT(*) AS count FROM study_subjects WHERE user_id = ?').get(userId).count;
  if (count >= 30) throw new HttpError(400, 'You can keep up to 30 subjects.');
  const duplicate = db
    .prepare('SELECT id FROM study_subjects WHERE user_id = ? AND lower(name) = lower(?)')
    .get(userId, name);
  if (duplicate) throw new HttpError(409, 'You already have a subject with that name.');
  const now = nowIso();
  const result = db
    .prepare('INSERT INTO study_subjects (user_id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(userId, name, color, now, now);
  const row = db
    .prepare('SELECT id, name, color, created_at FROM study_subjects WHERE id = ? AND user_id = ?')
    .get(Number(result.lastInsertRowid), userId);
  res.status(201).json({ subject: subjectFromRow(row) });
});

app.put('/api/subjects/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'subject');
  const existing = db
    .prepare('SELECT id, name, color, created_at FROM study_subjects WHERE id = ? AND user_id = ?')
    .get(id, userId);
  if (!existing) throw new HttpError(404, 'Subject not found.');
  const body = req.body || {};
  const name = body.name === undefined ? existing.name : requireString(body.name, 'Subject name', { max: 40 });
  const color = body.color === undefined ? existing.color : requireSubjectColor(body.color);
  const duplicate = db
    .prepare('SELECT id FROM study_subjects WHERE user_id = ? AND lower(name) = lower(?) AND id != ?')
    .get(userId, name, id);
  if (duplicate) throw new HttpError(409, 'You already have a subject with that name.');
  db.prepare('UPDATE study_subjects SET name = ?, color = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    name,
    color,
    nowIso(),
    id,
    userId
  );
  const row = db
    .prepare('SELECT id, name, color, created_at FROM study_subjects WHERE id = ? AND user_id = ?')
    .get(id, userId);
  res.json({ subject: subjectFromRow(row) });
});

app.delete('/api/subjects/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'subject');
  const existing = db.prepare('SELECT id FROM study_subjects WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Subject not found.');
  transaction(() => {
    // Keep completed sessions; they hold a copy of the subject name and color.
    db.prepare('UPDATE study_sessions SET subject_id = NULL WHERE user_id = ? AND subject_id = ?').run(userId, id);
    db.prepare('DELETE FROM study_subjects WHERE id = ? AND user_id = ?').run(id, userId);
  });
  res.json({ ok: true, id });
});

app.post('/api/study/sessions', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const date = requireDate(body.date);
  const minutes = requireNumber(body.minutes, 'Minutes', { min: 1, max: 1440, integer: true });
  const mode = body.mode === undefined || body.mode === null ? 'manual' : body.mode;
  if (!SESSION_MODES.includes(mode)) throw new HttpError(400, 'Choose a valid session mode.');

  let labelInput = '';
  if (body.label !== undefined && body.label !== null) {
    if (typeof body.label !== 'string') throw new HttpError(400, 'Session note must be text.');
    labelInput = body.label.trim().slice(0, 80);
  }

  let subject = null;
  if (body.subjectId !== undefined && body.subjectId !== null && body.subjectId !== '') {
    const subjectId = parseId(body.subjectId, 'subject');
    subject = db
      .prepare('SELECT id, name, color FROM study_subjects WHERE id = ? AND user_id = ?')
      .get(subjectId, userId);
    if (!subject) throw new HttpError(404, 'Subject not found.');
  }

  const label = labelInput || subject?.name || 'Focus session';
  const info = db
    .prepare(
      `INSERT INTO study_sessions (user_id, date, minutes, label, subject_id, subject_name, subject_color, mode, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      date,
      minutes,
      label,
      subject?.id ?? null,
      subject?.name ?? '',
      subject?.color ?? '',
      mode,
      nowIso()
    );
  res.status(201).json({ day: buildDay(userId, date), sessionId: Number(info.lastInsertRowid) });
});

app.delete('/api/study/sessions/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'session');
  const row = db.prepare('SELECT id, date FROM study_sessions WHERE id = ? AND user_id = ?').get(id, userId);
  if (!row) throw new HttpError(404, 'Study session not found.');
  const date = req.query.date ? requireDate(req.query.date) : row.date;
  db.prepare('DELETE FROM study_sessions WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ day: buildDay(userId, date) });
});

/* ---------------------------- Study reflections --------------------------- */

const REFLECTION_TAGS_LIMIT = 12;

function normalizeTagList(value, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HttpError(400, `${label} must be a list.`);
  if (value.length > REFLECTION_TAGS_LIMIT) {
    throw new HttpError(400, `Use up to ${REFLECTION_TAGS_LIMIT} ${label.toLowerCase()}.`);
  }
  const tags = [];
  for (const item of value) {
    if (typeof item !== 'string') throw new HttpError(400, `${label} must be text.`);
    const tag = item.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return tags;
}

function reflectionFromRow(row) {
  const safeList = (raw) => {
    try {
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
    } catch {
      return [];
    }
  };
  return {
    id: row.id,
    sessionId: row.session_id ?? null,
    date: row.date,
    subjectName: row.subject_name || '',
    minutes: Number(row.minutes) || 0,
    mode: row.mode || 'countdown',
    focus: Number(row.focus),
    productivity: Number(row.productivity),
    distractors: safeList(row.distractors),
    helpers: safeList(row.helpers),
    note: row.note || '',
    createdAt: row.created_at,
  };
}

app.post('/api/study/reflections', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const date = requireDate(body.date);
  const focus = requireNumber(body.focus, 'Focus rating', { min: 1, max: 5, integer: true });
  const productivity = requireNumber(body.productivity, 'Productivity rating', { min: 1, max: 5, integer: true });
  let sessionId = null;
  if (body.sessionId !== undefined && body.sessionId !== null && body.sessionId !== '') {
    const id = parseId(body.sessionId, 'session');
    const row = db.prepare('SELECT id FROM study_sessions WHERE id = ? AND user_id = ?').get(id, userId);
    if (!row) throw new HttpError(404, 'Study session not found.');
    sessionId = id;
  }
  const subjectName =
    typeof body.subjectName === 'string' ? body.subjectName.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  const mode = body.mode === undefined ? 'countdown' : body.mode;
  if (!SESSION_MODES.includes(mode)) throw new HttpError(400, 'Choose a valid session mode.');
  const minutes =
    body.minutes === undefined || body.minutes === null
      ? 0
      : requireNumber(body.minutes, 'Minutes', { min: 0, max: 1440, integer: true });
  const distractors = normalizeTagList(body.distractors, 'Distractions');
  const helpers = normalizeTagList(body.helpers, 'Focus helpers');
  if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') {
    throw new HttpError(400, 'Reflection note must be text.');
  }
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';
  const info = db
    .prepare(
      `INSERT INTO study_reflections (user_id, session_id, date, subject_name, minutes, mode, focus, productivity, distractors, helpers, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      sessionId,
      date,
      subjectName,
      minutes,
      mode,
      focus,
      productivity,
      JSON.stringify(distractors),
      JSON.stringify(helpers),
      note,
      nowIso()
    );
  const row = db
    .prepare('SELECT * FROM study_reflections WHERE id = ? AND user_id = ?')
    .get(Number(info.lastInsertRowid), userId);
  res.status(201).json({ reflection: reflectionFromRow(row) });
});

/* ----------------------------- Planning ---------------------------- */

function validateBlockBody(body) {
  const title = requireString(body.title, 'Block title', { max: 80 });
  const startTime = body.startTime;
  const endTime = body.endTime;
  const startMinutes = timeToMinutes(startTime, 'Start time');
  const endMinutes = timeToMinutes(endTime, 'End time');
  if (endMinutes <= startMinutes) throw new HttpError(400, 'End time must be after start time.');
  if (startMinutes < BLOCK_DAY_START || endMinutes > BLOCK_DAY_END) {
    throw new HttpError(400, 'Blocks must fit between 06:00 and 23:00.');
  }
  const category = typeof body.category === 'string' ? body.category : '';
  if (!PLANNING_CATEGORIES.includes(category)) throw new HttpError(400, 'Choose a valid block category.');
  let notes = '';
  if (body.notes !== undefined && body.notes !== null) {
    if (typeof body.notes !== 'string') throw new HttpError(400, 'Notes must be text.');
    notes = body.notes.trim();
    if (notes.length > 300) throw new HttpError(400, 'Notes must be 300 characters or fewer.');
  }
  return { title, startTime, endTime, startMinutes, endMinutes, category, notes };
}

app.get('/api/planning/week', (req, res) => {
  const userId = req.user.id;
  const start = requireDate(req.query.start, 'week start');
  const end = addDays(start, 6);
  const blocks = db
    .prepare(
      `SELECT id, date, title, start_time AS startTime, end_time AS endTime, category, notes
       FROM planning_blocks WHERE user_id = ? AND date BETWEEN ? AND ?
       ORDER BY date ASC, start_time ASC, id ASC`
    )
    .all(userId, start, end)
    .map((row) => ({ ...row }));
  res.json({ start, end, blocks });
});

const MAX_SCRATCHPAD_CHARS = 20000;

app.get('/api/planning/notes', (req, res) => {
  const row = db
    .prepare('SELECT content, updated_at FROM planning_notes WHERE user_id = ?')
    .get(req.user.id);
  res.json({ content: row?.content ?? '', updatedAt: row?.updated_at ?? null });
});

app.put('/api/planning/notes', (req, res) => {
  const userId = req.user.id;
  const content = req.body?.content;
  if (typeof content !== 'string') throw new HttpError(400, 'Notes must be text.');
  if (content.length > MAX_SCRATCHPAD_CHARS) {
    throw new HttpError(400, `Notes must be ${MAX_SCRATCHPAD_CHARS} characters or fewer.`);
  }
  const now = nowIso();
  db.prepare(
    `INSERT INTO planning_notes (user_id, content, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`
  ).run(userId, content, now);
  res.json({ content, updatedAt: now });
});

app.post('/api/planning', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.body?.date);
  const block = validateBlockBody(req.body || {});
  const overlap = db
    .prepare('SELECT id FROM planning_blocks WHERE user_id = ? AND date = ? AND start_time < ? AND end_time > ?')
    .get(userId, date, block.endTime, block.startTime);
  if (overlap) throw new HttpError(409, 'That time overlaps with another block.');
  const now = nowIso();
  const result = db
    .prepare(
      `INSERT INTO planning_blocks (user_id, date, title, start_time, end_time, category, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(userId, date, block.title, block.startTime, block.endTime, block.category, block.notes, now, now);
  res.status(201).json({ blockId: Number(result.lastInsertRowid), day: buildDay(userId, date) });
});

app.put('/api/planning/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'block');
  const existing = db.prepare('SELECT id, date FROM planning_blocks WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Time block not found.');
  const block = validateBlockBody(req.body || {});
  const dayDate = isDateKey(req.body?.date) ? req.body.date : existing.date;
  const overlap = db
    .prepare(
      'SELECT id FROM planning_blocks WHERE user_id = ? AND date = ? AND id != ? AND start_time < ? AND end_time > ?'
    )
    .get(userId, dayDate, id, block.endTime, block.startTime);
  if (overlap) throw new HttpError(409, 'That time overlaps with another block.');
  db.prepare(
    `UPDATE planning_blocks SET date = ?, title = ?, start_time = ?, end_time = ?, category = ?, notes = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(dayDate, block.title, block.startTime, block.endTime, block.category, block.notes, nowIso(), id, userId);
  res.json({ day: buildDay(userId, dayDate) });
});

app.delete('/api/planning/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'block');
  const existing = db.prepare('SELECT id, date FROM planning_blocks WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Time block not found.');
  db.prepare('DELETE FROM planning_blocks WHERE id = ? AND user_id = ?').run(id, userId);
  const date = req.query.date && isDateKey(req.query.date) ? req.query.date : existing.date;
  res.json({ day: buildDay(userId, date) });
});

/* --------------------------- Calendar events ----------------------- */

function eventFromRow(row) {
  return { id: row.id, date: row.date, title: row.title, kind: row.kind, createdAt: row.created_at };
}

function validateEventBody(body) {
  const date = requireDate(body.date);
  const title = requireString(body.title, 'Event title', { max: 100 });
  const kind = body.kind === undefined ? 'event' : body.kind;
  if (!CALENDAR_KINDS.includes(kind)) throw new HttpError(400, 'Choose event or deadline.');
  return { date, title, kind };
}

app.get('/api/calendar', (req, res) => {
  const userId = req.user.id;
  const { start, end } = requireRange(req.query.start, req.query.end, {
    label: 'calendar range',
    maxDays: 62,
  });
  const rows = db
    .prepare(
      `SELECT id, date, title, kind, created_at FROM calendar_events
       WHERE user_id = ? AND date BETWEEN ? AND ?
       ORDER BY date ASC, CASE kind WHEN 'deadline' THEN 0 ELSE 1 END, id ASC`
    )
    .all(userId, start, end);
  res.json({ events: rows.map(eventFromRow) });
});

app.post('/api/calendar', (req, res) => {
  const userId = req.user.id;
  const event = validateEventBody(req.body || {});
  const now = nowIso();
  const result = db
    .prepare('INSERT INTO calendar_events (user_id, date, title, kind, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(userId, event.date, event.title, event.kind, now, now);
  const row = db
    .prepare('SELECT id, date, title, kind, created_at FROM calendar_events WHERE id = ? AND user_id = ?')
    .get(Number(result.lastInsertRowid), userId);
  res.status(201).json({ event: eventFromRow(row) });
});

app.put('/api/calendar/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'event');
  const existing = db.prepare('SELECT id FROM calendar_events WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Event not found.');
  const event = validateEventBody(req.body || {});
  db.prepare(
    'UPDATE calendar_events SET date = ?, title = ?, kind = ?, updated_at = ? WHERE id = ? AND user_id = ?'
  ).run(event.date, event.title, event.kind, nowIso(), id, userId);
  const row = db
    .prepare('SELECT id, date, title, kind, created_at FROM calendar_events WHERE id = ? AND user_id = ?')
    .get(id, userId);
  res.json({ event: eventFromRow(row) });
});

app.delete('/api/calendar/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'event');
  const existing = db.prepare('SELECT id FROM calendar_events WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Event not found.');
  db.prepare('DELETE FROM calendar_events WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ ok: true, id });
});

/* ---------------------- Tasks: daily, weekly and repeating ---------- */

// How far ahead a new or edited repeating task is written as individual day rows.
// Later weeks fill in on demand when a week or day is opened.
const TASK_SERIES_HORIZON_DAYS = 62;

function requireRepeatDays(value) {
  if (value === undefined || value === null) return [];
  const days = normalizeRepeatDays(value);
  if (!days) throw new HttpError(400, 'Repeat days must be a list of weekdays.');
  return days;
}

// Visible tasks for a range, including any repeating tasks due in that range.
function tasksInRange(userId, from, to) {
  return listTasks(userId, from, to);
}

// First date on or after `date` that matches one of the repeat weekdays (0 = Sunday).
function firstRepeatDay(date, days) {
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDays(date, offset);
    const [year, month, day] = candidate.split('-').map(Number);
    if (days.includes(new Date(Date.UTC(year, month - 1, day)).getUTCDay())) return candidate;
  }
  return date;
}

function taskById(userId, id) {
  const row = db
    .prepare(
      `SELECT t.id, t.plan_date, t.title, t.position, t.done, t.series_id, s.days AS repeat_days
       FROM planning_tasks t
       LEFT JOIN task_series s ON s.id = t.series_id
       WHERE t.id = ? AND t.user_id = ?`
    )
    .get(id, userId);
  return row ? taskFromRow(row) : null;
}

app.get('/api/tasks', (req, res) => {
  const { start, end } = requireRange(req.query.from, req.query.to, {
    label: 'task range',
    maxDays: 31,
  });
  res.json({ tasks: tasksInRange(req.user.id, start, end) });
});

app.post('/api/tasks', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const date = requireDate(body.date);
  const title = requireString(body.title, 'Task title', { max: 100 });
  const repeatDays = requireRepeatDays(body.repeatDays);
  const now = nowIso();
  let taskId = null;
  transaction(() => {
    if (repeatDays.length > 0) {
      // Repeating task: one series row, then its day rows from the chosen date onward.
      const startDay = firstRepeatDay(date, repeatDays);
      const count = db
        .prepare('SELECT COUNT(*) AS count FROM planning_tasks WHERE user_id = ? AND plan_date = ? AND hidden = 0')
        .get(userId, startDay).count;
      if (count >= 30) throw new HttpError(400, 'Keep each day to 30 tasks or fewer.');
      const series = db
        .prepare(
          `INSERT INTO task_series (user_id, title, days, start_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(userId, title, JSON.stringify(repeatDays), date, now, now);
      materializeTaskSeries(userId, date, addDays(date, TASK_SERIES_HORIZON_DAYS));
      const row = db
        .prepare(
          'SELECT id FROM planning_tasks WHERE user_id = ? AND series_id = ? AND plan_date = ?'
        )
        .get(userId, Number(series.lastInsertRowid), date);
      taskId = row ? row.id : null;
    } else {
      const count = db
        .prepare('SELECT COUNT(*) AS count FROM planning_tasks WHERE user_id = ? AND plan_date = ? AND hidden = 0')
        .get(userId, date).count;
      if (count >= 30) throw new HttpError(400, 'Keep each day to 30 tasks or fewer.');
      const maxPosition = db
        .prepare('SELECT COALESCE(MAX(position), -1) AS max FROM planning_tasks WHERE user_id = ? AND plan_date = ?')
        .get(userId, date).max;
      const result = db
        .prepare(
          `INSERT INTO planning_tasks (user_id, plan_date, title, position, done, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?)`
        )
        .run(userId, date, title, maxPosition + 1, now, now);
      taskId = Number(result.lastInsertRowid);
    }
  });
  res.status(201).json({ task: taskId === null ? null : taskById(userId, taskId), day: buildDay(userId, date) });
});

app.post('/api/tasks/carry', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const fromDate = requireDate(body.fromDate, 'from date');
  const toDate = requireDate(body.toDate, 'to date');
  if (toDate <= fromDate) throw new HttpError(400, 'Tasks can only move to a later date.');
  const unfinished = db
    .prepare(
      `SELECT id, title FROM planning_tasks
       WHERE user_id = ? AND plan_date = ? AND done = 0 AND hidden = 0 ORDER BY position ASC, id ASC`
    )
    .all(userId, fromDate);
  const existing = db
    .prepare('SELECT lower(title) AS title FROM planning_tasks WHERE user_id = ? AND plan_date = ? AND hidden = 0')
    .all(userId, toDate);
  const titles = new Set(existing.map((row) => row.title));
  let nextPosition =
    db
      .prepare('SELECT COALESCE(MAX(position), -1) AS max FROM planning_tasks WHERE user_id = ? AND plan_date = ?')
      .get(userId, toDate).max + 1;
  let added = 0;
  const now = nowIso();
  transaction(() => {
    for (const task of unfinished) {
      const key = task.title.trim().toLowerCase();
      if (titles.has(key)) continue;
      titles.add(key);
      db.prepare(
        `INSERT INTO planning_tasks (user_id, plan_date, title, position, done, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`
      ).run(userId, toDate, task.title, nextPosition, now, now);
      nextPosition += 1;
      added += 1;
    }
  });
  res.json({
    fromDate,
    toDate,
    added,
    skipped: unfinished.length - added,
    tasks: tasksInRange(userId, fromDate, toDate),
    day: buildDay(userId, fromDate),
  });
});

app.put('/api/tasks/reorder', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const date = requireDate(body.date);
  if (!Array.isArray(body.ids)) throw new HttpError(400, 'Task order must be a list.');
  const existing = db
    .prepare('SELECT id FROM planning_tasks WHERE user_id = ? AND plan_date = ? AND hidden = 0')
    .all(userId, date)
    .map((row) => row.id);
  const ids = body.ids.map((value) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number <= 0) throw new HttpError(400, 'Task order is invalid.');
    return number;
  });
  if (
    ids.length !== existing.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !existing.includes(id))
  ) {
    throw new HttpError(400, 'Task order is out of date. Reload and try again.');
  }
  const now = nowIso();
  transaction(() => {
    ids.forEach((id, index) => {
      db.prepare('UPDATE planning_tasks SET position = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        index,
        now,
        id,
        userId
      );
    });
  });
  res.json({ date, tasks: tasksInRange(userId, date, date) });
});

// Edit a repeating task from a date onward: rename it and/or change its weekdays.
app.put('/api/tasks/series/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'repeating task');
  const series = db
    .prepare('SELECT id, title, days, start_date FROM task_series WHERE id = ? AND user_id = ?')
    .get(id, userId);
  if (!series) throw new HttpError(404, 'Repeating task not found.');
  const body = req.body || {};
  const title = 'title' in body ? requireString(body.title, 'Task title', { max: 100 }) : series.title;
  const days = 'days' in body ? requireRepeatDays(body.days) : parseRepeatDays(series.days);
  if (days.length === 0) throw new HttpError(400, 'Choose at least one day for a repeating task.');
  const from = isDateKey(body.from) ? body.from : todayKey();
  const start = from > series.start_date ? from : series.start_date;
  const keep = new Set(days);
  const now = nowIso();
  transaction(() => {
    db.prepare('UPDATE task_series SET title = ?, days = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
      title,
      JSON.stringify(days),
      now,
      id,
      userId
    );
    // Remove future days that are no longer selected, then rename the days that stay.
    const rows = db
      .prepare('SELECT id, plan_date FROM planning_tasks WHERE user_id = ? AND series_id = ? AND plan_date >= ?')
      .all(userId, id, start);
    for (const row of rows) {
      if (!keep.has(weekdayForDate(row.plan_date))) {
        db.prepare('DELETE FROM planning_tasks WHERE id = ?').run(row.id);
      }
    }
    db.prepare(
      'UPDATE planning_tasks SET title = ?, updated_at = ? WHERE user_id = ? AND series_id = ? AND plan_date >= ?'
    ).run(title, now, userId, id, start);
    materializeTaskSeries(userId, start, addDays(start, TASK_SERIES_HORIZON_DAYS));
  });
  res.json({ ok: true, day: buildDay(userId, start) });
});

// Stop a repeating task from a date onward. Earlier days stay as ordinary history.
app.delete('/api/tasks/series/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'repeating task');
  const series = db.prepare('SELECT id FROM task_series WHERE id = ? AND user_id = ?').get(id, userId);
  if (!series) throw new HttpError(404, 'Repeating task not found.');
  const from = req.query.from && isDateKey(req.query.from) ? req.query.from : todayKey();
  transaction(() => {
    db.prepare('DELETE FROM planning_tasks WHERE user_id = ? AND series_id = ? AND plan_date >= ?').run(userId, id, from);
    // Skipped days of this series are never shown again; remove them with the series.
    db.prepare('DELETE FROM planning_tasks WHERE user_id = ? AND series_id = ? AND hidden = 1').run(userId, id);
    db.prepare('UPDATE planning_tasks SET series_id = NULL WHERE user_id = ? AND series_id = ?').run(userId, id);
    db.prepare('DELETE FROM task_series WHERE id = ? AND user_id = ?').run(id, userId);
  });
  res.json({ ok: true, id, day: buildDay(userId, from) });
});

app.put('/api/tasks/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'task');
  const existing = db
    .prepare('SELECT id, plan_date, title, position, done, hidden FROM planning_tasks WHERE id = ? AND user_id = ?')
    .get(id, userId);
  if (!existing || Number(existing.hidden) === 1) throw new HttpError(404, 'Task not found.');
  const body = req.body || {};
  const title = 'title' in body ? requireString(body.title, 'Task title', { max: 100 }) : existing.title;
  let done = Number(existing.done) === 1;
  if ('done' in body) {
    if (typeof body.done !== 'boolean') throw new HttpError(400, 'Done must be true or false.');
    done = body.done;
  }
  db.prepare('UPDATE planning_tasks SET title = ?, done = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    title,
    done ? 1 : 0,
    nowIso(),
    id,
    userId
  );
  res.json({ task: taskById(userId, id), day: buildDay(userId, existing.plan_date) });
});

// A repeating task is skipped for this day only; a one-off task is deleted.
app.delete('/api/tasks/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'task');
  const existing = db
    .prepare('SELECT id, plan_date, series_id FROM planning_tasks WHERE id = ? AND user_id = ?')
    .get(id, userId);
  if (!existing) throw new HttpError(404, 'Task not found.');
  const repeating = existing.series_id !== null && existing.series_id !== undefined;
  if (repeating) {
    db.prepare('UPDATE planning_tasks SET hidden = 1, updated_at = ? WHERE id = ? AND user_id = ?').run(nowIso(), id, userId);
  } else {
    db.prepare('DELETE FROM planning_tasks WHERE id = ? AND user_id = ?').run(id, userId);
  }
  res.json({ ok: true, id, skipped: repeating, day: buildDay(userId, existing.plan_date) });
});

/* --------------------- Weekly wins (top 3 for the week) ------------- */

function winsForWeek(userId, weekStart) {
  return db
    .prepare('SELECT position, title, done FROM weekly_wins WHERE user_id = ? AND week_start = ? ORDER BY position ASC')
    .all(userId, weekStart)
    .map((row) => ({ position: row.position, title: row.title, done: Number(row.done) === 1 }));
}

app.get('/api/wins', (req, res) => {
  const raw = req.query.start === undefined ? todayKey() : requireDate(req.query.start, 'week start');
  const weekStart = startOfWeek(raw);
  res.json({ weekStart, wins: winsForWeek(req.user.id, weekStart) });
});

app.put('/api/wins', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const weekStart = startOfWeek(requireDate(body.start, 'week start'));
  const position = Number(body.position);
  if (!Number.isInteger(position) || position < 0 || position > 2) {
    throw new HttpError(400, 'Win position must be 0, 1 or 2.');
  }
  let title = '';
  if (body.title !== undefined && body.title !== null) {
    if (typeof body.title !== 'string') throw new HttpError(400, 'Win title must be text.');
    title = body.title.replace(/\s+/g, ' ').trim().slice(0, 100);
  }
  if ('done' in body && typeof body.done !== 'boolean') throw new HttpError(400, 'Done must be true or false.');
  const existing = db
    .prepare('SELECT done FROM weekly_wins WHERE user_id = ? AND week_start = ? AND position = ?')
    .get(userId, weekStart, position);
  const done = 'done' in body ? body.done : existing ? Number(existing.done) === 1 : false;
  if (!title) {
    db.prepare('DELETE FROM weekly_wins WHERE user_id = ? AND week_start = ? AND position = ?').run(userId, weekStart, position);
  } else {
    db.prepare(
      `INSERT INTO weekly_wins (user_id, week_start, position, title, done, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, week_start, position) DO UPDATE SET title = excluded.title, done = excluded.done, updated_at = excluded.updated_at`
    ).run(userId, weekStart, position, title, done ? 1 : 0, nowIso());
  }
  res.json({ weekStart, wins: winsForWeek(userId, weekStart) });
});

/* ------------------------- Evening check-ins ------------------------ */

const MAX_CHECKIN_NOTE_CHARS = 140;

app.get('/api/checkins', (req, res) => {
  const { start, end } = requireRange(req.query.from, req.query.to, { label: 'check-in range', maxDays: 62 });
  const checkins = db
    .prepare('SELECT date, mood, note, updated_at FROM day_checkins WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date ASC')
    .all(req.user.id, start, end)
    .map((row) => ({ date: row.date, mood: row.mood ?? null, note: row.note || '', updatedAt: row.updated_at }));
  res.json({ checkins });
});

app.put('/api/checkins/:date', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.params.date);
  const body = req.body || {};
  const existing = db.prepare('SELECT mood, note FROM day_checkins WHERE user_id = ? AND date = ?').get(userId, date);
  let mood = existing && existing.mood !== null && existing.mood !== undefined ? Number(existing.mood) : null;
  let note = existing?.note || '';
  if ('mood' in body) {
    mood = body.mood === null ? null : requireNumber(body.mood, 'Mood', { min: 1, max: 5, integer: true });
  }
  if ('note' in body) {
    if (body.note !== null && typeof body.note !== 'string') throw new HttpError(400, 'Check-in note must be text.');
    note = typeof body.note === 'string' ? body.note.replace(/\s+/g, ' ').trim() : '';
    if (note.length > MAX_CHECKIN_NOTE_CHARS) {
      throw new HttpError(400, `Keep the check-in line to ${MAX_CHECKIN_NOTE_CHARS} characters or fewer.`);
    }
  }
  if (mood === null && !note) {
    db.prepare('DELETE FROM day_checkins WHERE user_id = ? AND date = ?').run(userId, date);
  } else {
    db.prepare(
      `INSERT INTO day_checkins (user_id, date, mood, note, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, date) DO UPDATE SET mood = excluded.mood, note = excluded.note, updated_at = excluded.updated_at`
    ).run(userId, date, mood, note, nowIso());
  }
  res.json({ day: buildDay(userId, date), checkin: getCheckin(userId, date) });
});

/* ----------------------------- Fitness ----------------------------- */

app.get('/api/fitness', (req, res) => {
  const date = req.query.date === undefined ? todayKey() : requireDate(req.query.date);
  res.json({
    plan: getWeeklyPlan(req.user.id),
    consistency: computeWorkoutConsistency(req.user.id, date),
    lastLogs: buildLastExerciseLogs(req.user.id, date),
    date,
  });
});

app.put('/api/fitness/plan/:weekday', (req, res) => {
  const userId = req.user.id;
  const weekday = Number(req.params.weekday);
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new HttpError(400, 'Weekday must be 0–6.');
  const body = req.body || {};
  const date = requireDate(body.date);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length > 50) throw new HttpError(400, 'Split name must be 50 characters or fewer.');
  if (!Array.isArray(body.exercises)) throw new HttpError(400, 'Exercises must be a list.');
  if (body.exercises.length > 20) throw new HttpError(400, 'Keep each workout to 20 exercises or fewer.');

  const seen = new Set();
  const exercises = body.exercises.map((raw, index) => {
    if (!raw || typeof raw !== 'object') throw new HttpError(400, `Exercise ${index + 1} is invalid.`);
    const exName = requireString(raw.name, `Exercise ${index + 1} name`, { max: 60 });
    const tracking = normalizeExerciseTracking(raw.tracking, exName);
    let id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(raw.id) ? raw.id : randomUUID();
    if (seen.has(id)) id = randomUUID();
    seen.add(id);
    if (tracking === 'cardio') {
      // Cardio and timed work uses distance and time targets, so sets and reps are not required.
      const distance = optionalExerciseText(raw.distance, `Distance target for "${exName}"`, 20);
      const duration = optionalExerciseText(raw.duration, `Time target for "${exName}"`, 20);
      return { id, name: exName, tracking, sets: 0, reps: '', distance, duration };
    }
    const sets = requireNumber(raw.sets, `Sets for "${exName}"`, { min: 1, max: 20, integer: true });
    let reps = raw.reps;
    if (typeof reps === 'number') reps = String(reps);
    if (typeof reps !== 'string' || reps.trim().length === 0) {
      throw new HttpError(400, `Reps for "${exName}" are required.`);
    }
    reps = reps.trim();
    if (reps.length > 20) throw new HttpError(400, `Reps for "${exName}" must be 20 characters or fewer.`);
    return { id, name: exName, tracking: 'strength', sets, reps, distance: '', duration: '' };
  });

  if (exercises.length > 0 && !name) throw new HttpError(400, 'Give this workout split a name first.');
  if (isRestSplitName(name) && exercises.length > 0) {
    throw new HttpError(400, 'A Rest Day split cannot have exercises. Remove them first.');
  }

  if (exercises.length === 0 && !name) {
    db.prepare('DELETE FROM workout_plans WHERE user_id = ? AND weekday = ?').run(userId, weekday);
  } else {
    db.prepare(
      `INSERT INTO workout_plans (user_id, weekday, split_name, exercises, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, weekday) DO UPDATE SET split_name = excluded.split_name,
         exercises = excluded.exercises, updated_at = excluded.updated_at`
    ).run(userId, weekday, name, JSON.stringify(exercises), nowIso());
  }

  if (name || exercises.length > 0) {
    db.prepare('UPDATE settings SET fitness_start_date = ? WHERE user_id = ? AND fitness_start_date IS NULL').run(date, userId);
  }
  // Clear pending session snapshots from this date on so the edited split auto-loads.
  db.prepare(
    `DELETE FROM workout_sessions
     WHERE user_id = ? AND date >= ? AND completed = 0 AND skipped = 0
       AND CAST(strftime('%w', date) AS INTEGER) = ?`
  ).run(userId, date, weekday);

  res.json({
    plan: getWeeklyPlan(userId),
    day: buildDay(userId, date),
    consistency: computeWorkoutConsistency(userId, date),
  });
});

const ENTRY_ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;

function optionalExerciseText(value, label, max) {
  if (value === undefined || value === null || value === '') return '';
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : null;
  if (text === null) throw new HttpError(400, `${label} must be text.`);
  if (text.length > max) throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  return text;
}

function normalizeSessionExercise(raw, index) {
  if (!raw || typeof raw !== 'object') throw new HttpError(400, `Exercise ${index + 1} is invalid.`);
  const name = requireString(raw.name, `Exercise ${index + 1} name`, { max: 60 });
  const tracking = normalizeExerciseTracking(raw.tracking, name);
  const id = typeof raw.id === 'string' && ENTRY_ID_PATTERN.test(raw.id) ? raw.id : randomUUID();
  const planId = typeof raw.planId === 'string' && ENTRY_ID_PATTERN.test(raw.planId) ? raw.planId : null;
  const done = raw.done === true;
  if (tracking === 'cardio') {
    let reps = raw.reps ?? '';
    if (typeof reps === 'number') reps = String(reps);
    if (typeof reps !== 'string') reps = '';
    reps = reps.trim().slice(0, 30);
    return {
      id,
      planId,
      name,
      tracking: 'cardio',
      targetSets: 0,
      targetReps: '',
      targetDistance: optionalExerciseText(raw.targetDistance ?? raw.distanceTarget, `Distance target for "${name}"`, 20),
      targetDuration: optionalExerciseText(raw.targetDuration ?? raw.timeTarget, `Time target for "${name}"`, 20),
      weight: null,
      reps,
      distance: optionalExerciseText(raw.distance, `Distance for "${name}"`, 30),
      duration: optionalExerciseText(raw.duration, `Time for "${name}"`, 30),
      done,
    };
  }
  const targetSets = requireNumber(raw.targetSets ?? raw.sets ?? 3, `Target sets for "${name}"`, {
    min: 1,
    max: 20,
    integer: true,
  });
  let targetReps = raw.targetReps ?? raw.repsTarget ?? '8-12';
  if (typeof targetReps === 'number') targetReps = String(targetReps);
  if (typeof targetReps !== 'string') targetReps = '8-12';
  targetReps = targetReps.trim();
  if (!targetReps) targetReps = '8-12';
  if (targetReps.length > 20) throw new HttpError(400, `Target reps for "${name}" must be 20 characters or fewer.`);
  let weight = null;
  if (raw.weight !== null && raw.weight !== undefined && raw.weight !== '') {
    weight = Math.round(requireNumber(raw.weight, `Weight for "${name}"`, { min: 0, max: 1000 }) * 100) / 100;
  }
  let reps = raw.reps ?? '';
  if (typeof reps === 'number') reps = String(reps);
  if (typeof reps !== 'string') reps = '';
  reps = reps.trim();
  if (reps.length > 30) throw new HttpError(400, `Reps for "${name}" must be 30 characters or fewer.`);
  return {
    id,
    planId,
    name,
    tracking: 'strength',
    targetSets,
    targetReps,
    targetDistance: '',
    targetDuration: '',
    weight,
    reps,
    distance: '',
    duration: '',
    done,
  };
}

app.put('/api/fitness/session/:date', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.params.date);
  const body = req.body || {};
  if (!Array.isArray(body.exercises)) throw new HttpError(400, 'Exercises must be a list.');
  if (body.exercises.length > 30) throw new HttpError(400, 'Keep each session to 30 exercises or fewer.');
  if (body.completed !== undefined && typeof body.completed !== 'boolean') {
    throw new HttpError(400, 'Completed must be true or false.');
  }
  if (body.skipped !== undefined && typeof body.skipped !== 'boolean') {
    throw new HttpError(400, 'Skipped must be true or false.');
  }

  const seen = new Set();
  const exercises = body.exercises.map((raw, index) => {
    const entry = normalizeSessionExercise(raw, index);
    if (seen.has(entry.id)) entry.id = randomUUID();
    seen.add(entry.id);
    return entry;
  });

  const forceComplete = body.completed === true;
  if (forceComplete) {
    for (const entry of exercises) entry.done = true;
  }
  const allDone = exercises.length > 0 && exercises.every((entry) => entry.done);
  const completed = forceComplete || allDone;
  const skipped = body.skipped === true && !completed;

  const existing = db
    .prepare('SELECT split_name FROM workout_sessions WHERE user_id = ? AND date = ?')
    .get(userId, date);
  const planRow = db
    .prepare('SELECT split_name FROM workout_plans WHERE user_id = ? AND weekday = ?')
    .get(userId, weekdayForDate(date));
  const splitName = existing?.split_name || planRow?.split_name || '';

  db.prepare(
    `INSERT INTO workout_sessions (user_id, date, split_name, exercises, completed, skipped, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET split_name = excluded.split_name,
       exercises = excluded.exercises, completed = excluded.completed, skipped = excluded.skipped,
       updated_at = excluded.updated_at`
  ).run(userId, date, splitName, JSON.stringify(exercises), completed ? 1 : 0, skipped ? 1 : 0, nowIso());

  res.json({
    day: buildDay(userId, date),
    consistency: computeWorkoutConsistency(userId, date),
  });
});

app.get('/api/fitness/progression', (req, res) => {
  const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
  const exerciseNames = listLoggedExercises(req.user.id);
  if (!rawName) {
    res.json({ exerciseNames, name: '', points: [] });
    return;
  }
  if (rawName.length > 60) throw new HttpError(400, 'Exercise name must be 60 characters or fewer.');
  res.json({
    exerciseNames,
    name: rawName,
    points: buildExerciseProgression(req.user.id, rawName),
  });
});

/* ---------------------------- Nutrition ---------------------------- */

function normalizeFoodNumbers(body) {
  const calories = Math.round(requireNumber(body.calories ?? 0, 'Calories', { min: 0, max: 5000 }) * 10) / 10;
  const protein = Math.round(requireNumber(body.protein ?? 0, 'Protein', { min: 0, max: 500 }) * 10) / 10;
  const carbs = Math.round(requireNumber(body.carbs ?? 0, 'Carbs', { min: 0, max: 800 }) * 10) / 10;
  const fats = Math.round(requireNumber(body.fats ?? 0, 'Fats', { min: 0, max: 500 }) * 10) / 10;
  let quantity = typeof body.quantity === 'string' ? body.quantity.trim() : '';
  if (quantity.length > 40) throw new HttpError(400, 'Quantity must be 40 characters or fewer.');
  return { calories, protein, carbs, fats, quantity };
}

function foodFromRow(row) {
  return {
    id: row.id,
    name: row.name,
    quantity: row.quantity || '',
    calories: Math.round(Number(row.calories) * 10) / 10,
    protein: Math.round(Number(row.protein) * 10) / 10,
    carbs: Math.round(Number(row.carbs) * 10) / 10,
    fats: Math.round(Number(row.fats) * 10) / 10,
    source: row.source || 'manual',
  };
}

app.post('/api/nutrition/ai-log', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const date = requireDate(req.body?.date);
    const text = requireString(req.body?.text, 'Food description', { min: 2, max: 1000 });
    const result = await estimateNutrition(text);
    if (!result.items.length) throw new HttpError(422, 'No food items were found. Try a simpler description.');

    const now = nowIso();
    const inserted = transaction(() => {
      const insert = db.prepare(
        `INSERT INTO food_entries (user_id, date, name, quantity, calories, protein, carbs, fats, source, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ai', ?, ?)`
      );
      return result.items.map((item) => {
        const info = insert.run(
          userId, date, item.name.slice(0, 80), item.quantity.slice(0, 40), item.calories, item.protein,
          item.carbs, item.fats, now, now
        );
        return { id: Number(info.lastInsertRowid), ...item, source: 'ai' };
      });
    });

    res.status(201).json({
      day: buildDay(userId, date),
      items: inserted,
      totals: result.totals,
      engine: result.engine,
      model: result.model,
      notice: result.notice,
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/nutrition/estimate', async (req, res, next) => {
  try {
    const text = requireString(req.body?.text, 'Food description', { min: 2, max: 1000 });
    const result = await estimateNutrition(text);
    if (!result.items.length) throw new HttpError(422, 'No food was found. Try a simple dish description.');
    const first = result.items[0];
    const name =
      result.items.length === 1 ? first.name : result.items.map((item) => item.name).join(', ').slice(0, 80);
    res.json({
      estimate: {
        name,
        quantity: result.items.length === 1 ? first.quantity || '' : '',
        calories: result.totals.calories,
        protein: result.totals.protein,
        carbs: result.totals.carbs,
        fats: result.totals.fats,
      },
      items: result.items,
      totals: result.totals,
      engine: result.engine,
      model: result.model,
      notice: result.notice,
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/nutrition/entries', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const date = requireDate(body.date);
  const name = requireString(body.name, 'Food name', { max: 80 });
  const macros = normalizeFoodNumbers(body);
  const now = nowIso();
  const result = db
    .prepare(
      `INSERT INTO food_entries (user_id, date, name, quantity, calories, protein, carbs, fats, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?)`
    )
    .run(userId, date, name, macros.quantity, macros.calories, macros.protein, macros.carbs, macros.fats, now, now);
  const row = db
    .prepare('SELECT * FROM food_entries WHERE id = ? AND user_id = ?')
    .get(Number(result.lastInsertRowid), userId);
  res.status(201).json({ day: buildDay(userId, date), entry: foodFromRow(row) });
});

app.put('/api/nutrition/entries/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'food entry');
  const existing = db.prepare('SELECT id FROM food_entries WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Food item not found.');
  const body = req.body || {};
  const date = requireDate(body.date);
  const name = requireString(body.name, 'Food name', { max: 80 });
  const macros = normalizeFoodNumbers(body);
  db.prepare(
    `UPDATE food_entries SET name = ?, quantity = ?, calories = ?, protein = ?, carbs = ?, fats = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(name, macros.quantity, macros.calories, macros.protein, macros.carbs, macros.fats, nowIso(), id, userId);
  const row = db.prepare('SELECT * FROM food_entries WHERE id = ? AND user_id = ?').get(id, userId);
  res.json({ day: buildDay(userId, date), entry: foodFromRow(row) });
});

app.delete('/api/nutrition/entries/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'food entry');
  const date = requireDate(req.query.date);
  const existing = db.prepare('SELECT id FROM food_entries WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Food item not found.');
  db.prepare('DELETE FROM food_entries WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ day: buildDay(userId, date) });
});

/* ---------------------------- Saved meals --------------------------- */

function savedMealFromRow(row) {
  return {
    id: row.id,
    name: row.name,
    quantity: row.quantity || '',
    calories: Math.round(Number(row.calories) * 10) / 10,
    protein: Math.round(Number(row.protein) * 10) / 10,
    carbs: Math.round(Number(row.carbs) * 10) / 10,
    fats: Math.round(Number(row.fats) * 10) / 10,
    createdAt: row.created_at,
  };
}

app.get('/api/nutrition/saved', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM saved_meals WHERE user_id = ? ORDER BY id DESC')
    .all(req.user.id);
  res.json({ meals: rows.map(savedMealFromRow) });
});

app.post('/api/nutrition/saved', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const name = requireString(body.name, 'Meal name', { max: 80 });
  const macros = normalizeFoodNumbers(body);
  const count = db.prepare('SELECT COUNT(*) AS count FROM saved_meals WHERE user_id = ?').get(userId).count;
  if (count >= 200) throw new HttpError(400, 'You can keep up to 200 saved meals.');
  const now = nowIso();
  const result = db
    .prepare(
      `INSERT INTO saved_meals (user_id, name, quantity, calories, protein, carbs, fats, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(userId, name, macros.quantity, macros.calories, macros.protein, macros.carbs, macros.fats, now);
  const row = db
    .prepare('SELECT * FROM saved_meals WHERE id = ? AND user_id = ?')
    .get(Number(result.lastInsertRowid), userId);
  res.status(201).json({ meal: savedMealFromRow(row) });
});

app.delete('/api/nutrition/saved/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'saved meal');
  const existing = db.prepare('SELECT id FROM saved_meals WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Saved meal not found.');
  db.prepare('DELETE FROM saved_meals WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ ok: true, id });
});

app.post('/api/nutrition/saved/:id/log', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'saved meal');
  const date = requireDate(req.body?.date);
  const meal = db.prepare('SELECT * FROM saved_meals WHERE id = ? AND user_id = ?').get(id, userId);
  if (!meal) throw new HttpError(404, 'Saved meal not found.');
  const now = nowIso();
  const result = db
    .prepare(
      `INSERT INTO food_entries (user_id, date, name, quantity, calories, protein, carbs, fats, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'saved', ?, ?)`
    )
    .run(userId, date, meal.name, meal.quantity || '', meal.calories, meal.protein, meal.carbs, meal.fats, now, now);
  const row = db
    .prepare('SELECT * FROM food_entries WHERE id = ? AND user_id = ?')
    .get(Number(result.lastInsertRowid), userId);
  res.status(201).json({ day: buildDay(userId, date), entry: foodFromRow(row) });
});

/* --------------------------- Goals & Vision ----------------------------- */

const MAX_GOALS = 30;
const MAX_GOAL_MILESTONES = 40;
const MAX_VISION_PINS = 80;
const VISION_KINDS = ['quote', 'reminder', 'image'];
const VISION_TEXT_MAX = { quote: 300, reminder: 200, image: 140 };
const DATA_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function cleanMultilineText(value, label, { max = 2000, min = 0 } = {}) {
  if (value === undefined || value === null) {
    if (min > 0) throw new HttpError(400, `${label} is required.`);
    return '';
  }
  if (typeof value !== 'string') throw new HttpError(400, `${label} must be text.`);
  const clean = value.replace(/\r\n/g, '\n').trim();
  if (clean.length < min) throw new HttpError(400, `${label} is required.`);
  if (clean.length > max) throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  return clean;
}

function goalMilestoneFromRow(row) {
  return {
    id: row.id,
    goalId: row.goal_id,
    title: row.title,
    done: Number(row.done) === 1,
    position: row.position,
  };
}

function goalFromRow(row, milestones) {
  return {
    id: row.id,
    title: row.title,
    why: row.why || '',
    notes: row.notes || '',
    position: row.position,
    milestones,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function listGoals(userId) {
  const goalRows = db.prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY position ASC, id ASC').all(userId);
  const milestoneRows = db
    .prepare('SELECT * FROM goal_milestones WHERE user_id = ? ORDER BY position ASC, id ASC')
    .all(userId);
  const byGoal = new Map();
  for (const row of milestoneRows) {
    const list = byGoal.get(row.goal_id) || [];
    list.push(goalMilestoneFromRow(row));
    byGoal.set(row.goal_id, list);
  }
  return goalRows.map((row) => goalFromRow(row, byGoal.get(row.id) || []));
}

function loadGoal(userId, goalId) {
  const row = db.prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?').get(goalId, userId);
  if (!row) throw new HttpError(404, 'Goal not found.');
  const milestones = db
    .prepare('SELECT * FROM goal_milestones WHERE goal_id = ? AND user_id = ? ORDER BY position ASC, id ASC')
    .all(goalId, userId)
    .map(goalMilestoneFromRow);
  return goalFromRow(row, milestones);
}

app.get('/api/goals', (req, res) => {
  res.json({ goals: listGoals(req.user.id) });
});

app.post('/api/goals', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const title = requireString(body.title, 'Goal title', { max: 120 });
  const why = cleanMultilineText(body.why ?? '', 'Why I want this', { max: 500 });
  const count = Number(db.prepare('SELECT COUNT(*) AS count FROM goals WHERE user_id = ?').get(userId).count);
  if (count >= MAX_GOALS) throw new HttpError(400, `You can keep up to ${MAX_GOALS} goals.`);
  const nextPosition = Number(
    db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM goals WHERE user_id = ?').get(userId).next
  );
  const now = nowIso();
  const info = db
    .prepare(
      `INSERT INTO goals (user_id, title, why, notes, position, created_at, updated_at)
       VALUES (?, ?, ?, '', ?, ?, ?)`
    )
    .run(userId, title, why, nextPosition, now, now);
  res.status(201).json({ goal: loadGoal(userId, Number(info.lastInsertRowid)) });
});

app.put('/api/goals/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'goal');
  const existing = db.prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Goal not found.');
  const body = req.body || {};
  const title = body.title === undefined ? existing.title : requireString(body.title, 'Goal title', { max: 120 });
  const why = body.why === undefined ? existing.why : cleanMultilineText(body.why, 'Why I want this', { max: 500 });
  const notes = body.notes === undefined ? existing.notes : cleanMultilineText(body.notes, 'Notes', { max: 4000 });
  db.prepare('UPDATE goals SET title = ?, why = ?, notes = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    title,
    why,
    notes,
    nowIso(),
    id,
    userId
  );
  res.json({ goal: loadGoal(userId, id) });
});

app.delete('/api/goals/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'goal');
  const existing = db.prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Goal not found.');
  db.prepare('DELETE FROM goal_milestones WHERE goal_id = ? AND user_id = ?').run(id, userId);
  db.prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ ok: true, id });
});

app.post('/api/goals/:id/milestones', (req, res) => {
  const userId = req.user.id;
  const goalId = parseId(req.params.id, 'goal');
  const goal = db.prepare('SELECT id FROM goals WHERE id = ? AND user_id = ?').get(goalId, userId);
  if (!goal) throw new HttpError(404, 'Goal not found.');
  const title = requireString(req.body?.title, 'Milestone step', { max: 140 });
  const count = Number(
    db.prepare('SELECT COUNT(*) AS count FROM goal_milestones WHERE goal_id = ? AND user_id = ?').get(goalId, userId).count
  );
  if (count >= MAX_GOAL_MILESTONES) {
    throw new HttpError(400, `Each goal can hold up to ${MAX_GOAL_MILESTONES} steps.`);
  }
  const nextPosition = Number(
    db
      .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM goal_milestones WHERE goal_id = ? AND user_id = ?')
      .get(goalId, userId).next
  );
  const now = nowIso();
  db.prepare(
    `INSERT INTO goal_milestones (user_id, goal_id, title, done, position, created_at, updated_at)
     VALUES (?, ?, ?, 0, ?, ?, ?)`
  ).run(userId, goalId, title, nextPosition, now, now);
  db.prepare('UPDATE goals SET updated_at = ? WHERE id = ? AND user_id = ?').run(now, goalId, userId);
  res.status(201).json({ goal: loadGoal(userId, goalId) });
});

app.put('/api/goals/:id/milestones/:milestoneId', (req, res) => {
  const userId = req.user.id;
  const goalId = parseId(req.params.id, 'goal');
  const milestoneId = parseId(req.params.milestoneId, 'milestone step');
  const existing = db
    .prepare('SELECT * FROM goal_milestones WHERE id = ? AND goal_id = ? AND user_id = ?')
    .get(milestoneId, goalId, userId);
  if (!existing) throw new HttpError(404, 'Milestone step not found.');
  const body = req.body || {};
  const title = body.title === undefined ? existing.title : requireString(body.title, 'Milestone step', { max: 140 });
  if (body.done !== undefined && typeof body.done !== 'boolean') {
    throw new HttpError(400, 'Milestone done must be true or false.');
  }
  const done = body.done === undefined ? Number(existing.done) : body.done ? 1 : 0;
  const now = nowIso();
  db.prepare('UPDATE goal_milestones SET title = ?, done = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    title,
    done,
    now,
    milestoneId,
    userId
  );
  db.prepare('UPDATE goals SET updated_at = ? WHERE id = ? AND user_id = ?').run(now, goalId, userId);
  res.json({ goal: loadGoal(userId, goalId) });
});

app.delete('/api/goals/:id/milestones/:milestoneId', (req, res) => {
  const userId = req.user.id;
  const goalId = parseId(req.params.id, 'goal');
  const milestoneId = parseId(req.params.milestoneId, 'milestone step');
  const existing = db
    .prepare('SELECT id FROM goal_milestones WHERE id = ? AND goal_id = ? AND user_id = ?')
    .get(milestoneId, goalId, userId);
  if (!existing) throw new HttpError(404, 'Milestone step not found.');
  db.prepare('DELETE FROM goal_milestones WHERE id = ? AND user_id = ?').run(milestoneId, userId);
  db.prepare('UPDATE goals SET updated_at = ? WHERE id = ? AND user_id = ?').run(nowIso(), goalId, userId);
  res.json({ goal: loadGoal(userId, goalId) });
});

function visionPinFromRow(row) {
  return {
    id: row.id,
    kind: row.kind,
    text: row.text || '',
    imageUrl: row.image_url || '',
    createdAt: row.created_at,
  };
}

function normalizePinImage(value) {
  if (typeof value !== 'string') throw new HttpError(400, 'Add an image to pin.');
  const url = value.trim();
  if (!url) throw new HttpError(400, 'Add an image to pin.');
  if (url.length > 1200000) throw new HttpError(400, 'That image is too large. Choose a smaller one.');
  if (DATA_IMAGE_PATTERN.test(url)) return url;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new HttpError(400, 'Image link must be a valid http or https URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new HttpError(400, 'Image link must start with http or https.');
  }
  if (url.length > 700) throw new HttpError(400, 'Image link is too long.');
  return url;
}

app.get('/api/vision', (req, res) => {
  const rows = db.prepare('SELECT * FROM vision_pins WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json({ pins: rows.map(visionPinFromRow) });
});

app.post('/api/vision', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const kind = body.kind;
  if (!VISION_KINDS.includes(kind)) throw new HttpError(400, 'Pin type must be quote, reminder or image.');
  const count = Number(db.prepare('SELECT COUNT(*) AS count FROM vision_pins WHERE user_id = ?').get(userId).count);
  if (count >= MAX_VISION_PINS) throw new HttpError(400, `Your board can hold up to ${MAX_VISION_PINS} pins.`);
  let text = '';
  let imageUrl = '';
  if (kind === 'image') {
    imageUrl = normalizePinImage(body.imageUrl);
    text = cleanMultilineText(body.text ?? '', 'Caption', { max: VISION_TEXT_MAX.image });
  } else {
    const label = kind === 'quote' ? 'Quote' : 'Reminder';
    text = cleanMultilineText(body.text, label, { max: VISION_TEXT_MAX[kind], min: 1 });
  }
  const info = db
    .prepare('INSERT INTO vision_pins (user_id, kind, text, image_url, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(userId, kind, text, imageUrl, nowIso());
  const row = db.prepare('SELECT * FROM vision_pins WHERE id = ? AND user_id = ?').get(Number(info.lastInsertRowid), userId);
  res.status(201).json({ pin: visionPinFromRow(row) });
});

app.delete('/api/vision/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'vision pin');
  const existing = db.prepare('SELECT id FROM vision_pins WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Vision pin not found.');
  db.prepare('DELETE FROM vision_pins WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ ok: true, id });
});

/* ---------------------------- Meal planner ------------------------------- */

const MEAL_PLAN_SLOTS = ['breakfast', 'lunch', 'dinner', 'snacks'];

function normalizeWeekStart(value) {
  const date = requireDate(value, 'week start');
  return startOfWeek(date);
}

function normalizeMealSlot(value) {
  if (!MEAL_PLAN_SLOTS.includes(value)) {
    throw new HttpError(400, 'Meal slot must be breakfast, lunch, dinner or snacks.');
  }
  return value;
}

function mealPlanEntryFromRow(row) {
  return {
    id: row.id,
    weekStart: row.week_start,
    dayIndex: row.day_index,
    slot: row.slot,
    savedMealId: row.saved_meal_id === null || row.saved_meal_id === undefined ? null : Number(row.saved_meal_id),
    name: row.name,
    quantity: row.quantity || '',
    calories: Math.round(Number(row.calories) * 10) / 10,
    protein: Math.round(Number(row.protein) * 10) / 10,
    carbs: Math.round(Number(row.carbs) * 10) / 10,
    fats: Math.round(Number(row.fats) * 10) / 10,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function loadMealPlanEntry(userId, weekStart, dayIndex, slot) {
  const row = db
    .prepare('SELECT * FROM meal_plan_entries WHERE user_id = ? AND week_start = ? AND day_index = ? AND slot = ?')
    .get(userId, weekStart, dayIndex, slot);
  return row ? mealPlanEntryFromRow(row) : null;
}

app.get('/api/meal-plan', (req, res) => {
  const userId = req.user.id;
  const weekStart = normalizeWeekStart(req.query.week ?? todayKey());
  const rows = db
    .prepare(
      `SELECT * FROM meal_plan_entries WHERE user_id = ? AND week_start = ?
       ORDER BY day_index ASC,
         CASE slot WHEN 'breakfast' THEN 0 WHEN 'lunch' THEN 1 WHEN 'dinner' THEN 2 ELSE 3 END ASC,
         id ASC`
    )
    .all(userId, weekStart);
  res.json({ weekStart, entries: rows.map(mealPlanEntryFromRow) });
});

app.put('/api/meal-plan', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const weekStart = normalizeWeekStart(body.weekStart);
  const dayIndex = requireNumber(body.dayIndex, 'Day', { min: 0, max: 6, integer: true });
  const slot = normalizeMealSlot(body.slot);
  if (body.savedMealId === null || body.savedMealId === undefined) {
    db.prepare('DELETE FROM meal_plan_entries WHERE user_id = ? AND week_start = ? AND day_index = ? AND slot = ?').run(
      userId,
      weekStart,
      dayIndex,
      slot
    );
    return res.json({ entry: null });
  }
  const savedMealId = parseId(body.savedMealId, 'saved meal');
  const meal = db.prepare('SELECT * FROM saved_meals WHERE id = ? AND user_id = ?').get(savedMealId, userId);
  if (!meal) throw new HttpError(404, 'Saved meal not found.');
  const now = nowIso();
  db.prepare(
    `INSERT INTO meal_plan_entries (user_id, week_start, day_index, slot, saved_meal_id, name, quantity, calories, protein, carbs, fats, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, week_start, day_index, slot) DO UPDATE SET
       saved_meal_id = excluded.saved_meal_id, name = excluded.name, quantity = excluded.quantity,
       calories = excluded.calories, protein = excluded.protein, carbs = excluded.carbs, fats = excluded.fats,
       updated_at = excluded.updated_at`
  ).run(
    userId,
    weekStart,
    dayIndex,
    slot,
    savedMealId,
    meal.name,
    meal.quantity || '',
    meal.calories,
    meal.protein,
    meal.carbs,
    meal.fats,
    now,
    now
  );
  res.json({ entry: loadMealPlanEntry(userId, weekStart, dayIndex, slot) });
});

app.delete('/api/meal-plan/entries/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'meal plan entry');
  const existing = db.prepare('SELECT id FROM meal_plan_entries WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Meal plan entry not found.');
  db.prepare('DELETE FROM meal_plan_entries WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ ok: true, id });
});

app.post('/api/meal-plan/entries/:id/log', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'meal plan entry');
  const date = requireDate(req.body?.date ?? todayKey());
  const entry = db.prepare('SELECT * FROM meal_plan_entries WHERE id = ? AND user_id = ?').get(id, userId);
  if (!entry) throw new HttpError(404, 'Meal plan entry not found.');
  const now = nowIso();
  const source = entry.saved_meal_id === null || entry.saved_meal_id === undefined ? 'manual' : 'saved';
  const result = db
    .prepare(
      `INSERT INTO food_entries (user_id, date, name, quantity, calories, protein, carbs, fats, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(userId, date, entry.name, entry.quantity || '', entry.calories, entry.protein, entry.carbs, entry.fats, source, now, now);
  const row = db
    .prepare('SELECT * FROM food_entries WHERE id = ? AND user_id = ?')
    .get(Number(result.lastInsertRowid), userId);
  res.status(201).json({ day: buildDay(userId, date), entry: foodFromRow(row) });
});

/* ---------------------------- Companion ---------------------------- */

app.get('/api/companion', (req, res) => {
  res.json({ companion: getCompanion(req.user.id) });
});

app.post('/api/companion/check-reward', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.body?.date);
  const before = buildDay(userId, date);
  const component = (key) => before.progress.components.find((item) => item.key === key);
  const ready =
    before.habits.length > 0 &&
    before.habits.every((habit) => habit.done) &&
    Boolean(component('water')?.active && component('water')?.met) &&
    Boolean(component('reading')?.active && component('reading')?.met);

  if (!ready || before.companion.rewardedDates.includes(date)) {
    return res.json({ day: before, awarded: false, reward: REWARD });
  }

  const awarded = transaction(() => {
    const inserted = db
      .prepare(
        'INSERT OR IGNORE INTO companion_rewards (user_id, date, xp, coins, awarded_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(userId, date, REWARD.xp, REWARD.coins, nowIso());
    if (inserted.changes === 0) return false;
    db.prepare('UPDATE companion SET xp = xp + ?, coins = coins + ?, updated_at = ? WHERE user_id = ?').run(
      REWARD.xp,
      REWARD.coins,
      nowIso(),
      userId
    );
    return true;
  });

  res.json({ day: buildDay(userId, date), awarded, reward: REWARD });
});

app.post('/api/companion/switch', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.body?.date);
  const type = req.body?.type;
  if (type !== 'shiba' && type !== 'chick') throw new HttpError(400, 'Companion must be a shiba or a chick.');
  db.prepare('UPDATE settings SET companion_type = ?, updated_at = ? WHERE user_id = ?').run(type, nowIso(), userId);
  res.json({ day: buildDay(userId, date) });
});

app.post('/api/companion/buy', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.body?.date);
  const item = findItem(req.body?.itemId);
  if (!item) throw new HttpError(404, 'That item does not exist.');
  const companion = getCompanion(userId);
  if (companion.unlocked.includes(item.id)) throw new HttpError(409, 'That item is already unlocked.');
  if (companion.coins < item.cost) throw new HttpError(400, 'Not enough coins yet. Keep going!');

  transaction(() => {
    const now = nowIso();
    const result = db
      .prepare('UPDATE companion SET coins = coins - ?, updated_at = ? WHERE user_id = ? AND coins >= ?')
      .run(item.cost, now, userId, item.cost);
    if (result.changes !== 1) throw new HttpError(400, 'Not enough coins yet. Keep going!');
    db.prepare('INSERT INTO companion_unlocks (user_id, item_id, unlocked_at) VALUES (?, ?, ?)').run(
      userId,
      item.id,
      now
    );
    if (item.category === 'outfit') {
      db.prepare('UPDATE companion SET outfit = ? WHERE user_id = ?').run(item.id, userId);
    } else if (item.category === 'haircut') {
      db.prepare('UPDATE companion SET haircut = ? WHERE user_id = ?').run(item.id, userId);
    } else {
      db.prepare('UPDATE companion SET last_meal = ? WHERE user_id = ?').run(item.id, userId);
    }
  });

  res.json({ day: buildDay(userId, date) });
});

app.post('/api/companion/equip', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.body?.date);
  const slot = req.body?.slot;
  const itemId = req.body?.itemId ?? null;
  if (slot !== 'outfit' && slot !== 'haircut') throw new HttpError(400, 'You can only equip outfits and haircuts.');
  if (itemId !== null) {
    const item = findItem(itemId);
    if (!item || item.category !== slot) throw new HttpError(400, 'That item cannot go in this slot.');
    const owned = db
      .prepare('SELECT 1 AS ok FROM companion_unlocks WHERE user_id = ? AND item_id = ?')
      .get(userId, itemId);
    if (!owned) throw new HttpError(400, 'Unlock that item before wearing it.');
  }
  const column = slot === 'outfit' ? 'outfit' : 'haircut';
  db.prepare(`UPDATE companion SET ${column} = ?, updated_at = ? WHERE user_id = ?`).run(itemId, nowIso(), userId);
  res.json({ day: buildDay(userId, date) });
});

app.post('/api/companion/feed', (req, res) => {
  const userId = req.user.id;
  const date = requireDate(req.body?.date);
  const item = findItem(req.body?.itemId);
  if (!item || item.category !== 'meal') throw new HttpError(400, 'Choose a meal to feed your companion.');
  const owned = db
    .prepare('SELECT 1 AS ok FROM companion_unlocks WHERE user_id = ? AND item_id = ?')
    .get(userId, item.id);
  if (!owned) throw new HttpError(400, 'Unlock that meal before feeding it.');
  db.prepare('UPDATE companion SET last_meal = ?, updated_at = ? WHERE user_id = ?').run(item.id, nowIso(), userId);
  res.json({ day: buildDay(userId, date) });
});

/* ------------------------------ Stats ------------------------------ */

app.get('/api/stats', (req, res) => {
  const end = requireDate(req.query.end, 'end date');
  const days = Number(req.query.days);
  if (![7, 14, 30].includes(days)) throw new HttpError(400, 'Range must be 7, 14 or 30 days.');
  res.json(buildStats(req.user.id, end, days));
});

app.get('/api/analytics', (req, res) => {
  const end = requireDate(req.query.end, 'end date');
  res.json(buildAnalytics(req.user.id, end));
});

app.get('/api/weekly-wrap', (req, res) => {
  const start = req.query.start === undefined ? todayKey() : requireDate(req.query.start, 'week start');
  res.json({ wrap: buildWeeklyWrap(req.user.id, start) });
});

app.post('/api/weekly-wrap/analysis', async (req, res, next) => {
  try {
    const start = req.body?.start === undefined ? todayKey() : requireDate(req.body.start, 'week start');
    const analysis = await buildWeeklyAnalysis(req.user.id, start);
    res.json({ analysis });
  } catch (error) {
    next(error);
  }
});

/* ---------------------------- Time capsules ------------------------------ */

const MAX_CAPSULES = 50;
const MAX_CAPSULE_CHARS = 5000;

function buildCapsuleSnapshot(userId, date) {
  const day = buildDay(userId, date);
  return {
    date,
    progressPercent: day.progress.percent,
    studyMinutes: day.study.minutes,
    sleepHours: day.sleep.hours,
    screenMin: day.screen.actualMin,
    waterMl: day.water.actualMl,
    habitsDone: day.habits.filter((habit) => habit.done).length,
    habitsTotal: day.habits.length,
    workoutDone: day.workout.session.doneCount,
    workoutTotal: day.workout.totalExercises,
    workoutName: day.workout.plan.name || '',
    calories: Math.round(day.nutrition.calories),
    protein: Math.round(day.nutrition.protein * 10) / 10,
    companionLevel: day.companion.level,
  };
}

function capsuleFromRow(row) {
  const unlocked = row.unlock_date <= todayKey();
  let snapshot = null;
  if (unlocked) {
    try {
      snapshot = JSON.parse(row.snapshot || '{}');
    } catch {
      snapshot = {};
    }
  }
  return {
    id: row.id,
    title: row.title || '',
    unlockDate: row.unlock_date,
    writtenDate: row.written_date,
    createdAt: row.created_at,
    unlocked,
    body: unlocked ? row.body : '',
    snapshot,
  };
}

app.get('/api/capsules', (req, res) => {
  const rows = db.prepare('SELECT * FROM time_capsules WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json({ capsules: rows.map(capsuleFromRow), today: todayKey() });
});

app.post('/api/capsules', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const titleInput = body.title === undefined || body.title === null ? '' : body.title;
  if (typeof titleInput !== 'string') throw new HttpError(400, 'Capsule title must be text.');
  const title = titleInput.replace(/\s+/g, ' ').trim();
  if (title.length > 80) throw new HttpError(400, 'Capsule title must be 80 characters or fewer.');
  const content = requireString(body.body, 'Letter', { min: 1, max: MAX_CAPSULE_CHARS });
  const unlockDate = requireDate(body.unlockDate, 'unlock date');
  const today = todayKey();
  if (unlockDate < today) throw new HttpError(400, 'Unlock date must be today or later.');
  const count = db.prepare('SELECT COUNT(*) AS count FROM time_capsules WHERE user_id = ?').get(userId).count;
  if (count >= MAX_CAPSULES) throw new HttpError(400, `You can keep up to ${MAX_CAPSULES} time capsules.`);
  const snapshot = buildCapsuleSnapshot(userId, today);
  const info = db
    .prepare(
      `INSERT INTO time_capsules (user_id, title, body, unlock_date, written_date, snapshot, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(userId, title, content, unlockDate, today, JSON.stringify(snapshot), nowIso());
  const row = db
    .prepare('SELECT * FROM time_capsules WHERE id = ? AND user_id = ?')
    .get(Number(info.lastInsertRowid), userId);
  res.status(201).json({ capsule: capsuleFromRow(row) });
});

app.delete('/api/capsules/:id', (req, res) => {
  const userId = req.user.id;
  const id = parseId(req.params.id, 'capsule');
  const existing = db.prepare('SELECT id FROM time_capsules WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) throw new HttpError(404, 'Time capsule not found.');
  db.prepare('DELETE FROM time_capsules WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ ok: true, id });
});

/* ----------------------------- Milestone --------------------------------- */

app.get('/api/milestone', (req, res) => {
  const row = db.prepare('SELECT name, target_date FROM milestones WHERE user_id = ?').get(req.user.id);
  res.json({ milestone: row ? { name: row.name, targetDate: row.target_date } : null });
});

app.put('/api/milestone', (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  if (body.name === null && body.targetDate === null) {
    db.prepare('DELETE FROM milestones WHERE user_id = ?').run(userId);
    return res.json({ milestone: null });
  }
  const name = requireString(body.name, 'Milestone name', { max: 60 });
  const targetDate = requireDate(body.targetDate, 'milestone date');
  db.prepare(
    `INSERT INTO milestones (user_id, name, target_date, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET name = excluded.name, target_date = excluded.target_date, updated_at = excluded.updated_at`
  ).run(userId, name, targetDate, nowIso());
  res.json({ milestone: { name, targetDate } });
});

/* ------------------------------ Daily quote ------------------------------ */

app.get('/api/quotes/current', (req, res) => {
  res.json({ quote: getDailyQuote(req.user.id) });
});

app.post('/api/quotes/next', (req, res) => {
  res.json({ quote: nextQuote(req.user.id) });
});

app.post('/api/quotes/ai', async (req, res, next) => {
  try {
    if (!aiConfigured()) {
      throw new HttpError(503, 'AI is not connected yet. Use the refresh icon for the next quote.');
    }
    let text = null;
    try {
      text = await generateAiQuote();
    } catch {
      text = null;
    }
    if (!text) {
      throw new HttpError(
        502,
        'The AI could not write a quote right now. Try again, or use the refresh icon for the next quote.'
      );
    }
    res.json({ quote: saveAiQuote(req.user.id, text) });
  } catch (error) {
    next(error);
  }
});

function safeJsonArray(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

app.get('/api/export', (req, res) => {
  const userId = req.user.id;
  const notesRow = db
    .prepare('SELECT content, updated_at FROM planning_notes WHERE user_id = ?')
    .get(userId);
  const companion = getCompanion(userId);
  res.json({
    app: 'Cindell',
    exportedAt: nowIso(),
    user: { id: req.user.id, username: req.user.username, email: req.user.email },
    settings: getSettings(userId),
    habits: db
      .prepare('SELECT id, name, created_date AS createdDate, created_at AS createdAt FROM habits WHERE user_id = ? ORDER BY id ASC')
      .all(userId),
    habitLogs: db
      .prepare(
        `SELECT l.habit_id AS habitId, l.date, l.done FROM habit_logs l
         JOIN habits h ON h.id = l.habit_id WHERE h.user_id = ? ORDER BY l.date ASC, l.habit_id ASC`
      )
      .all(userId)
      .map((row) => ({ habitId: row.habitId, date: row.date, done: Number(row.done) === 1 })),
    dayLogs: db
      .prepare(
        `SELECT date, water_ml AS waterMl, reading_pages AS readingPages, sleep_hours AS sleepHours,
                screen_actual_min AS screenActualMin, nutrition_meals AS nutritionMeals, rest_day AS restDay,
                completed_exercise_ids AS completedExerciseIds, updated_at AS updatedAt
         FROM day_logs WHERE user_id = ? ORDER BY date ASC`
      )
      .all(userId)
      .map((row) => ({
        ...row,
        restDay: Number(row.restDay) === 1,
        completedExerciseIds: safeJsonArray(row.completedExerciseIds),
      })),
    studySubjects: db
      .prepare('SELECT id, name, color, created_at AS createdAt FROM study_subjects WHERE user_id = ? ORDER BY id ASC')
      .all(userId),
    studySessions: db
      .prepare(
        `SELECT id, date, minutes, label, subject_id AS subjectId, subject_name AS subjectName,
                subject_color AS subjectColor, mode, created_at AS createdAt
         FROM study_sessions WHERE user_id = ? ORDER BY date ASC, id ASC`
      )
      .all(userId),
    calendarEvents: db
      .prepare('SELECT id, date, title, kind, created_at AS createdAt FROM calendar_events WHERE user_id = ? ORDER BY date ASC, id ASC')
      .all(userId),
    planningTasks: db
      .prepare(
        `SELECT t.id, t.plan_date AS date, t.title, t.position, t.done, t.series_id AS seriesId,
                s.days AS repeatDays, t.created_at AS createdAt
         FROM planning_tasks t LEFT JOIN task_series s ON s.id = t.series_id
         WHERE t.user_id = ? AND t.hidden = 0 ORDER BY t.plan_date ASC, t.position ASC, t.id ASC`
      )
      .all(userId)
      .map((row) => ({
        ...row,
        done: Number(row.done) === 1,
        repeatDays: row.seriesId === null ? [] : parseRepeatDays(row.repeatDays),
      })),
    taskSeries: db
      .prepare('SELECT id, title, days, start_date AS startDate, created_at AS createdAt FROM task_series WHERE user_id = ? ORDER BY id ASC')
      .all(userId)
      .map((row) => ({ ...row, days: parseRepeatDays(row.days) })),
    weeklyWins: db
      .prepare('SELECT week_start AS weekStart, position, title, done FROM weekly_wins WHERE user_id = ? ORDER BY week_start ASC, position ASC')
      .all(userId)
      .map((row) => ({ ...row, done: Number(row.done) === 1 })),
    dayCheckins: db
      .prepare('SELECT date, mood, note, updated_at AS updatedAt FROM day_checkins WHERE user_id = ? ORDER BY date ASC')
      .all(userId),
    planningBlocks: db
      .prepare(
        `SELECT id, date, title, start_time AS startTime, end_time AS endTime, category, notes
         FROM planning_blocks WHERE user_id = ? ORDER BY date ASC, start_time ASC, id ASC`
      )
      .all(userId),
    planningNotes: { content: notesRow?.content ?? '', updatedAt: notesRow?.updated_at ?? null },
    foodEntries: db
      .prepare(
        `SELECT id, date, name, quantity, calories, protein, carbs, fats, source, created_at AS createdAt
         FROM food_entries WHERE user_id = ? ORDER BY date ASC, id ASC`
      )
      .all(userId),
    savedMeals: db
      .prepare(
        `SELECT id, name, quantity, calories, protein, carbs, fats, created_at AS createdAt
         FROM saved_meals WHERE user_id = ? ORDER BY id ASC`
      )
      .all(userId),
    goals: listGoals(userId),
    visionPins: db
      .prepare('SELECT id, kind, text, image_url AS imageUrl, created_at AS createdAt FROM vision_pins WHERE user_id = ? ORDER BY id ASC')
      .all(userId),
    mealPlanEntries: db
      .prepare(
        `SELECT id, week_start AS weekStart, day_index AS dayIndex, slot, saved_meal_id AS savedMealId, name, quantity,
                calories, protein, carbs, fats
         FROM meal_plan_entries WHERE user_id = ? ORDER BY week_start ASC, day_index ASC, slot ASC`
      )
      .all(userId),
    studyReflections: db
      .prepare(
        `SELECT id, session_id AS sessionId, date, subject_name AS subjectName, minutes, mode, focus, productivity,
                distractors, helpers, note, created_at AS createdAt
         FROM study_reflections WHERE user_id = ? ORDER BY date ASC, id ASC`
      )
      .all(userId)
      .map((row) => {
        const safeList = (raw) => {
          try {
            const parsed = JSON.parse(raw || '[]');
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        };
        return { ...row, distractors: safeList(row.distractors), helpers: safeList(row.helpers) };
      }),
    timeCapsules: db
      .prepare(
        `SELECT id, title, body, unlock_date AS unlockDate, written_date AS writtenDate, snapshot, created_at AS createdAt
         FROM time_capsules WHERE user_id = ? ORDER BY id ASC`
      )
      .all(userId)
      .map((row) => {
        let parsed = {};
        try {
          parsed = JSON.parse(row.snapshot || '{}');
        } catch {
          parsed = {};
        }
        return { ...row, snapshot: parsed };
      }),
    milestone: (() => {
      const row = db.prepare('SELECT name, target_date AS targetDate, updated_at AS updatedAt FROM milestones WHERE user_id = ?').get(userId);
      return row || null;
    })(),
    workoutPlans: db
      .prepare('SELECT weekday, split_name AS splitName, exercises, updated_at AS updatedAt FROM workout_plans WHERE user_id = ? ORDER BY weekday ASC')
      .all(userId)
      .map((row) => ({ ...row, exercises: safeJsonArray(row.exercises) })),
    workoutSessions: db
      .prepare(
        `SELECT date, split_name AS splitName, exercises, completed, skipped, updated_at AS updatedAt
         FROM workout_sessions WHERE user_id = ? ORDER BY date ASC`
      )
      .all(userId)
      .map((row) => ({
        ...row,
        exercises: safeJsonArray(row.exercises),
        completed: Number(row.completed) === 1,
        skipped: Number(row.skipped) === 1,
      })),
    companion: {
      type: companion.type,
      xp: companion.xp,
      coins: companion.coins,
      level: companion.level,
      outfit: companion.outfit,
      haircut: companion.haircut,
      lastMeal: companion.lastMeal,
      unlocks: db
        .prepare('SELECT item_id AS itemId, unlocked_at AS unlockedAt FROM companion_unlocks WHERE user_id = ? ORDER BY unlocked_at ASC')
        .all(userId),
      rewards: db
        .prepare('SELECT date, xp, coins, awarded_at AS awardedAt FROM companion_rewards WHERE user_id = ? ORDER BY date ASC')
        .all(userId),
    },
  });
});

/* --------------------------- API fallbacks ------------------------- */

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

/* --------------------------- Static app ---------------------------- */

const distDir = join(__dirname, '..', 'dist');
if (existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      index: false,
      setHeaders(res, filePath) {
        if (
          filePath.endsWith('sw.js') ||
          filePath.endsWith('manifest.json') ||
          filePath.endsWith('manifest.webmanifest') ||
          filePath.endsWith('index.html')
        ) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.includes(`${join(distDir, 'assets')}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(join(distDir, 'index.html'));
  });
}

/* --------------------------- Error handler ------------------------- */

app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large.' });
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on the server.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Cindell server listening on http://0.0.0.0:${PORT}`);
});
