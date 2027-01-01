export type PageKey = 'overview' | 'planning' | 'study' | 'fitness' | 'goals' | 'stats';
export type Theme = 'obsidian' | 'paper' | 'slate';
export type PlanningCategory = 'deep' | 'study' | 'fitness' | 'personal' | 'break' | 'admin';

export type AccountStatus = 'trial' | 'active_subscriber' | 'founder_lifetime';

export interface User {
  id: number;
  username: string;
  email: string;
  accountStatus: AccountStatus;
  plan: string | null;
  foundingMember: boolean;
  hasFullAccess: boolean;
  trialStartDate: string;
  trialDaysLeft: number;
  foundingSpotsLeft: number;
  foundingSpotsTotal: number;
  stripeConfigured: boolean;
}

export interface BillingPlan {
  id: string;
  group: 'founding' | 'standard';
  name: string;
  amount: number;
  currency: string;
  priceLabel: string;
  periodLabel: string;
  detail: string;
}

export interface BillingPricing {
  currency: string;
  foundingOpen: boolean;
  foundingSpotsLeft: number;
  foundingSpotsTotal: number;
  founding: BillingPlan[];
  standard: BillingPlan[];
}

export interface BillingState {
  accountStatus: AccountStatus;
  isFounder: boolean;
  isSubscriber: boolean;
  foundingMember: boolean;
  plan: string | null;
  hasFullAccess: boolean;
  trialStartDate: string;
  trialDaysLeft: number;
  paidFoundersCount: number;
  foundingSpotsTotal: number;
  foundingSpotsLeft: number;
  foundingOpen: boolean;
  stripeConfigured: boolean;
  pricing: BillingPricing;
}

export interface PublicConfig {
  waitlistMode: boolean;
  waitlistUrl: string;
  pricing: BillingPricing;
}

export interface Settings {
  waterUnit: 'glasses' | 'ml' | null;
  waterGoal: number | null;
  glassMl: number;
  readingGoal: number | null;
  screenGoalMin: number | null;
  studyTargetMin: number | null;
  nutritionGoal: number | null;
  calorieGoal: number | null;
  proteinGoal: number | null;
  carbsGoal: number | null;
  fatsGoal: number | null;
  companionType: CompanionType;
}

export type ComponentKey =
  | 'tasks'
  | 'habits'
  | 'water'
  | 'reading'
  | 'sleep'
  | 'screen'
  | 'study'
  | 'workout'
  | 'nutrition';

export interface ProgressComponent {
  key: ComponentKey;
  label: string;
  active: boolean;
  value: number;
  met: boolean;
  detail: string;
}

export interface Progress {
  percent: number;
  completed: number;
  total: number;
  components: ProgressComponent[];
}

export interface Habit {
  id: number;
  name: string;
  createdDate: string;
  done: boolean;
  // Present in the in-memory Demo Mode sandbox only; normal records omit it.
  streak?: number;
}

export type StudyColor = 'sage' | 'sky' | 'amber' | 'violet' | 'slate' | 'clay';
export type StudySessionMode = 'countdown' | 'stopwatch' | 'manual';

export interface StudySubject {
  id: number;
  name: string;
  color: StudyColor;
  createdAt: string;
}

export interface StudySession {
  id: number;
  date: string;
  minutes: number;
  label: string;
  subjectId: number | null;
  subjectName: string;
  subjectColor: string;
  mode: StudySessionMode;
  createdAt: string;
}

export type CalendarEventKind = 'event' | 'deadline';

export interface CalendarEvent {
  id: number;
  date: string;
  title: string;
  kind: CalendarEventKind;
  createdAt?: string;
}

export interface PlanningTask {
  id: number;
  date: string;
  title: string;
  position: number;
  done: boolean;
  seriesId: number | null;
  repeatDays: number[];
}

export interface WeeklyWin {
  position: number;
  title: string;
  done: boolean;
}

export interface EveningCheckin {
  date: string;
  mood: number | null;
  note: string;
  updatedAt?: string | null;
}

export interface PlanningBlock {
  id: number;
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  category: PlanningCategory;
  notes: string;
}

export type ExerciseTracking = 'strength' | 'cardio';

export interface Exercise {
  id: string;
  name: string;
  tracking: ExerciseTracking;
  sets: number;
  reps: string;
  distance: string;
  duration: string;
}

export interface WorkoutPlan {
  weekday: number;
  name: string;
  exercises: Exercise[];
  updatedAt?: string | null;
}

export interface FoodEntry {
  id: number;
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  source: string;
}

