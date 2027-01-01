/*
 * Data and timeline for the single-screen Auto-Showcase (20-second Reel).
 *
 * This file is pure data: no API calls, no persistence, no real records.
 * App.tsx schedules SHOWCASE_TIMELINE with timers and renders ShowcaseView.
 * The showcase starts at 42%, climbs to 100% by 13.4s, holds the finished
 * dashboard through 20.0s, then exits Demo Mode and restores the real workspace.
 */

export const SHOWCASE_DURATION_MS = 20000;
export const SHOWCASE_ANIM_MS = 900;
/** Single source for the Reel curve used by both JS number rolls and CSS transitions. */
export const SHOWCASE_EASE_POINTS = [0.22, 1, 0.36, 1] as const;
export const SHOWCASE_EASE_CSS = `cubic-bezier(${SHOWCASE_EASE_POINTS.join(', ')})`;

export type ShowcaseHabitId = 'deep-work' | 'doomscroll' | 'reading';
export type ShowcaseTaskId = 'biology' | 'upper-body';

export interface ShowcaseHabit {
  id: ShowcaseHabitId;
  label: string;
  streak: number;
  done: boolean;
}

export interface ShowcaseTask {
  id: ShowcaseTaskId;
  label: string;
  done: boolean;
}

export interface ShowcaseState {
  percent: number;
  habits: ShowcaseHabit[];
  tasks: ShowcaseTask[];
  focusMin: number;
  focusTargetMin: number;
  waterL: number;
  waterGoalL: number;
  screenMin: number;
  screenLimitMin: number;
  companionLevel: number;
  companionProgress: number;
  consistency: number;
  studyHours: number;
  heatLit: boolean;
  celebrate: boolean;
}

/*
 * 8 weeks x 7 days. Each inner array is one week column (Monday to Sunday).
 * The last cell is today, which ShowcaseView renders separately as the lit square.
 */
const HEAT_WEEKS: readonly (readonly number[])[] = [
  [2, 3, 4, 3, 4, 2, 1],
  [1, 2, 3, 4, 3, 2, 0],
  [3, 4, 4, 3, 4, 3, 2],
  [2, 3, 3, 4, 4, 2, 1],
  [3, 4, 4, 4, 3, 2, 1],
  [2, 3, 4, 4, 4, 3, 2],
  [3, 4, 3, 4, 4, 3, 1],
  [2, 3, 4, 4, 4, 3, 2],
];

export const SHOWCASE_HEAT_WEEKS = HEAT_WEEKS.length;
/** The 55 past days of the grid. Today is the extra, separately rendered cell. */
export const SHOWCASE_HEAT_PAST: readonly number[] = HEAT_WEEKS.flat().slice(0, -1);

export function createShowcaseState(): ShowcaseState {
  return {
    percent: 42,
    habits: [
      { id: 'deep-work', label: 'Deep Work 90m', streak: 14, done: false },
      { id: 'doomscroll', label: 'Zero Doomscroll', streak: 9, done: false },
      { id: 'reading', label: 'Read 20 Pages', streak: 21, done: false },
    ],
    tasks: [
      { id: 'biology', label: 'Complete Biology Past Paper', done: false },
      { id: 'upper-body', label: 'Upper Body Training', done: false },
    ],
    focusMin: 45,
    focusTargetMin: 120,
    waterL: 1,
    waterGoalL: 2.5,
    screenMin: 48,
    screenLimitMin: 90,
    companionLevel: 6,
    companionProgress: 0.8,
    consistency: 76,
    studyHours: 14.5,
    heatLit: false,
    celebrate: false,
  };
}

export type ShowcaseAction =
  | { type: 'tickHabit'; id: ShowcaseHabitId }
  | { type: 'tickTask'; id: ShowcaseTaskId }
  | { type: 'setPercent'; value: number }
  | { type: 'setFocus'; minutes: number }
  | { type: 'setWater'; liters: number }
  | { type: 'setStudyHours'; hours: number }
  | { type: 'setConsistency'; value: number }
  | { type: 'levelUpCompanion'; level: number; progress: number }
  | { type: 'lightHeat' }
  | { type: 'celebrate' };

