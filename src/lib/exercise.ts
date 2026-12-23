import type { ExerciseTracking } from '../types';

// Names that read as cardio or timed work. The user can always switch any
// exercise between Strength and Cardio, and that stored choice wins.
const CARDIO_TOKENS = new Set([
  'run',
  'running',
  'jog',
  'jogging',
  'sprint',
  'sprints',
  'sprinting',
  'rowing',
  'cycling',
  'cycle',
  'bike',
  'biking',
  'spin',
  'swimming',
  'swim',
  'walking',
  'walk',
  'plank',
  'planks',
  'elliptical',
  'treadmill',
  'hiking',
  'hike',
  'skipping',
  'cardio',
  'aerobics',
  'stairmaster',
]);
const CARDIO_PHRASES = [
  'jump rope',
  'stair climber',
  'stair master',
  'assault bike',
  'air bike',
  'rowing machine',
  'exercise bike',
];
const STRENGTH_HINTS = new Set([
  'lunge',
  'lunges',
  'squat',
  'squats',
  'press',
  'curl',
  'curls',
  'extension',
  'extensions',
  'raise',
  'raises',
  'fly',
  'flyes',
  'deadlift',
  'deadlifts',
  'bench',
  'pushup',
  'pushups',
  'pullup',
  'pullups',
]);

export function isCardioExerciseName(name: string): boolean {
  const clean = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return false;
  const tokens = clean.split(/[^a-z]+/).filter(Boolean);
  if (tokens.some((token) => STRENGTH_HINTS.has(token))) return false;
  if (CARDIO_PHRASES.some((phrase) => clean.includes(phrase))) return true;
  return tokens.some((token) => CARDIO_TOKENS.has(token));
}

export function resolveTracking(tracking: ExerciseTracking | undefined, name: string): ExerciseTracking {
  if (tracking === 'cardio' || tracking === 'strength') return tracking;
  return isCardioExerciseName(name) ? 'cardio' : 'strength';
}

export function isCardioSplitName(name: string): boolean {
  return /cardio/i.test(name);
}

export function formatCardioTarget(distance?: string, duration?: string): string {
  const parts = [distance?.trim(), duration?.trim()].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(' · ') : 'Cardio';
}
