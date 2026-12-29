/*
 * Weekly AI coach.
 *
 * Reads the user's real week (study, reflections, sleep, screen, workout split,
 * habits, water, nutrition, evening check-ins). When the user has 2+ weeks of
 * logged data, the prompt also gets multi-week trends and past reflection reasons.
 *
 * With a Baseten/OpenAI-compatible key the model writes the analysis. Without
 * a key (or when the call fails), a built-in coach writes the analysis from the
 * same logged data.
 */

import { db } from './db.js';
import { addDays, buildDay, buildWeeklyWrap, startOfWeek, todayKey } from './day.js';
import { getAiConfig } from './nutrition.js';

const HISTORY_WEEKS = 8;
const PAST_REFLECTION_LIMIT = 40;
const REFLECTION_SELECT =
  'SELECT id, date, subject_name, minutes, mode, focus, productivity, distractors, helpers, note, created_at FROM study_reflections';

const COACH_SYSTEM_PROMPT = `You are Cindell's weekly performance coach. Blend a supportive coach with a brutal reality check.
Use only the data provided. Never invent numbers, sessions or habits.
Celebrate specific wins with the real numbers. Call out excuses, missed sessions, low sleep, high screen time and avoidance honestly and directly, but attack habits and excuses, not the person's worth.
Give concrete, evidence-based tips (for example: phone out of reach during study, fixed sleep and wake times, implementation intentions such as "After breakfast I study maths for 25 minutes at my desk", active recall and spaced practice, shorter focused blocks, progressive overload, protein at each meal, planning the next workout the night before).
When reflection data is present, point to the reasons and times the user focuses best or loses focus.
Evening check-ins are the user's own end-of-day reflections: a mood/energy rating from 1 to 5 and one line (a highlight or tomorrow's #1 fix). When eveningCheckins is not empty, use them: give the average mood, point to the highest and lowest days, and turn the user's one-line notes into specific wins, honest observations or next-week tips. Quote the user's own words when it makes the point sharper. Never invent check-ins, moods or notes that are not in the data.
Weekly history entries also carry eveningCheckinCount, avgMood and that week's check-in notes: use them for long-term mood patterns.
If the user has little or no data, say so plainly and keep it short.
Reply with strict JSON only, no prose, in this exact shape:
{"headline":"one sharp sentence","wins":["..."],"honest":["..."],"tips":["..."]}
Use 2 to 4 items per list. Keep each item to 1 or 2 short sentences.`;

function round1(value) {
  return Math.round(Number(value) * 10) / 10;
}

function average(values) {
  const list = values.filter((value) => typeof value === 'number' && Number.isFinite(value));
  if (list.length === 0) return null;
  return list.reduce((total, value) => total + value, 0) / list.length;
}

function parseList(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.map((item) => String(item)).slice(0, 12) : [];
  } catch {
    return [];
  }
}

function topTags(tags) {
  const counts = new Map();
  for (const tag of tags) counts.set(tag, (counts.get(tag) || 0) + 1);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([tag, count]) => ({ tag, count }));
}

function reflectionFromRow(row) {
  const created = new Date(row.created_at);
  return {
    id: row.id,
    date: row.date,
    subjectName: row.subject_name || '',
    minutes: Number(row.minutes) || 0,
    mode: row.mode || '',
    focus: Number(row.focus),
    productivity: Number(row.productivity),
    distractors: parseList(row.distractors),
    helpers: parseList(row.helpers),
    note: row.note || '',
    hour: Number.isNaN(created.getTime()) ? null : created.getHours(),
  };
}

