import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || join(__dirname, '..', 'data');
mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.DB_PATH || join(dataDir, 'cadence.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    water_unit TEXT,
    water_goal REAL,
    glass_ml REAL NOT NULL DEFAULT 250,
    reading_goal INTEGER,
    screen_goal_min INTEGER,
    study_target_min INTEGER,
    nutrition_goal INTEGER,
    calorie_goal INTEGER,
    protein_goal INTEGER,
    carbs_goal INTEGER,
    fats_goal INTEGER,
    fitness_start_date TEXT,
    companion_type TEXT NOT NULL DEFAULT 'shiba',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_date TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_habits_user ON habits(user_id);

  CREATE TABLE IF NOT EXISTS habit_logs (
    habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (habit_id, date)
  );

  CREATE TABLE IF NOT EXISTS day_logs (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    water_ml REAL NOT NULL DEFAULT 0,
    reading_pages INTEGER NOT NULL DEFAULT 0,
    sleep_hours REAL,
    screen_actual_min INTEGER,
    nutrition_meals INTEGER NOT NULL DEFAULT 0,
    rest_day INTEGER NOT NULL DEFAULT 0,
    completed_exercise_ids TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, date)
  );

  CREATE TABLE IF NOT EXISTS study_subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'sage',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_subjects_user ON study_subjects(user_id);

  CREATE TABLE IF NOT EXISTS study_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    minutes INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    subject_id INTEGER,
    subject_name TEXT NOT NULL DEFAULT '',
    subject_color TEXT NOT NULL DEFAULT '',
    mode TEXT NOT NULL DEFAULT 'manual',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_study_user_date ON study_sessions(user_id, date);

  CREATE TABLE IF NOT EXISTS calendar_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    title TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'event',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_events_user_date ON calendar_events(user_id, date);

  CREATE TABLE IF NOT EXISTS planning_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_date TEXT NOT NULL,
    title TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON planning_tasks(user_id, plan_date);

  CREATE TABLE IF NOT EXISTS planning_blocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    title TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    category TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_blocks_user_date ON planning_blocks(user_id, date);

  CREATE TABLE IF NOT EXISTS workout_plans (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    weekday INTEGER NOT NULL,
    split_name TEXT NOT NULL DEFAULT '',
    exercises TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, weekday)
  );

  CREATE TABLE IF NOT EXISTS workout_sessions (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    split_name TEXT NOT NULL DEFAULT '',
    exercises TEXT NOT NULL DEFAULT '[]',
    completed INTEGER NOT NULL DEFAULT 0,
    skipped INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, date)
  );

  CREATE TABLE IF NOT EXISTS food_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    name TEXT NOT NULL,
    quantity TEXT NOT NULL DEFAULT '',
    calories REAL NOT NULL DEFAULT 0,
    protein REAL NOT NULL DEFAULT 0,
    carbs REAL NOT NULL DEFAULT 0,
    fats REAL NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'manual',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_food_user_date ON food_entries(user_id, date);

  CREATE TABLE IF NOT EXISTS companion (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    xp INTEGER NOT NULL DEFAULT 0,
    coins INTEGER NOT NULL DEFAULT 0,
    outfit TEXT,
    haircut TEXT,
    last_meal TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS companion_rewards (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    xp INTEGER NOT NULL,
    coins INTEGER NOT NULL,
    awarded_at TEXT NOT NULL,
    PRIMARY KEY (user_id, date)
  );

  CREATE TABLE IF NOT EXISTS companion_unlocks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    unlocked_at TEXT NOT NULL,
    PRIMARY KEY (user_id, item_id)
  );

  CREATE TABLE IF NOT EXISTS planning_notes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_meals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    quantity TEXT NOT NULL DEFAULT '',
    calories REAL NOT NULL DEFAULT 0,
    protein REAL NOT NULL DEFAULT 0,
    carbs REAL NOT NULL DEFAULT 0,
    fats REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_saved_meals_user ON saved_meals(user_id);

  CREATE TABLE IF NOT EXISTS study_reflections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id INTEGER,
    date TEXT NOT NULL,
    subject_name TEXT NOT NULL DEFAULT '',
    minutes INTEGER NOT NULL DEFAULT 0,
    mode TEXT NOT NULL DEFAULT 'countdown',
    focus INTEGER NOT NULL,
    productivity INTEGER NOT NULL,
    distractors TEXT NOT NULL DEFAULT '[]',
    helpers TEXT NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_reflections_user_date ON study_reflections(user_id, date);

  CREATE TABLE IF NOT EXISTS time_capsules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    unlock_date TEXT NOT NULL,
    written_date TEXT NOT NULL,
    snapshot TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_capsules_user ON time_capsules(user_id, unlock_date);

  CREATE TABLE IF NOT EXISTS milestones (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    target_date TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS quote_seen (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    quote_key TEXT NOT NULL,
    seen_at TEXT NOT NULL,
    PRIMARY KEY (user_id, quote_key)
  );
  CREATE INDEX IF NOT EXISTS idx_quote_seen_user ON quote_seen(user_id);

  CREATE TABLE IF NOT EXISTS daily_quotes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    quote_key TEXT NOT NULL,
    quote_text TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'library',
    updated_at TEXT NOT NULL
  );
`);

// Add newer study-session columns to databases created before they existed.
function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn('study_sessions', 'subject_id', 'INTEGER');
ensureColumn('study_sessions', 'subject_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('study_sessions', 'subject_color', "TEXT NOT NULL DEFAULT ''");
ensureColumn('study_sessions', 'mode', "TEXT NOT NULL DEFAULT 'manual'");
ensureColumn('settings', 'calorie_goal', 'INTEGER');
ensureColumn('settings', 'protein_goal', 'INTEGER');
ensureColumn('settings', 'carbs_goal', 'INTEGER');
ensureColumn('settings', 'fats_goal', 'INTEGER');
ensureColumn('settings', 'fitness_start_date', 'TEXT');

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [salt, hex] = String(stored).split(':');
    if (!salt || !hex) return false;
    const expected = Buffer.from(hex, 'hex');
    const actual = scryptSync(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

// Seed the two fixed profiles once. No tasks, habits, workouts, blocks or logs are seeded.
const findUser = db.prepare('SELECT id FROM users WHERE username = ?');
const insertUser = db.prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)');
const ensureSettings = db.prepare('INSERT OR IGNORE INTO settings (user_id, updated_at) VALUES (?, ?)');
const ensureCompanion = db.prepare('INSERT OR IGNORE INTO companion (user_id, updated_at) VALUES (?, ?)');

// The original znj / snj profiles become Zoya / Sehar. The user id stays the same,
// so every habit, log, block and companion unlock stays with the same person.
const PROFILE_RENAMES = [
  { from: 'znj', to: 'Zoya' },
  { from: 'snj', to: 'Sehar' },
];

db.exec('BEGIN');
try {
  for (const { from, to } of PROFILE_RENAMES) {
    const legacy = findUser.get(from);
    const existing = findUser.get(to);
    if (legacy && !existing) {
      db.prepare('UPDATE users SET username = ?, password_hash = ? WHERE id = ?').run(
        to,
        hashPassword(to),
        legacy.id
      );
    }
  }
  for (const username of ['Zoya', 'Sehar']) {
    let user = findUser.get(username);
    if (!user) {
      insertUser.run(username, hashPassword(username), new Date().toISOString());
      user = findUser.get(username);
    }
    ensureSettings.run(user.id, new Date().toISOString());
    ensureCompanion.run(user.id, new Date().toISOString());
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}

export function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