export function applyShowcaseAction(state: ShowcaseState, action: ShowcaseAction): ShowcaseState {
  switch (action.type) {
    case 'tickHabit':
      return {
        ...state,
        habits: state.habits.map((habit) =>
          habit.id === action.id && !habit.done ? { ...habit, done: true, streak: habit.streak + 1 } : habit
        ),
      };
    case 'tickTask':
      return {
        ...state,
        tasks: state.tasks.map((task) => (task.id === action.id && !task.done ? { ...task, done: true } : task)),
      };
    case 'setPercent':
      return { ...state, percent: action.value };
    case 'setFocus':
      return { ...state, focusMin: action.minutes };
    case 'setWater':
      return { ...state, waterL: action.liters };
    case 'setStudyHours':
      return { ...state, studyHours: action.hours };
    case 'setConsistency':
      return { ...state, consistency: action.value };
    case 'levelUpCompanion':
      return { ...state, companionLevel: action.level, companionProgress: action.progress };
    case 'lightHeat':
      return { ...state, heatLit: true };
    case 'celebrate':
      return { ...state, celebrate: true };
    default:
      return state;
  }
}

export interface ShowcaseStep {
  at: number;
  action: ShowcaseAction;
}

/*
 * 0.0s–2.5s   Opening hold (42% ring, all habits and tasks open).
 * 2.5s–5.0s   Habit 1: Deep Work ticks, 14d -> 15d, ring 42% -> 54%.
 * 5.0s–7.5s   Task 1 + focus: Biology ticks, focus 45m -> 2h 00m,
 *             study 14.5h -> 16.5h, ring 54% -> 68%.
 * 7.5s–10.0s  Hydration: 1.00L -> 1.75L -> 2.50L, ring 68% -> 79%.
 * 10.0s–12.5s Habit 2 + workout: Zero Doomscroll 9d -> 10d, Upper Body
 *             Training ticks, ring 79% -> 90%.
 * 12.5s–15.5s Final habit: Read 20 Pages 21d -> 22d, ring 90% -> 100%,
 *             heat square lit, consistency 76% -> 88%, companion Level 7,
 *             then the sage-and-cream celebration pulse at 13.4s.
 * 15.5s–20.0s Clean ending hold on the finished 100% dashboard. App exits at 20.0s.
 */
export const SHOWCASE_TIMELINE: readonly ShowcaseStep[] = [
  { at: 2500, action: { type: 'tickHabit', id: 'deep-work' } },
  { at: 2500, action: { type: 'setPercent', value: 54 } },

  { at: 5000, action: { type: 'tickTask', id: 'biology' } },
  { at: 5000, action: { type: 'setFocus', minutes: 120 } },
  { at: 5000, action: { type: 'setStudyHours', hours: 16.5 } },
  { at: 5000, action: { type: 'setPercent', value: 68 } },

  { at: 7500, action: { type: 'setWater', liters: 1.75 } },
  { at: 8450, action: { type: 'setWater', liters: 2.5 } },
  { at: 8450, action: { type: 'setPercent', value: 79 } },

  { at: 10000, action: { type: 'tickHabit', id: 'doomscroll' } },
  { at: 10000, action: { type: 'tickTask', id: 'upper-body' } },
  { at: 10000, action: { type: 'setPercent', value: 90 } },

  { at: 12500, action: { type: 'tickHabit', id: 'reading' } },
  { at: 12500, action: { type: 'setPercent', value: 100 } },
  { at: 12500, action: { type: 'setConsistency', value: 88 } },
  { at: 12500, action: { type: 'levelUpCompanion', level: 7, progress: 1 } },
  { at: 12500, action: { type: 'lightHeat' } },
  { at: 13400, action: { type: 'celebrate' } },
];