function weekReflections(userId, start, end) {
  return db
    .prepare(`${REFLECTION_SELECT} WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date ASC, id ASC`)
    .all(userId, start, end)
    .map(reflectionFromRow);
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function weekdayName(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return WEEKDAY_NAMES[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

// The user's compact evening check-ins (mood 1–5 and one optional line) for a date range.
function checkinsInRange(userId, start, end) {
  return db
    .prepare('SELECT date, mood, note FROM day_checkins WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date ASC')
    .all(userId, start, end)
    .map((row) => ({
      date: row.date,
      weekday: weekdayName(row.date),
      mood: row.mood === null || row.mood === undefined ? null : Number(row.mood),
      note: String(row.note || '').trim(),
    }))
    .filter((entry) => entry.mood !== null || entry.note);
}

function checkinSummary(checkins) {
  const rated = checkins.filter((entry) => typeof entry.mood === 'number');
  const avgMood = rated.length > 0 ? round1(average(rated.map((entry) => entry.mood))) : null;
  const lowest = rated.length > 0 ? rated.reduce((min, entry) => (entry.mood < min.mood ? entry : min)) : null;
  const highest = rated.length > 0 ? rated.reduce((max, entry) => (entry.mood > max.mood ? entry : max)) : null;
  const brief = (entry) => (entry ? { date: entry.date, weekday: entry.weekday, mood: entry.mood } : null);
  return { count: checkins.length, ratedCount: rated.length, avgMood, lowest: brief(lowest), highest: brief(highest) };
}

function weekDetails(userId, start, end) {
  const today = todayKey();
  let habitsDone = 0;
  let habitsTotal = 0;
  let waterSum = 0;
  let waterDays = 0;
  let waterGoalMl = null;
  let caloriesSum = 0;
  let proteinSum = 0;
  let nutritionDays = 0;
  const daily = [];

  for (let date = start; date <= end; date = addDays(date, 1)) {
    if (date > today) continue;
    const day = buildDay(userId, date);
    const done = day.habits.filter((habit) => habit.done).length;
    habitsDone += done;
    habitsTotal += day.habits.length;
    if (day.water.actualMl > 0) {
      waterSum += day.water.actualMl;
      waterDays += 1;
    }
    const settings = day.settings;
    if (settings.waterGoal !== null) {
      waterGoalMl =
        settings.waterUnit === 'ml' ? settings.waterGoal : settings.waterGoal * (settings.glassMl || 250);
    }
    const hasFood = day.nutrition.entries.length > 0;
    if (hasFood) {
      caloriesSum += day.nutrition.calories;
      proteinSum += day.nutrition.protein;
      nutritionDays += 1;
    }
    daily.push({
      date,
      studyMinutes: day.study.minutes,
      sleepHours: day.sleep.hours,
      screenMin: day.screen.actualMin,
      waterMl: day.water.actualMl,
      habitsDone: done,
      habitsTotal: day.habits.length,
      calories: hasFood ? Math.round(day.nutrition.calories) : null,
      protein: hasFood ? round1(day.nutrition.protein) : null,
      workoutDone: day.workout.session.doneCount,
      workoutTotal: day.workout.totalExercises,
    });
  }

  return {
    habits: { done: habitsDone, total: habitsTotal },
    water: {
      avgMl: waterDays > 0 ? Math.round(waterSum / waterDays) : null,
      goalMl: waterGoalMl,
      days: waterDays,
    },
    nutrition: {
      avgCalories: nutritionDays > 0 ? Math.round(caloriesSum / nutritionDays) : null,
      avgProtein: nutritionDays > 0 ? round1(proteinSum / nutritionDays) : null,
      days: nutritionDays,
    },
    daily,
  };
}

function buildWeeklyHistory(userId, weekStart) {
  const history = [];
  for (let index = 0; index < HISTORY_WEEKS; index += 1) {
    const start = addDays(weekStart, -7 * index);
    const end = addDays(start, 6);
    const wrap = buildWeeklyWrap(userId, end);
    const reflections = weekReflections(userId, start, end);
    const checkins = checkinsInRange(userId, start, end);
    const checkinStats = checkinSummary(checkins);
    history.push({
      weekStart: start,
      daysLogged: wrap.consistency.daysLogged,
      overallConsistencyPercent: wrap.consistency.percent,
      studyMinutes: wrap.study.minutes,
      topSubject: wrap.study.topSubject
        ? `${wrap.study.topSubject.name} (${wrap.study.topSubject.minutes} min)`
        : null,
      workoutPercent: wrap.workout.percent,
      workoutsCompleted: wrap.workout.completed,
      workoutsScheduled: wrap.workout.scheduled,
      sleepAvgHours: wrap.sleep.avgHours,
      screenAvgMin: wrap.screen.avgMin,
      reflectionCount: reflections.length,
      avgFocus: reflections.length > 0 ? round1(average(reflections.map((item) => item.focus))) : null,
      avgProductivity:
        reflections.length > 0 ? round1(average(reflections.map((item) => item.productivity))) : null,
      topDistractors: topTags(reflections.flatMap((item) => item.distractors)),
      topHelpers: topTags(reflections.flatMap((item) => item.helpers)),
      eveningCheckinCount: checkinStats.count,
      avgMood: checkinStats.avgMood,
      eveningCheckins: checkins,
      hasData:
        wrap.consistency.daysLogged > 0 ||
        wrap.study.minutes > 0 ||
        reflections.length > 0 ||
        checkins.length > 0,
    });
  }
  return history;
}

function parseModelJson(content) {
  if (typeof content !== 'string') return null;
  let text = content.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

function normalizeAnalysis(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const readList = (value) => {
    if (!Array.isArray(value)) return [];
    return value
      .map((item) => cleanText(item, 420))
      .filter(Boolean)
      .slice(0, 4);
  };
  const headline = cleanText(raw.headline, 260);
  const wins = readList(raw.wins);
  const honest = readList(raw.honest);
  const tips = readList(raw.tips);
  if (!headline || wins.length === 0 || honest.length === 0 || tips.length === 0) return null;
  return { headline, wins, honest, tips };
}

async function requestAnalysis(config, userPrompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(config.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.6,
        max_tokens: 1000,
        messages: [
          { role: 'system', content: COACH_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`AI model returned ${response.status}`);
    }
    const payload = await response.json();
    return normalizeAnalysis(parseModelJson(payload?.choices?.[0]?.message?.content));
  } finally {
    clearTimeout(timeout);
  }
}

function durationLabel(minutes) {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

function fallbackAnalysis({ wrap, reflections, details, history, historyUsed, checkins }) {
  const wins = [];
  const honest = [];
  const tips = [];
  const checkinStats = checkinSummary(checkins);

  const studyMinutes = wrap.study.minutes;
  const workout = wrap.workout;
  const sleep = wrap.sleep;
  const screen = wrap.screen;
  const consistency = wrap.consistency;
  const avgFocus = reflections.length > 0 ? average(reflections.map((item) => item.focus)) : null;
  const avgProductivity =
    reflections.length > 0 ? average(reflections.map((item) => item.productivity)) : null;
  const topDistractors = topTags(reflections.flatMap((item) => item.distractors));
  const topHelpers = topTags(reflections.flatMap((item) => item.helpers));

  if (consistency.daysLogged === 0 && studyMinutes === 0 && workout.scheduled === 0) {
    return {
      headline: 'A blank week: the honest truth is that nothing was logged.',
      wins: ['You opened your week and looked at it. That is the starting line.'],
      honest: ['No study, workouts, sleep, screen time or habits were logged this week.'],
      tips: [
        'Pick one 25-minute study block tomorrow and log it right after.',
        'Set one sleep and screen entry each night this week, even if the numbers are ugly.',
      ],
    };
  }

  if (studyMinutes > 0) {
    wins.push(
      `You logged ${durationLabel(studyMinutes)} of study${
        wrap.study.topSubject ? `, led by ${wrap.study.topSubject.name}` : ''
      }.`
    );
  }
  if (workout.percent !== null && workout.percent >= 80) {
    wins.push(`You completed ${workout.completed} of ${workout.scheduled} planned workouts (${workout.percent}%).`);
  }
  if (sleep.avgHours !== null && sleep.avgHours >= 7.5) {
    wins.push(`Sleep averaged ${round1(sleep.avgHours)}h across ${sleep.days} logged nights.`);
  }
  if (consistency.percent !== null && consistency.percent >= 60) {
    wins.push(`Your overall consistency held at ${consistency.percent}% across ${consistency.daysLogged} active days.`);
  }
  if (avgFocus !== null && avgFocus >= 3.8) {
    wins.push(`Focus reflections averaged ${round1(avgFocus)}/5${avgProductivity !== null ? ` with productivity at ${round1(avgProductivity)}/5` : ''}.`);
  }
  if (details.habits.total > 0 && details.habits.done >= details.habits.total) {
    wins.push('Every habit was ticked on the days you tracked them.');
  }
  if (checkinStats.avgMood !== null && checkinStats.avgMood >= 3.6) {
    wins.push(
      `Evening check-ins averaged ${checkinStats.avgMood}/5 across ${checkinStats.ratedCount} ${
        checkinStats.ratedCount === 1 ? 'night' : 'nights'
      }${checkinStats.highest ? `, peaking on ${checkinStats.highest.weekday}` : ''}.`
    );
  }
  if (wins.length === 0) {
    wins.push(`You logged ${consistency.daysLogged} active ${consistency.daysLogged === 1 ? 'day' : 'days'} this week.`);
  }

  if (studyMinutes === 0) {
    honest.push('No study time was logged this week. That is a zero you chose, not bad luck.');
  } else if (consistency.daysLogged > 0 && studyMinutes / Math.max(1, consistency.daysLogged) < 30) {
    honest.push(`Study averaged only ${durationLabel(studyMinutes / consistency.daysLogged)} per active day. Short bursts count, but this is thin.`);
  }
  if (workout.skipped > 0) {
    honest.push(`${workout.skipped} planned ${workout.skipped === 1 ? 'workout was' : 'workouts were'} missed this week.`);
  }
  if (sleep.avgHours !== null && sleep.avgHours < 7) {
    honest.push(`Sleep averaged ${round1(sleep.avgHours)}h. Under 7 hours quietly drains focus, mood and gym output.`);
  }
  if (sleep.days === 0) {
    honest.push('No sleep was logged, so you cannot see how rest is affecting your focus.');
  }
  if (screen.avgMin !== null && screen.avgMin >= 180) {
    honest.push(`Screen time averaged ${round1(screen.avgMin / 60)}h a day. That is time taken straight from study and recovery.`);
  }
  if (reflections.length > 0 && avgFocus !== null && avgFocus <= 2.5) {
    honest.push(
      `Focus rated ${round1(avgFocus)}/5 on average${
        topDistractors.length > 0 ? `. Top distraction: ${topDistractors.map((item) => item.tag).join(', ')}` : ''
      }.`
    );
  }
  if (consistency.daysLogged > 0 && consistency.daysLogged < 4) {
    honest.push(`Only ${consistency.daysLogged} of 7 days had any activity logged.`);
  }
  if (details.water.goalMl && details.water.avgMl !== null && details.water.avgMl < details.water.goalMl * 0.8) {
    honest.push(`Water averaged ${(details.water.avgMl / 1000).toFixed(1)}L against a ${(details.water.goalMl / 1000).toFixed(1)}L goal.`);
  }
  if (details.nutrition.days > 0 && details.nutrition.days < 4) {
    honest.push(`Nutrition was logged on only ${details.nutrition.days} of 7 days, so the macro picture is incomplete.`);
  }
  if (checkinStats.avgMood !== null && checkinStats.avgMood <= 2.4) {
    honest.push(
      `Evening energy averaged ${checkinStats.avgMood}/5${
        checkinStats.lowest ? `, lowest on ${checkinStats.lowest.weekday}` : ''
      }. Low mood is data: check sleep, screen time and study load before pushing harder.`
    );
  } else if (checkinStats.avgMood !== null && checkinStats.avgMood < 3.6 && checkinStats.lowest) {
    honest.push(
      `Evening energy sat at ${checkinStats.avgMood}/5 on average and dipped to ${checkinStats.lowest.mood}/5 on ${checkinStats.lowest.weekday}.`
    );
  }
  if (historyUsed) {
    const previous = history.slice(1).filter((week) => week.hasData);
    if (previous.length > 0) {
      const priorStudyAvg = average(previous.map((week) => week.studyMinutes));
      if (studyMinutes > 0 && priorStudyAvg !== null && priorStudyAvg > 0) {
        const change = Math.round(((studyMinutes - priorStudyAvg) / priorStudyAvg) * 100);
        if (change <= -25) {
          honest.push(`Study is down ${Math.abs(change)}% from your ${previous.length}-week average. The trend is sliding.`);
        } else if (change >= 25) {
          wins.push(`Study is up ${change}% on your ${previous.length}-week average.`);
        }
      }
      const priorFocus = average(previous.map((week) => week.avgFocus));
      if (avgFocus !== null && priorFocus !== null && avgFocus <= priorFocus - 0.5) {
        honest.push(`Focus is slipping: ${round1(avgFocus)}/5 this week against ${round1(priorFocus)}/5 in earlier weeks.`);
      }
    }
  }
  if (honest.length === 0) {
    honest.push('Nothing collapsed this week, but there is still room to push one habit from good to automatic.');
  }

  const checkinNotes = checkins.filter((entry) => entry.note);
  if (checkinNotes.length > 0) {
    const latest = checkinNotes[checkinNotes.length - 1];
    tips.unshift(
      `Your own end-of-day note from ${latest.weekday}: “${latest.note}”. Make that the first thing you act on next week.`
    );
  }
  if (topDistractors.length > 0) {
    tips.push(`Your top distraction is ${topDistractors[0].tag}. Remove it from reach before the next study block starts.`);
  } else {
    tips.push('Put your phone in another room for the first 25 minutes of every study block.');
  }
  if (topHelpers.length > 0) {
    tips.push(`You focus best with ${topHelpers.map((item) => item.tag).join(' and ')}. Repeat that setup on purpose tomorrow.`);
  }
  if (sleep.avgHours === null || sleep.avgHours < 7.5) {
    tips.push('Set a fixed lights-out time this week and keep it within 30 minutes every night.');
  }
  if (studyMinutes < 120) {
    tips.push('Plan two 25-minute active-recall blocks at set times, then log each one right after.');
  }
  if (workout.percent === null || workout.percent < 80) {
    tips.push('Put your next workout in the planner the night before, so the decision is already made.');
  }
  if (screen.avgMin !== null && screen.avgMin >= 180) {
    tips.push('Set a 30-minute phone break before study and use it to walk or stretch.');
  }
  if (details.nutrition.days > 0 && details.nutrition.avgProtein !== null && details.nutrition.avgProtein < 100) {
    tips.push('Add a protein source to breakfast to steady energy and hit your protein goal faster.');
  }
  if (tips.length < 2) {
    tips.push('Choose one small habit for next week and make it stupidly easy to start.');
  }

  let headline = 'A mixed week: some real wins and some honest gaps.';
  if (consistency.percent !== null && consistency.percent >= 75) {
    headline = 'Strong week. The basics are holding, so protect them.';
  } else if (consistency.percent !== null && consistency.percent < 40) {
    headline = 'A thin week. Small decisions are drifting; pull them back.';
  } else if (avgFocus !== null && avgFocus >= 4) {
    headline = 'Locked-in week. Your focus is doing heavy lifting.';
  }

  return {
    headline,
    wins: wins.slice(0, 4),
    honest: honest.slice(0, 4),
    tips: tips.slice(0, 4),
  };
}

export async function buildWeeklyAnalysis(userId, startInput) {
  const weekStart = startOfWeek(startInput);
  const weekEnd = addDays(weekStart, 6);
  const wrap = buildWeeklyWrap(userId, weekEnd);
  const reflections = weekReflections(userId, weekStart, weekEnd);
  const details = weekDetails(userId, weekStart, weekEnd);
  const checkins = checkinsInRange(userId, weekStart, weekEnd);
  const checkinStats = checkinSummary(checkins);
  const history = buildWeeklyHistory(userId, weekStart);
  const weeksWithData = history.filter((week) => week.hasData).length;
  const historyUsed = weeksWithData >= 2;

  const payload = {
    analysisDate: todayKey(),
    week: { start: weekStart, end: weekEnd },
    weeklyStats: wrap,
    habits: details.habits,
    water: details.water,
    nutrition: details.nutrition,
    dailyLog: details.daily,
    focusReflections: reflections,
    eveningCheckins: checkins,
    eveningCheckinSummary: checkinStats,
  };

  let pastReflections = [];
  if (historyUsed) {
    pastReflections = db
      .prepare(`${REFLECTION_SELECT} WHERE user_id = ? ORDER BY date DESC, id DESC LIMIT ?`)
      .all(userId, PAST_REFLECTION_LIMIT)
      .map(reflectionFromRow);
    payload.historyNote =
      'The user has 2 or more weeks of logged data. Use weeklyHistory and pastReflectionReasons to point out long-term trends and the times or reasons the user focuses best or loses focus.';
    payload.weeklyHistory = history;
    payload.pastReflectionReasons = pastReflections;
  }

  const config = getAiConfig();
  let analysis = null;
  let model = null;
  let notice = null;

  if (config) {
    try {
      const result = await requestAnalysis(
        config,
        `Analyse this user's week and reply with the JSON shape only.\nDATA: ${JSON.stringify(payload)}`
      );
      if (result) {
        analysis = result;
        model = config.model;
      } else {
        notice = 'The AI model reply was incomplete. The built-in coach wrote this analysis from your logged data.';
      }
    } catch {
      notice = 'The AI model could not be reached. The built-in coach wrote this analysis from your logged data.';
    }
  } else {
    notice = 'No AI key is set. The built-in coach wrote this analysis from your logged data.';
  }

  if (!analysis) {
    analysis = fallbackAnalysis({
      wrap,
      reflections,
      details,
      history,
      historyUsed,
      checkins,
    });
  }

  return {
    weekStart,
    weekEnd,
    generatedBy: model ? 'ai' : 'builtin',
    model,
    headline: analysis.headline,
    wins: analysis.wins,
    honest: analysis.honest,
    tips: analysis.tips,
    historyUsed,
    weeksWithData,
    checkinsUsed: checkins.length,
    notice,
  };
}