export interface SavedMeal {
  id: number;
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  createdAt: string;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export interface MealPlanEntry {
  id: number;
  weekStart: string;
  dayIndex: number;
  slot: MealSlot;
  savedMealId: number | null;
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface NutritionEstimate {
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

export interface NutritionEstimateResponse {
  estimate: NutritionEstimate;
  items: Array<{ name: string; quantity: string; calories: number; protein: number; carbs: number; fats: number }>;
  totals: { calories: number; protein: number; carbs: number; fats: number };
  engine: 'ai' | 'builtin';
  model: string | null;
  notice: string | null;
}

export interface GoalMilestone {
  id: number;
  goalId: number;
  title: string;
  done: boolean;
  position: number;
}

export interface Goal {
  id: number;
  title: string;
  why: string;
  notes: string;
  position: number;
  milestones: GoalMilestone[];
  createdAt?: string;
  updatedAt?: string;
}

export type VisionPinKind = 'quote' | 'reminder' | 'image';

export interface VisionPin {
  id: number;
  kind: VisionPinKind;
  text: string;
  imageUrl: string;
  createdAt?: string;
}

export interface LastExerciseLog {
  date: string;
  weight: number | null;
  reps: string;
  distance: string;
  duration: string;
}

export interface NutritionGoals {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fats: number | null;
}

export interface WorkoutSessionExercise {
  id: string;
  planId: string | null;
  name: string;
  tracking: ExerciseTracking;
  targetSets: number;
  targetReps: string;
  targetDistance: string;
  targetDuration: string;
  weight: number | null;
  reps: string;
  distance: string;
  duration: string;
  done: boolean;
}

export interface WorkoutSession {
  splitName: string;
  exercises: WorkoutSessionExercise[];
  completed: boolean;
  skipped: boolean;
  hasLog: boolean;
  scheduled: boolean;
  planRest: boolean;
  rest: boolean;
  manualRest: boolean;
  total: number;
  doneCount: number;
}

export interface WorkoutConsistency {
  percent: number | null;
  completed: number;
  skipped: number;
  scheduled: number;
  pending: number;
  start: string | null;
  end: string;
}

export interface FitnessResponse {
  plan: WorkoutPlan[];
  consistency: WorkoutConsistency;
  lastLogs: Record<string, LastExerciseLog>;
  date: string;
}

export interface WeeklyWrap {
  start: string;
  end: string;
  isCurrent: boolean;
  consistency: { percent: number | null; daysLogged: number };
  study: {
    minutes: number;
    topSubject: { name: string; color: StudyColor; minutes: number } | null;
  };
  workout: { percent: number | null; completed: number; skipped: number; scheduled: number };
  sleep: { avgHours: number | null; days: number };
  screen: { avgMin: number | null; days: number };
  companion: { level: number; streak: number };
}

export interface WeeklyAnalysis {
  weekStart: string;
  weekEnd: string;
  generatedBy: 'ai' | 'builtin';
  model: string | null;
  headline: string;
  wins: string[];
  honest: string[];
  tips: string[];
  historyUsed: boolean;
  weeksWithData: number;
  checkinsUsed: number;
  notice: string | null;
}

export interface WeeklyAnalysisResponse {
  analysis: WeeklyAnalysis;
}

export interface StudyReflection {
  id: number;
  sessionId: number | null;
  date: string;
  subjectName: string;
  minutes: number;
  mode: StudySessionMode;
  focus: number;
  productivity: number;
  distractors: string[];
  helpers: string[];
  note: string;
  createdAt: string;
}

export interface TimeCapsuleSnapshot {
  date: string;
  progressPercent: number;
  studyMinutes: number;
  sleepHours: number | null;
  screenMin: number | null;
  waterMl: number;
  habitsDone: number;
  habitsTotal: number;
  workoutDone: number;
  workoutTotal: number;
  workoutName: string;
  calories: number;
  protein: number;
  companionLevel: number;
}

export interface TimeCapsule {
  id: number;
  title: string;
  unlockDate: string;
  writtenDate: string;
  createdAt: string;
  unlocked: boolean;
  body: string;
  snapshot: TimeCapsuleSnapshot | null;
}

export interface Milestone {
  name: string;
  targetDate: string;
}

export interface DailyQuote {
  text: string;
  source: 'library' | 'ai';
  date: string;
}

export interface SessionResponse {
  day: DayBundle;
  consistency: WorkoutConsistency;
}

export interface FoodEntryResponse {
  day: DayBundle;
  entry: FoodEntry;
}

export interface NutritionAiResponse {
  day: DayBundle;
  items: FoodEntry[];
  totals: { calories: number; protein: number; carbs: number; fats: number };
  engine: 'ai' | 'builtin';
  model: string | null;
  notice: string | null;
}

export interface ProgressionPoint {
  date: string;
  splitName: string;
  weight: number | null;
  reps: string;
  totalReps: number;
  volume: number | null;
}

export interface ProgressionResponse {
  exerciseNames: string[];
  name: string;
  points: ProgressionPoint[];
}

export type CompanionType = 'shiba' | 'chick';
export type CompanionCategory = 'meal' | 'outfit' | 'haircut';

export interface CompanionItem {
  id: string;
  category: CompanionCategory;
  tier: 'basic' | 'premium' | 'legendary';
  name: string;
  description: string;
  cost: number;
  icon: string;
}

export interface Companion {
  xp: number;
  coins: number;
  type: CompanionType;
  outfit: string | null;
  haircut: string | null;
  lastMeal: string | null;
  unlocked: string[];
  rewardedDates: string[];
  level: number;
  levelFloor: number;
  nextLevelXp: number;
  xpToNext: number;
  levelProgress: number;
  catalog: CompanionItem[];
  reward: { xp: number; coins: number };
}

export interface DayBundle {
  date: string;
  settings: Settings;
  habits: Habit[];
  water: { actualMl: number };
  reading: { pages: number };
  sleep: { hours: number | null };
  screen: { actualMin: number | null };
  nutrition: {
    meals: number;
    calories: number;
    protein: number;
    carbs: number;
    fats: number;
    entries: FoodEntry[];
    goals: NutritionGoals;
  };
  restDay: boolean;
  study: { targetMin: number | null; minutes: number; sessions: StudySession[] };
  workout: {
    weekday: number;
    plan: WorkoutPlan;
    session: WorkoutSession;
    completedExerciseIds: string[];
    checkedCount: number;
    totalExercises: number;
  };
  blocks: PlanningBlock[];
  tasks: PlanningTask[];
  checkin: EveningCheckin | null;
  progress: Progress;
  companion: Companion;
}

export interface DayResponse {
  day: DayBundle;
}

export interface DailyStat {
  date: string;
  percent: number;
  completed: number;
  total: number;
  components: Record<ComponentKey, { active: boolean; value: number; met: boolean }>;
  habitsDone: number;
  habitsTotal: number;
  waterMl: number;
  waterGoalMl: number | null;
  readingPages: number;
  readingGoal: number | null;
  sleepHours: number | null;
  screenMin: number | null;
  screenGoalMin: number | null;
  studyMinutes: number;
  studyTargetMin: number | null;
  nutritionMeals: number;
  nutritionGoal: number | null;
  restDay: boolean;
  workoutExercises: number;
  workoutChecked: number;
  workoutName: string;
  blocksCount: number;
  bonusClaimed: boolean;
  tasksDone: number;
  tasksTotal: number;
  mood: number | null;
}

export interface HabitStat {
  id: number;
  name: string;
  doneDays: number;
  eligibleDays: number;
}

export interface StatsResponse {
  start: string;
  end: string;
  days: number;
  daily: DailyStat[];
  habitStats: HabitStat[];
}

export interface HeatmapCell {
  date: string;
  percent: number | null;
  completed: number;
  total: number;
  hasData: boolean;
  future: boolean;
}

export interface HeatmapWeek {
  start: string;
  days: HeatmapCell[];
}

export interface SubjectBreakdown {
  key: string;
  name: string;
  color: StudyColor;
  minutes: number;
  sessions: number;
  percent: number;
}

export interface StudyWindow {
  start: string | null;
  end: string | null;
  totalMinutes: number;
  sessions: number;
  subjects: SubjectBreakdown[];
}

export interface TrendPoint {
  date: string;
  sleepHours: number | null;
  screenMin: number | null;
  screenGoalMin: number | null;
  waterMl: number;
  waterGoalMl: number | null;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  calorieGoal: number | null;
  proteinGoal: number | null;
  carbsGoal: number | null;
  fatsGoal: number | null;
  hasFood: boolean;
  studyMinutes: number;
}

export interface TrendWeekly {
  start: string;
  end: string;
  sleepAvg: number | null;
  sleepDays: number;
  screenAvg: number | null;
  screenDays: number;
  waterAvg: number | null;
  waterDays: number;
  caloriesAvg: number | null;
  calorieDays: number;
  proteinAvg: number | null;
  proteinDays: number;
}

export interface AnalyticsResponse {
  end: string;
  heatmap: {
    start: string;
    end: string;
    today: string;
    weeks: HeatmapWeek[];
    hasAnyData: boolean;
  };
  study: {
    week: StudyWindow;
    month: StudyWindow;
    allTime: StudyWindow;
  };
  trends: {
    start: string;
    end: string;
    points: TrendPoint[];
    weekly: TrendWeekly;
  };
  fitness: {
    consistency: WorkoutConsistency;
    exerciseNames: string[];
  };
}
