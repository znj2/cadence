export const SLEEP_TARGET_HOURS = 7.5;

export function trimNumber(value) {
  if (value === null || value === undefined) return '';
  const rounded = Math.round(Number(value) * 100) / 100;
  return String(rounded);
}

export function computeProgress(input) {
  const {
    habits,
    settings,
    waterMl,
    readingPages,
    sleepHours,
    screenActualMin,
    studyMinutes,
    restDay,
    workoutPlan,
    completedExerciseIds,
    nutritionMeals,
    nutritionTotals,
    workoutSession,
    tasks,
  } = input;

  const components = [];

  // Tasks: share of the tasks planned for this day that are ticked. Only counted when
  // the day has at least one task, so days without a task list work as before.
  const dayTasks = Array.isArray(tasks) ? tasks : [];
  if (dayTasks.length > 0) {
    const done = dayTasks.filter((task) => task.done).length;
    components.push({
      key: 'tasks',
      label: 'Tasks',
      active: true,
      value: done / dayTasks.length,
      met: done === dayTasks.length,
      detail: `${done}/${dayTasks.length} done`,
    });
  }

  // Habits: share of today's habits that are ticked.
  if (habits.length > 0) {
    const done = habits.filter((habit) => habit.done).length;
    components.push({
      key: 'habits',
      label: 'Habits',
      active: true,
      value: done / habits.length,
      met: done === habits.length,
      detail: `${done}/${habits.length} done`,
    });
  } else {
    components.push({
      key: 'habits',
      label: 'Habits',
      active: false,
      value: 0,
      met: false,
      detail: 'No habits yet',
    });
  }

  // Water: progress toward the chosen glasses or ml goal.
  const waterUnit = settings.waterUnit;
  const waterGoal = settings.waterGoal;
  const glassMl = settings.glassMl || 250;
  const waterGoalMl =
    waterGoal !== null && waterGoal !== undefined
      ? waterUnit === 'ml'
        ? waterGoal
        : waterGoal * glassMl
      : null;
  if (waterGoalMl && waterGoalMl > 0) {
    const ratio = Math.min(1, Math.max(0, waterMl / waterGoalMl));
    components.push({
      key: 'water',
      label: 'Water',
      active: true,
      value: ratio,
      met: waterMl >= waterGoalMl - 1e-6,
      detail:
        waterUnit === 'ml'
          ? `${Math.round(waterMl)}/${Math.round(waterGoalMl)} ml`
          : `${trimNumber(waterMl / glassMl)}/${trimNumber(waterGoal)} glasses`,
    });
  } else {
    components.push({
      key: 'water',
      label: 'Water',
      active: false,
      value: 0,
      met: false,
      detail: 'Set a goal',
    });
  }

  // Reading: pages read toward the daily page goal.
  if (settings.readingGoal && settings.readingGoal > 0) {
    const ratio = Math.min(1, Math.max(0, readingPages / settings.readingGoal));
    components.push({
      key: 'reading',
      label: 'Reading',
      active: true,
      value: ratio,
      met: readingPages >= settings.readingGoal,
      detail: `${readingPages}/${settings.readingGoal} pages`,
    });
  } else {
    components.push({
      key: 'reading',
      label: 'Reading',
      active: false,
      value: 0,
      met: false,
      detail: 'Set a goal',
    });
  }

  // Sleep: a threshold goal. Partial sleep does not count until 7.5h is reached.
  const sleepMet = sleepHours !== null && sleepHours !== undefined && sleepHours >= SLEEP_TARGET_HOURS;
  components.push({
    key: 'sleep',
    label: 'Sleep',
    active: true,
    value: sleepMet ? 1 : 0,
    met: sleepMet,
    detail:
      sleepHours === null || sleepHours === undefined
        ? 'Not logged · 7.5h target'
        : `${trimNumber(sleepHours)}h / 7.5h`,
  });

  // Screen time: a threshold goal. Actual must be logged and at or under the limit.
  if (settings.screenGoalMin && settings.screenGoalMin > 0) {
    const hasActual = screenActualMin !== null && screenActualMin !== undefined;
    const met = hasActual && screenActualMin <= settings.screenGoalMin;
    components.push({
      key: 'screen',
      label: 'Screen time',
      active: true,
      value: met ? 1 : 0,
      met,
      detail: !hasActual
        ? `Not logged · max ${trimNumber(settings.screenGoalMin / 60)}h`
        : `${trimNumber(screenActualMin / 60)}h / max ${trimNumber(settings.screenGoalMin / 60)}h`,
    });
  } else {
    components.push({
      key: 'screen',
      label: 'Screen time',
      active: false,
      value: 0,
      met: false,
      detail: 'Set a goal',
    });
  }

  // Study: focus minutes toward the daily target.
  if (settings.studyTargetMin && settings.studyTargetMin > 0) {
    const ratio = Math.min(1, Math.max(0, studyMinutes / settings.studyTargetMin));
    components.push({
      key: 'study',
      label: 'Study',
      active: true,
      value: ratio,
      met: studyMinutes >= settings.studyTargetMin,
      detail: `${studyMinutes}/${settings.studyTargetMin} min`,
    });
  } else {
    components.push({
      key: 'study',
      label: 'Study',
      active: false,
      value: 0,
      met: false,
      detail: 'Set a target',
    });
  }

  // Workout or rest day: a rest day counts as a full goal.
  const exercises = workoutPlan?.exercises ?? [];
  const sessionTotal = workoutSession ? Number(workoutSession.total) || 0 : exercises.length;
  const sessionDone = workoutSession
    ? Number(workoutSession.done) || 0
    : completedExerciseIds.filter((id) => new Set(exercises.map((exercise) => exercise.id)).has(id)).length;
  if (restDay || workoutSession?.rest) {
    components.push({
      key: 'workout',
      label: 'Workout',
      active: true,
      value: 1,
      met: true,
      detail: 'Rest day',
    });
  } else if (sessionTotal > 0) {
    const checked = Math.min(sessionTotal, Math.max(0, sessionDone));
    const ratio = Math.min(1, checked / sessionTotal);
    const complete = Boolean(workoutSession?.completed) || checked === sessionTotal;
    components.push({
      key: 'workout',
      label: 'Workout',
      active: true,
      value: ratio,
      met: complete,
      detail: `${checked}/${sessionTotal} exercises`,
    });
  } else {
    components.push({
      key: 'workout',
      label: 'Workout',
      active: false,
      value: 0,
      met: false,
      detail: 'No session planned',
    });
  }

  // Nutrition: calorie and protein goals when set, else the legacy meal goal.
  const calorieGoal = settings.calorieGoal ?? null;
  const proteinGoal = settings.proteinGoal ?? null;
  if (calorieGoal || proteinGoal) {
    const calories = Math.max(0, Number(nutritionTotals?.calories ?? 0));
    const protein = Math.max(0, Number(nutritionTotals?.protein ?? 0));
    const parts = [];
    if (calorieGoal) {
      parts.push({ ratio: Math.min(1, calories / calorieGoal), met: calories >= calorieGoal });
    }
    if (proteinGoal) {
      parts.push({ ratio: Math.min(1, protein / proteinGoal), met: protein >= proteinGoal });
    }
    // Calories lead the bar when set, else protein. Both must be reached to mark the goal met.
    const value = calorieGoal ? Math.min(1, calories / calorieGoal) : Math.min(1, protein / proteinGoal);
    const met = parts.every((part) => part.met);
    const detail =
      calorieGoal && proteinGoal
        ? `${Math.round(calories)}/${calorieGoal} kcal · ${Math.round(protein)}/${proteinGoal}g protein`
        : calorieGoal
          ? `${Math.round(calories)}/${calorieGoal} kcal`
          : `${Math.round(protein)}/${proteinGoal}g protein`;
    components.push({
      key: 'nutrition',
      label: 'Nutrition',
      active: true,
      value,
      met,
      detail,
    });
  } else if (settings.nutritionGoal && settings.nutritionGoal > 0) {
    const ratio = Math.min(1, Math.max(0, nutritionMeals / settings.nutritionGoal));
    components.push({
      key: 'nutrition',
      label: 'Nutrition',
      active: true,
      value: ratio,
      met: nutritionMeals >= settings.nutritionGoal,
      detail: `${nutritionMeals}/${settings.nutritionGoal} meals`,
    });
  } else {
    components.push({
      key: 'nutrition',
      label: 'Nutrition',
      active: false,
      value: 0,
      met: false,
      detail: 'Set a goal',
    });
  }

  const active = components.filter((component) => component.active);
  const sum = active.reduce((total, component) => total + component.value, 0);
  const percent = active.length > 0 ? Math.round((sum / active.length) * 100) : 0;
  const completed = active.filter((component) => component.met).length;

  return {
    percent,
    completed,
    total: active.length,
    components: components.map((component) => ({
      ...component,
      value: Math.round(component.value * 10000) / 10000,
    })),
  };
}
