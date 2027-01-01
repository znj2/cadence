import { useEffect, useState } from 'react';
import {
  Beef,
  Check,
  Download,
  Droplets,
  Dumbbell,
  Flame,
  Grid3x3,
  LineChart,
  Loader2,
  Monitor,
  Moon,
  PieChart,
  RotateCw,
  Sparkles,
  Timer,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { useToast } from '../components/Toast';
import {
  addDaysKey,
  formatDuration,
  formatMDY,
  formatMediumDate,
  formatMonthDay,
  formatNum,
  isToday,
  monthShortOf,
  startOfWeekMonday,
  todayKey,
  yearOf,
} from '../lib/date';
import {
  downloadWeeklyWrapImage,
  wrapScreen,
  wrapSleep,
  wrapWorkout,
} from '../lib/wrapImage';
import type {
  AnalyticsResponse,
  DayBundle,
  HeatmapCell,
  ProgressionPoint,
  ProgressionResponse,
  StudyColor,
  StudyWindow,
  TrendPoint,
  WeeklyAnalysis,
  WeeklyAnalysisResponse,
  WeeklyWrap,
} from '../types';

interface StatsPageProps {
  active: boolean;
  selectedDate: string;
  day: DayBundle;
  username: string;
  /** Demo showcase: keeps the Weekly Wrap card in place but out of view until revealed. */
  wrapHeld?: boolean;
}

type StudyFilter = 'week' | 'month' | 'allTime';

const STUDY_FILTERS: { key: StudyFilter; label: string }[] = [
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'allTime', label: 'All Time' },
];

function studyPeriodLabel(filter: StudyFilter, window: StudyWindow): string {
  if (filter === 'allTime') return 'All time to date';
  if (filter === 'week' && window.start && window.end) {
    return window.start === window.end
      ? formatMDY(window.start)
      : `${formatMonthDay(window.start)} – ${formatMonthDay(window.end)}`;
  }
  if (filter === 'month' && window.start) {
    return `${monthShortOf(window.start)} ${yearOf(window.start)}`;
  }
  return '';
}

/* ------------------------------ Sub-components ---------------------------- */

function StudyDonut({ subjects, totalMinutes }: { subjects: StudyWindow['subjects']; totalMinutes: number }) {
  const size = 176;
  const stroke = 20;
  const radius = (size - stroke) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="an-donut-wrap">
      <svg className="an-donut" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Study time by subject">
        <circle cx={center} cy={center} r={radius} fill="none" stroke="var(--meter-track)" strokeWidth={stroke} />
        {subjects.map((subject) => {
          const fraction = totalMinutes > 0 ? subject.minutes / totalMinutes : 0;
          const length = Math.max(0, fraction * circumference);
          const dashOffset = -offset;
          offset += length;
          if (length <= 0) return null;
          return (
            <circle
              key={subject.key}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={`var(--subj-${subject.color})`}
              strokeWidth={stroke}
              strokeDasharray={`${length} ${Math.max(0, circumference - length)}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${center} ${center})`}
            />
          );
        })}
      </svg>
      <div className="an-donut-center" aria-hidden="true">
        <span className="an-donut-hours">
          <AnimatedNumber value={totalMinutes / 60} format={(value) => `${formatNum(value, 1)}h`} />
        </span>
        <span className="an-donut-caption">total</span>
      </div>
    </div>
  );
}

function StudyBreakdown({
  data,
  filter,
  onFilter,
}: {
  data: AnalyticsResponse['study'];
  filter: StudyFilter;
  onFilter: (next: StudyFilter) => void;
}) {
  const window = data[filter];
  const periodLabel = studyPeriodLabel(filter, window);
  const emptyCopy =
    filter === 'week'
      ? 'No study sessions logged this week yet.'
      : filter === 'month'
        ? 'No study sessions logged this month yet.'
        : 'No study sessions logged yet.';

  return (
    <section className="card an-study-card" aria-labelledby="stats-study-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <Timer size={17} />
          </span>
          <div>
            <h2 id="stats-study-title" className="card-title">
              Study breakdown
            </h2>
            <p className="card-sub">Total focused hours split by subject · {periodLabel}</p>
          </div>
        </div>
        <div className="segmented an-study-filter" role="group" aria-label="Study breakdown period">
          {STUDY_FILTERS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={filter === option.key ? 'is-active' : ''}
              aria-pressed={filter === option.key}
              onClick={() => onFilter(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {window.totalMinutes <= 0 ? (
        <div className="card-empty an-study-empty">
          <span className="empty-icon" aria-hidden="true">
            <PieChart size={22} />
          </span>
          <p className="empty-title">{emptyCopy}</p>
          <p className="empty-text">
            Run a timer in Study &amp; Focus and choose a subject. Your hours will split out here by subject. Use the
            filter to switch between this week, this month, and all time.
          </p>
        </div>
      ) : (
        <div className="an-study-body">
          <StudyDonut subjects={window.subjects} totalMinutes={window.totalMinutes} />
          <div className="an-study-detail">
            <div className="an-study-summary">
              <span className="an-study-total">
                <AnimatedNumber value={window.totalMinutes / 60} format={(value) => formatNum(value, 1)} />
              </span>
              <span className="an-study-unit">total hours</span>
              <span className="an-study-sub">
                {formatDuration(window.totalMinutes)} across {window.sessions}{' '}
                {window.sessions === 1 ? 'session' : 'sessions'}
              </span>
            </div>
            <ul className="an-legend" aria-label="Study time by subject">
              {window.subjects.map((subject) => (
                <li
                  key={subject.key}
                  className="an-legend-row"
                  data-subject-color={subject.color as StudyColor}
                >
                  <span className="an-legend-dot" aria-hidden="true" />
                  <span className="an-legend-name">{subject.name}</span>
                  <span className="an-legend-time">{formatDuration(subject.minutes)}</span>
                  <span className="an-legend-pct">{Math.round(subject.percent)}%</span>
                  <span className="an-legend-bar" aria-hidden="true">
                    <span className="an-legend-fill" style={{ width: `${subject.percent}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

function levelFor(cell: HeatmapCell): number {
  if (cell.future || cell.percent === null || cell.percent <= 0) return 0;
  if (cell.percent < 25) return 1;
  if (cell.percent < 50) return 2;
  if (cell.percent < 75) return 3;
  if (cell.percent < 100) return 4;
  return 5;
}

function ConsistencyHeatmap({ heatmap }: { heatmap: AnalyticsResponse['heatmap'] }) {
  const monthLabels: string[] = [];
  let lastMonth = '';
  for (const week of heatmap.weeks) {
    const first = week.days[0]?.date;
    const month = first ? first.slice(0, 7) : '';
    if (month && month !== lastMonth) {
      monthLabels.push(monthShortOf(first));
      lastMonth = month;
    } else {
      monthLabels.push('');
    }
  }
  const weekCount = heatmap.weeks.length;

  return (
    <section className="card an-heat-card" aria-labelledby="stats-heat-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <Grid3x3 size={17} />
          </span>
          <div>
            <h2 id="stats-heat-title" className="card-title">
              Consistency heatmap
            </h2>
            <p className="card-sub">
              Overall daily completion for the last {weekCount} weeks. Each square is one day.
            </p>
          </div>
        </div>
        {heatmap.hasAnyData && (
          <div className="an-heat-legend" aria-label="Heatmap color legend">
            <span>Less</span>
            {[1, 2, 3, 4, 5].map((level) => (
              <span key={level} className="an-heat-legend-cell" data-level={level} aria-hidden="true" />
            ))}
            <span>More</span>
          </div>
        )}
      </div>

      {!heatmap.hasAnyData ? (
        <div className="card-empty an-heat-empty">
          <span className="empty-icon" aria-hidden="true">
            <Grid3x3 size={22} />
          </span>
          <p className="empty-title">No daily data in this window yet</p>
          <p className="empty-text">
            Tick a habit, log sleep or water, focus on a study session, or finish a workout. Each day you log will
            color its square by overall completion.
          </p>
        </div>
      ) : (
        <div className="an-heat-scroll">
          <div className="an-heatmap">
            <div className="an-heat-month-row" aria-hidden="true">
              <span className="an-heat-weekday-spacer" />
              <div className="an-heat-months" style={{ gridTemplateColumns: `repeat(${weekCount}, 15px)` }}>
                {monthLabels.map((label, index) => (
                  <span key={index} className="an-heat-month">
                    {label}
                  </span>
                ))}
              </div>
            </div>
            <div className="an-heat-grid">
              <div className="an-heat-weekdays" aria-hidden="true">
                <span>Mon</span>
                <span />
                <span>Wed</span>
                <span />
                <span>Fri</span>
                <span />
                <span />
              </div>
              {heatmap.weeks.map((week) => (
                <div key={week.start} className="an-heat-col">
                  {week.days.map((cell) => {
                    const future = cell.future || cell.date > heatmap.today;
                    const level = future ? 0 : levelFor(cell);
                    const litToday = !future && cell.date === heatmap.today && cell.percent === 100;
                    const label = future
                      ? `${formatMDY(cell.date)} · no data yet`
                      : !cell.hasData
                        ? `${formatMDY(cell.date)} · no data logged`
                        : cell.percent === null
                          ? `${formatMDY(cell.date)} · no active goals`
                          : `${formatMDY(cell.date)} · ${cell.percent}% completion${
                              cell.total > 0 ? ` (${cell.completed}/${cell.total} goals)` : ''
                            }`;
                    return (
                      <span
                        key={cell.date}
                        className={`an-heat-cell ${future ? 'is-future' : ''} ${cell.hasData ? 'has-data' : ''}${litToday ? ' is-today-lit' : ''}`}
                        data-level={future ? undefined : level}
                        role="img"
                        aria-label={label}
                        title={label}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

interface TrendPanelProps {
  title: string;
  icon: LucideIcon;
  values: (number | null)[];
  points: TrendPoint[];
  target: number | null;
  targetLabel: string | null;
  lowerIsBetter?: boolean;
  weeklyAvg: number | null;
  weeklyDays: number;
  formatValue: (value: number) => string;
  statusText: string | null;
  statusGood: boolean;
  emptyText: string;
  missingGoalText?: string;
}

function TrendPanel({
  title,
  icon: Icon,
  values,
  points,
  target,
  targetLabel,
  lowerIsBetter = false,
  weeklyAvg,
  weeklyDays,
  formatValue,
  statusText,
  statusGood,
  emptyText,
  missingGoalText,
}: TrendPanelProps) {
  const defined = values.filter((value): value is number => value !== null && Number.isFinite(value));
  const hasData = defined.length > 0;
  const rawMax = Math.max(target ?? 0, ...defined);
  const yMax = rawMax > 0 ? rawMax * 1.15 : 1;
  const W = 320;
  const H = 104;
  const left = 6;
  const right = 6;
  const top = 10;
  const bottom = 8;
  const innerW = W - left - right;
  const innerH = H - top - bottom;
  const slot = innerW / Math.max(1, points.length);
  const barW = Math.max(3, Math.min(13, slot * 0.56));
  const targetY = target !== null && target > 0 ? top + innerH - Math.min(1, target / yMax) * innerH : null;

  return (
    <article className="an-trend-panel">
      <div className="an-trend-head">
        <div className="an-trend-title-wrap">
          <span className="an-trend-icon" aria-hidden="true">
            <Icon size={15} />
          </span>
          <div>
            <h3 className="an-trend-title">{title}</h3>
            <p className="an-trend-target">{targetLabel ?? missingGoalText ?? 'No goal set'}</p>
          </div>
        </div>
        {hasData && target !== null && statusText && (
          <span className={`an-trend-status ${statusGood ? 'is-good' : 'is-low'}`}>
            {statusGood && <Check size={11} strokeWidth={2.8} aria-hidden="true" />}
            {statusText}
          </span>
        )}
      </div>

      {hasData ? (
        <>
          <div className="an-trend-body">
            <div className="an-trend-avg">
              <span className="an-trend-avg-value">{weeklyAvg !== null ? formatValue(weeklyAvg) : '—'}</span>
              <span className="an-trend-avg-label">
                weekly avg{weeklyDays > 0 ? ` · ${weeklyDays} ${weeklyDays === 1 ? 'day' : 'days'} logged` : ''}
              </span>
            </div>
            <svg
              className="an-trend-chart"
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label={`${title} daily chart for the last ${points.length} days`}
            >
              {targetY !== null && (
                <line x1={left} x2={W - right} y1={targetY} y2={targetY} className="an-target-line" aria-hidden="true" />
              )}
              {points.map((point, index) => {
                const value = values[index];
                if (value === null || !Number.isFinite(value)) return null;
                const barHeight = Math.max(1.5, Math.min(1, value / yMax) * innerH);
                const x = left + index * slot + (slot - barW) / 2;
                const y = top + innerH - barHeight;
                const good =
                  target !== null ? (lowerIsBetter ? value <= target : value >= target) : null;
                const className = good === null ? 'is-neutral' : good ? 'is-good' : 'is-low';
                return (
                  <rect key={point.date} x={x} y={y} width={barW} height={barHeight} rx={1.8} className={`an-bar ${className}`}>
                    <title>{`${formatMDY(point.date)} · ${formatValue(value)}`}</title>
                  </rect>
                );
              })}
            </svg>
            <div className="an-trend-axis" aria-hidden="true">
              <span>{points[0] ? formatMonthDay(points[0].date) : ''}</span>
              <span>{points[points.length - 1] ? formatMonthDay(points[points.length - 1].date) : ''}</span>
            </div>
          </div>
          {target === null && <p className="an-trend-note">{missingGoalText ?? 'Set a goal to add a target line.'}</p>}
        </>
      ) : (
        <div className="an-trend-empty">
          <p>{emptyText}</p>
        </div>
      )}
    </article>
  );
}

function WellnessTrends({ trends }: { trends: AnalyticsResponse['trends'] }) {
  const { points, weekly } = trends;
  const latest = points[points.length - 1];
  const sleepValues = points.map((point) => point.sleepHours);
  const screenValues = points.map((point) => (point.screenMin !== null ? point.screenMin / 60 : null));
  const waterValues = points.map((point) => (point.waterMl > 0 ? point.waterMl / 1000 : null));
  const proteinValues = points.map((point) => (point.hasFood ? point.protein : null));
  const calorieValues = points.map((point) => (point.hasFood ? point.calories : null));

  const hasSleep = sleepValues.some((value) => value !== null);
  const hasScreen = screenValues.some((value) => value !== null);
  const hasWater = waterValues.some((value) => value !== null);
  const hasFood = proteinValues.some((value) => value !== null);
  const hasAnyData = hasSleep || hasScreen || hasWater || hasFood;

  const sleepAvg = weekly.sleepAvg;
  const screenAvgHours = weekly.screenAvg !== null ? weekly.screenAvg / 60 : null;
  const waterAvgL = weekly.waterAvg !== null ? weekly.waterAvg / 1000 : null;

  const screenGoalHours = latest?.screenGoalMin !== null && latest?.screenGoalMin !== undefined ? latest.screenGoalMin / 60 : null;
  const waterGoalL = latest?.waterGoalMl !== null && latest?.waterGoalMl !== undefined ? latest.waterGoalMl / 1000 : null;
  const proteinGoal = latest?.proteinGoal ?? null;
  const calorieGoal = latest?.calorieGoal ?? null;

  const sleepStatus = sleepAvg !== null ? (sleepAvg >= 7.5 ? 'On target' : `${formatNum(7.5 - sleepAvg, 1)}h below`) : null;
  const screenStatus =
    screenAvgHours !== null && screenGoalHours !== null
      ? screenAvgHours <= screenGoalHours
        ? 'Within goal'
        : `${formatNum(screenAvgHours - screenGoalHours, 1)}h over`
      : null;
  const waterStatus = waterAvgL !== null && waterGoalL !== null ? (waterAvgL >= waterGoalL ? 'Goal met' : `${formatNum(waterGoalL - waterAvgL, 2)}L short`) : null;
  const proteinStatus =
    weekly.proteinAvg !== null && proteinGoal !== null
      ? weekly.proteinAvg >= proteinGoal
        ? 'Goal met'
        : `${formatNum(proteinGoal - weekly.proteinAvg, 1)}g short`
      : null;
  const calorieStatus =
    weekly.caloriesAvg !== null && calorieGoal !== null
      ? weekly.caloriesAvg >= calorieGoal
        ? 'Goal met'
        : `${Math.round(calorieGoal - weekly.caloriesAvg)} kcal short`
      : null;

  return (
    <section className="card an-trends-card" aria-labelledby="stats-trends-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <LineChart size={17} />
          </span>
          <div>
            <h2 id="stats-trends-title" className="card-title">
              Wellness &amp; discipline trends
            </h2>
            <p className="card-sub">
              Daily bars for the last {points.length} days ending {isToday(trends.end) ? 'today' : formatMediumDate(trends.end)}. Weekly
              averages cover the last 7 days.
            </p>
          </div>
        </div>
      </div>

      {!hasAnyData ? (
        <div className="card-empty an-trends-empty">
          <span className="empty-icon" aria-hidden="true">
            <LineChart size={22} />
          </span>
          <p className="empty-title">No wellness data yet</p>
          <p className="empty-text">
            Log sleep or screen time, add water, or track meals. Your daily charts and weekly averages will build here,
            with the 7.5 hour sleep target and your own screen goal marked on each chart.
          </p>
        </div>
      ) : (
        <div className="an-trends-grid">
          <TrendPanel
            title="Sleep"
            icon={Moon}
            values={sleepValues}
            points={points}
            target={7.5}
            targetLabel="Target · 7.5h"
            weeklyAvg={sleepAvg}
            weeklyDays={weekly.sleepDays}
            formatValue={(value) => `${formatNum(value, 1)}h`}
            statusText={sleepStatus}
            statusGood={sleepAvg !== null && sleepAvg >= 7.5}
            emptyText="Log last night's sleep on Overview to see this trend."
          />
          <TrendPanel
            title="Screen time"
            icon={Monitor}
            values={screenValues}
            points={points}
            target={screenGoalHours}
            targetLabel={screenGoalHours !== null ? `Limit · ${formatNum(screenGoalHours, 1)}h` : null}
            lowerIsBetter
            weeklyAvg={screenAvgHours}
            weeklyDays={weekly.screenDays}
            formatValue={(value) => `${formatNum(value, 1)}h`}
            statusText={screenStatus}
            statusGood={screenAvgHours !== null && screenGoalHours !== null && screenAvgHours <= screenGoalHours}
            emptyText={
              screenGoalHours === null
                ? 'Set a screen time limit on Overview, then log your daily screen time here.'
                : 'Log screen time on Overview to see this trend against your goal.'
            }
            missingGoalText="Set a screen time limit on Overview"
          />
          <TrendPanel
            title="Water intake"
            icon={Droplets}
            values={waterValues}
            points={points}
            target={waterGoalL}
            targetLabel={waterGoalL !== null ? `Goal · ${formatNum(waterGoalL, 1)}L` : null}
            weeklyAvg={waterAvgL}
            weeklyDays={weekly.waterDays}
            formatValue={(value) => `${formatNum(value, 2)}L`}
            statusText={waterStatus}
            statusGood={waterAvgL !== null && waterGoalL !== null && waterAvgL >= waterGoalL}
            emptyText={
              waterGoalL === null
                ? 'Set a water goal on Overview, then log water to see this trend.'
                : 'Log water on Overview to see this trend against your goal.'
            }
            missingGoalText="Set a water goal on Overview"
          />
          <TrendPanel
            title="Protein"
            icon={Beef}
            values={proteinValues}
            points={points}
            target={proteinGoal}
            targetLabel={proteinGoal !== null ? `Goal · ${proteinGoal}g` : null}
            weeklyAvg={weekly.proteinAvg}
            weeklyDays={weekly.proteinDays}
            formatValue={(value) => `${formatNum(value, 1)}g`}
            statusText={proteinStatus}
            statusGood={weekly.proteinAvg !== null && proteinGoal !== null && weekly.proteinAvg >= proteinGoal}
            emptyText="Describe a meal in the AI Nutrition Agent to see protein here."
            missingGoalText="Set a protein goal in Fitness & Nutrition"
          />
          <TrendPanel
            title="Calories"
            icon={Flame}
            values={calorieValues}
            points={points}
            target={calorieGoal}
            targetLabel={calorieGoal !== null ? `Goal · ${calorieGoal.toLocaleString()} kcal` : null}
            weeklyAvg={weekly.caloriesAvg}
            weeklyDays={weekly.calorieDays}
            formatValue={(value) => `${Math.round(value).toLocaleString()} kcal`}
            statusText={calorieStatus}
            statusGood={weekly.caloriesAvg !== null && calorieGoal !== null && weekly.caloriesAvg >= calorieGoal}
            emptyText="Describe a meal in the AI Nutrition Agent to see calories here."
            missingGoalText="Set a calorie goal in Fitness & Nutrition"
          />
        </div>
      )}
    </section>
  );
}

function ProgressionCharts({ points }: { points: ProgressionPoint[] }) {
  const W = 320;
  const H = 108;
  const left = 8;
  const right = 8;
  const top = 10;
  const bottom = 8;
  const innerW = W - left - right;
  const innerH = H - top - bottom;
  const slot = innerW / Math.max(1, points.length);
  const centerX = (index: number) => left + index * slot + slot / 2;
  const barW = Math.max(4, Math.min(16, slot * 0.5));

  const weightEntries = points
    .map((point, index) => ({ point, index }))
    .filter((entry) => entry.point.weight !== null);
  const maxWeight = Math.max(1, ...weightEntries.map((entry) => entry.point.weight as number));
  const weightScale = maxWeight * 1.15;
  const weightY = (value: number) => top + innerH - Math.min(1, value / weightScale) * innerH;
  const weightPolyline = weightEntries
    .map((entry) => `${centerX(entry.index)},${weightY(entry.point.weight as number)}`)
    .join(' ');

  const repEntries = points.filter((point) => point.totalReps > 0);
  const maxReps = Math.max(1, ...repEntries.map((point) => point.totalReps));
  const repScale = maxReps * 1.15;

  return (
    <>
      <div className="an-prog-charts">
        <div className="an-prog-chart">
          <div className="an-prog-chart-head">
            <span>Weight</span>
            <span>{weightEntries.length > 0 ? `${formatNum(maxWeight, 1)} kg best` : 'No weight logged'}</span>
          </div>
          {weightEntries.length > 0 ? (
            <svg
              className="an-prog-svg"
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label="Weight progression over logged sessions"
            >
              {weightEntries.length > 1 && (
                <polyline points={weightPolyline} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              )}
              {weightEntries.map(({ point, index }) => (
                <circle
                  key={point.date}
                  cx={centerX(index)}
                  cy={weightY(point.weight as number)}
                  r="4"
                  className="an-prog-dot"
                >
                  <title>{`${formatMDY(point.date)} · ${formatNum(point.weight as number, 1)} kg${point.reps ? ` × ${point.reps}` : ''}`}</title>
                </circle>
              ))}
            </svg>
          ) : (
            <p className="an-prog-none">No weight was entered for this exercise yet.</p>
          )}
        </div>
        <div className="an-prog-chart">
          <div className="an-prog-chart-head">
            <span>Total reps per session</span>
            <span>{repEntries.length > 0 ? `${formatNum(maxReps, 0)} best` : 'No reps logged'}</span>
          </div>
          {repEntries.length > 0 ? (
            <svg
              className="an-prog-svg"
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label="Rep progression over logged sessions"
            >
              {repEntries.map((point) => {
                const index = points.indexOf(point);
                const height = Math.max(2, Math.min(1, point.totalReps / repScale) * innerH);
                return (
                  <rect
                    key={point.date}
                    x={centerX(index) - barW / 2}
                    y={top + innerH - height}
                    width={barW}
                    height={height}
                    rx={1.8}
                    className="an-prog-bar"
                  >
                    <title>{`${formatMDY(point.date)} · ${point.totalReps} total reps${point.reps ? ` (${point.reps})` : ''}`}</title>
                  </rect>
                );
              })}
            </svg>
          ) : (
            <p className="an-prog-none">No reps were entered for this exercise yet.</p>
          )}
        </div>
      </div>
      <div className="an-prog-axis" aria-hidden="true">
        <span>{formatMonthDay(points[0].date)}</span>
        <span>{formatMonthDay(points[points.length - 1].date)}</span>
      </div>
      <ul className="an-prog-list" aria-label="Recent logged sets">
        {[...points]
          .reverse()
          .slice(0, 5)
          .map((point) => (
            <li key={point.date} className="an-prog-list-row">
              <span className="an-prog-date">{formatMediumDate(point.date)}</span>
              <span className="an-prog-set">
                {point.weight !== null ? `${formatNum(point.weight, 1)} kg` : 'Bodyweight'}
                {point.reps ? ` × ${point.reps}` : ''}
              </span>
              {point.volume !== null && (
                <span className="an-prog-vol">{Math.round(point.volume).toLocaleString()} kg volume</span>
              )}
            </li>
          ))}
      </ul>
    </>
  );
}

function FitnessStats({
  fitness,
  selectedExercise,
  onSelectExercise,
  progression,
  loading,
  error,
  onRetry,
}: {
  fitness: AnalyticsResponse['fitness'];
  selectedExercise: string;
  onSelectExercise: (name: string) => void;
  progression: ProgressionResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const consistency = fitness.consistency;
  const names = fitness.exerciseNames;
  const points = progression && progression.points ? progression.points : [];
  const percent = consistency.percent;
  const meterWidth = percent !== null ? Math.max(0, Math.min(100, percent)) : 0;

  return (
    <section className="card an-fitness-card" aria-labelledby="stats-fitness-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <Dumbbell size={17} />
          </span>
          <div>
            <h2 id="stats-fitness-title" className="card-title">
              Fitness stats
            </h2>
            <p className="card-sub">
              Overall split consistency and weight or rep progression for any exercise you log.
            </p>
          </div>
        </div>
      </div>

      <div className="an-fitness-layout">
        <div className="an-fitness-consistency">
          <span className="an-fitness-label">Overall split consistency</span>
          <div className="an-fitness-big">
            {percent !== null ? (
              <>
                <AnimatedNumber value={percent} format={(value) => String(Math.round(value))} />
                <span>%</span>
              </>
            ) : (
              '—'
            )}
          </div>
          <div
            className="meter an-fitness-meter"
            role="progressbar"
            aria-label="Overall split consistency"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent ?? 0}
          >
            <div
              className={`meter-fill ${percent === 100 ? 'is-full' : ''}`}
              style={{ width: `${meterWidth}%` }}
            />
          </div>
          {consistency.scheduled > 0 || consistency.pending > 0 ? (
            <>
              <div className="an-fitness-counts">
                <span className="an-count-chip is-done">
                  <strong>{consistency.completed}</strong> completed
                </span>
                <span className="an-count-chip is-skipped">
                  <strong>{consistency.skipped}</strong> skipped
                </span>
                {consistency.pending > 0 && (
                  <span className="an-count-chip">
                    <strong>{consistency.pending}</strong> open today
                  </span>
                )}
              </div>
              <p className="an-fitness-note">
                Completed sessions divided by completed plus skipped scheduled workouts
                {consistency.start ? ` since ${formatMDY(consistency.start)}` : ''}. Rest days are not counted.
              </p>
            </>
          ) : (
            <p className="an-fitness-note">
              No scheduled workouts decided yet. Build a weekly split in Fitness &amp; Nutrition, then complete or skip
              a session. Rest days are not counted.
            </p>
          )}
        </div>

        <div className="an-fitness-progress">
          <div className="an-prog-head">
            <label htmlFor="an-exercise-select" className="field-label">
              Exercise progression
            </label>
            {names.length > 0 && (
              <span className="an-select-wrap">
                <select
                  id="an-exercise-select"
                  className="an-select"
                  value={selectedExercise}
                  onChange={(event) => onSelectExercise(event.target.value)}
                >
                  {names.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </span>
            )}
          </div>

          {names.length === 0 ? (
            <div className="an-prog-empty">
              <span className="empty-icon" aria-hidden="true">
                <TrendingUp size={22} />
              </span>
              <p className="empty-title">No exercise logs yet</p>
              <p className="empty-text">
                Log weights or reps in a session on Fitness &amp; Nutrition. Each exercise you log will be selectable
                here with its progression over time.
              </p>
            </div>
          ) : loading && !progression ? (
            <div className="an-prog-loading" role="status">
              <Loader2 size={16} className="spin" aria-hidden="true" />
              Loading progression…
            </div>
          ) : error ? (
            <div className="an-prog-error" role="alert">
              <p>{error}</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
                <RotateCw size={14} aria-hidden="true" />
                Try again
              </button>
            </div>
          ) : points.length > 0 ? (
            <ProgressionCharts points={points} />
          ) : (
            <div className="an-prog-empty">
              <p className="empty-title">No sets logged for {selectedExercise || 'this exercise'} yet</p>
              <p className="empty-text">Enter a weight or reps for this exercise in Fitness &amp; Nutrition to see its progression.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- Weekly Wrap ------------------------------ */

const WRAP_WEEK_OPTIONS = 8;

function wrapWeekLabel(offset: number, start: string, end: string): string {
  const range = `${formatMonthDay(start)} – ${formatMonthDay(end)}`;
  if (offset === 0) return `This week · ${range}`;
  if (offset === 1) return `Last week · ${range}`;
  return `${offset} weeks ago · ${range}`;
}

function WeeklyWrapCard({
  active,
  username,
  day,
  held = false,
}: {
  active: boolean;
  username: string;
  day: DayBundle;
  held?: boolean;
}) {
  const { notify } = useToast();
  const currentMonday = startOfWeekMonday(todayKey());
  const [offset, setOffset] = useState(0);
  const [wrap, setWrap] = useState<WeeklyWrap | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [analysis, setAnalysis] = useState<WeeklyAnalysis | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const wrapStart = addDaysKey(currentMonday, -7 * offset);

  const weekOptions = Array.from({ length: WRAP_WEEK_OPTIONS }, (_, index) => {
    const start = addDaysKey(currentMonday, -7 * index);
    return { offset: index, start, end: addDaysKey(start, 6) };
  });
  const rangeLabel = `${formatMonthDay(wrapStart)} – ${formatMDY(addDaysKey(wrapStart, 6))}`;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api<{ wrap: WeeklyWrap }>(`/api/weekly-wrap?start=${wrapStart}`, { signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) setWrap(response.wrap);
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return;
        setError(errorMessage(loadError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [active, wrapStart, day, reloadKey]);

  async function handleAnalyse() {
    if (!wrap || analysisLoading) return;
    setAnalysisLoading(true);
    setAnalysisError(null);
    try {
      const response = await api<WeeklyAnalysisResponse>('/api/weekly-wrap/analysis', {
        method: 'POST',
        body: { start: wrapStart },
      });
      setAnalysis(response.analysis);
    } catch (analyseError) {
      setAnalysisError(errorMessage(analyseError));
    } finally {
      setAnalysisLoading(false);
    }
  }

  async function handleDownload() {
    if (!wrap || downloading) return;
    setDownloading(true);
    try {
      await downloadWeeklyWrapImage(wrap, username);
      notify('Weekly Wrap card downloaded as a PNG image.', 'success');
    } catch (downloadError) {
      notify(errorMessage(downloadError), 'error');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="card an-wrap-card" aria-labelledby="stats-wrap-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <Sparkles size={17} />
          </span>
          <div>
            <h2 id="stats-wrap-title" className="card-title">
              Weekly Wrap
            </h2>
            <p className="card-sub">Your week at a glance · {rangeLabel}</p>
          </div>
        </div>
        <div className="an-wrap-controls">
          <span className="an-select-wrap">
            <select
              id="an-wrap-week"
              className="an-select an-wrap-select"
              value={offset}
              aria-label="Choose week for the Weekly Wrap"
              onChange={(event) => {
                setWrap(null);
                setAnalysis(null);
                setAnalysisError(null);
                setOffset(Number(event.target.value));
              }}
            >
              {weekOptions.map((option) => (
                <option key={option.offset} value={option.offset}>
                  {wrapWeekLabel(option.offset, option.start, option.end)}
                </option>
              ))}
            </select>
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void handleAnalyse()}
            disabled={!wrap || analysisLoading || loading}
          >
            {analysisLoading ? (
              <Loader2 size={14} className="spin" aria-hidden="true" />
            ) : (
              <Sparkles size={14} aria-hidden="true" />
            )}
            {analysisLoading ? 'Analysing…' : 'Analyse My Week'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleDownload()}
            disabled={!wrap || downloading || loading}
          >
            {downloading ? (
              <Loader2 size={14} className="spin" aria-hidden="true" />
            ) : (
              <Download size={14} aria-hidden="true" />
            )}
            Download Card
          </button>
        </div>
      </div>

      {!wrap && !error && !held && (
        <div className="an-wrap-loading" role="status">
          <Loader2 size={16} className="spin" aria-hidden="true" />
          Building your wrap…
        </div>
      )}
      {!wrap && !loading && error && (
        <div className="an-wrap-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReloadKey((value) => value + 1)}>
            <RotateCw size={14} aria-hidden="true" />
            Try again
          </button>
        </div>
      )}
      {wrap && (
        <div className={`wrap-card ${held ? 'is-held' : ''}`} aria-label={`${username}'s Weekly Wrap`}>
          <div className="wrap-card-glow" aria-hidden="true" />
          <div className="wrap-card-head">
            <span className="wrap-card-brand">Cindell · Weekly Wrap</span>
            <span className="wrap-card-dates">
              {formatMonthDay(wrap.start)} – {formatMDY(wrap.end)}
            </span>
          </div>
          <div className="wrap-card-name">{username}&apos;s week</div>
          <div className="wrap-hero">
            <span className="wrap-hero-label">Overall consistency</span>
            <span className="wrap-hero-value">
              {wrap.consistency.percent !== null ? (
                <AnimatedNumber value={wrap.consistency.percent} format={(value) => `${Math.round(value)}%`} />
              ) : (
                '—'
              )}
            </span>
            <span className="wrap-hero-sub">
              {wrap.consistency.percent !== null
                ? `${wrap.consistency.daysLogged} of 7 ${wrap.consistency.daysLogged === 1 ? 'day' : 'days'} logged with activity`
                : 'No activity logged in this week yet'}
            </span>
          </div>
          <div className="wrap-tiles">
            <div className="wrap-tile">
              <span className="wrap-tile-label">Study</span>
              <span className="wrap-tile-value">
                <AnimatedNumber value={wrap.study.minutes / 60} format={(value) => `${formatNum(value, 1)}h`} />
              </span>
              <span className="wrap-tile-sub">
                {wrap.study.topSubject
                  ? `Top subject · ${wrap.study.topSubject.name} (${formatDuration(wrap.study.topSubject.minutes)})`
                  : 'No study sessions yet'}
              </span>
            </div>
            <div className="wrap-tile">
              <span className="wrap-tile-label">Workout adherence</span>
              <span className="wrap-tile-value">{wrapWorkout(wrap)}</span>
              <span className="wrap-tile-sub">
                {wrap.workout.scheduled > 0
                  ? `${wrap.workout.completed} of ${wrap.workout.scheduled} sessions completed`
                  : 'No workouts scheduled yet'}
              </span>
            </div>
            <div className="wrap-tile">
              <span className="wrap-tile-label">Average sleep</span>
              <span className="wrap-tile-value">{wrapSleep(wrap)}</span>
              <span className="wrap-tile-sub">
                {wrap.sleep.days > 0
                  ? `${wrap.sleep.days} ${wrap.sleep.days === 1 ? 'night' : 'nights'} logged`
                  : 'No sleep logged'}
              </span>
            </div>
            <div className="wrap-tile">
              <span className="wrap-tile-label">Average screen time</span>
              <span className="wrap-tile-value">{wrapScreen(wrap)}</span>
              <span className="wrap-tile-sub">
                {wrap.screen.days > 0
                  ? `${wrap.screen.days} ${wrap.screen.days === 1 ? 'day' : 'days'} logged`
                  : 'No screen time logged'}
              </span>
            </div>
            <div className="wrap-tile wrap-tile-companion">
              <div>
                <span className="wrap-tile-label">Companion</span>
                <span className="wrap-tile-value">Level {wrap.companion.level}</span>
                <span className="wrap-tile-sub">Your companion grows with every perfect daily three</span>
              </div>
              <div className="wrap-streak">
                <span className="wrap-streak-value">{wrap.companion.streak}-day streak</span>
                <span className="wrap-streak-label">daily bonus streak</span>
              </div>
            </div>
          </div>
          <div className="wrap-card-foot">Small choices, seen from above.</div>
        </div>
      )}

      {analysisLoading && (
        <div className="an-coach an-coach-loading" role="status">
          <Loader2 size={16} className="spin" aria-hidden="true" />
          <span>Reading your week, your reflection logs, evening check-ins and your patterns…</span>
        </div>
      )}
      {!analysisLoading && analysisError && (
        <div className="an-coach an-coach-error" role="alert">
          <span>{analysisError}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleAnalyse()}>
            <RotateCw size={14} aria-hidden="true" />
            Try again
          </button>
        </div>
      )}
      {!analysisLoading && analysis && (
        <div className="an-coach" role="region" aria-label="AI weekly coach analysis">
          <div className="an-coach-head">
            <div className="an-coach-title-wrap">
              <span className="an-coach-icon" aria-hidden="true">
                <Sparkles size={15} />
              </span>
              <div>
                <span className="an-coach-kicker">AI Coach · Supportive + Brutal Reality Check</span>
                <p className="an-coach-headline">{analysis.headline}</p>
              </div>
            </div>
            <span className="an-engine-tag">
              {analysis.generatedBy === 'ai' ? 'AI model' : 'Built-in coach'}
            </span>
          </div>
          <p className="an-coach-meta">
            {formatMonthDay(analysis.weekStart)} – {formatMDY(analysis.weekEnd)}
            {analysis.historyUsed
              ? ` · ${analysis.weeksWithData} weeks of history used`
              : ' · add 2+ weeks of data for long-term patterns'}
            {analysis.checkinsUsed > 0
              ? ` · ${analysis.checkinsUsed} evening ${analysis.checkinsUsed === 1 ? 'check-in' : 'check-ins'} used`
              : ''}
          </p>
          <div className="an-coach-grid">
            <div className="an-coach-block is-wins">
              <h3 className="an-coach-block-title">Wins</h3>
              <ul className="an-coach-list">
                {analysis.wins.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="an-coach-block is-honest">
              <h3 className="an-coach-block-title">Honest reality check</h3>
              <ul className="an-coach-list">
                {analysis.honest.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="an-coach-block is-tips">
              <h3 className="an-coach-block-title">Do this next week</h3>
              <ul className="an-coach-list">
                {analysis.tips.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          {analysis.notice && <p className="an-coach-notice">{analysis.notice}</p>}
        </div>
      )}
    </section>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export function StatsPage({ active, selectedDate, day, username, wrapHeld = false }: StatsPageProps) {
  const { notify } = useToast();
  const [exporting, setExporting] = useState(false);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [studyFilter, setStudyFilter] = useState<StudyFilter>('week');
  const [selectedExercise, setSelectedExercise] = useState('');
  const [progression, setProgression] = useState<ProgressionResponse | null>(null);
  const [progressionLoading, setProgressionLoading] = useState(false);
  const [progressionError, setProgressionError] = useState<string | null>(null);
  const [progressionKey, setProgressionKey] = useState(0);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api<AnalyticsResponse>(`/api/analytics?end=${selectedDate}`, { signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) setData(response);
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return;
        setError(errorMessage(loadError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [active, selectedDate, day, reloadKey]);

  const exerciseNamesKey = data ? data.fitness.exerciseNames.join('|') : '';
  useEffect(() => {
    const names = data?.fitness.exerciseNames ?? [];
    if (names.length === 0) {
      setSelectedExercise('');
      setProgression(null);
      return;
    }
    setSelectedExercise((previous) => (names.includes(previous) ? previous : names[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseNamesKey]);

  useEffect(() => {
    if (!selectedExercise) {
      setProgression(null);
      setProgressionError(null);
      return;
    }
    let cancelled = false;
    setProgressionLoading(true);
    setProgressionError(null);
    api<ProgressionResponse>(`/api/fitness/progression?name=${encodeURIComponent(selectedExercise)}`)
      .then((response) => {
        if (!cancelled) setProgression(response);
      })
      .catch((progressError) => {
        if (cancelled) return;
        setProgressionError(errorMessage(progressError));
        setProgression(null);
      })
      .finally(() => {
        if (!cancelled) setProgressionLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedExercise, progressionKey, exerciseNamesKey]);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const backup = await api<Record<string, unknown>>('/api/export');
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `cindell-export-${username.toLowerCase()}-${todayKey()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      notify('Your data export downloaded as a JSON file.', 'success');
    } catch (exportError) {
      notify(errorMessage(exportError), 'error');
    } finally {
      setExporting(false);
    }
  }

  const heatCells = data ? data.heatmap.weeks.flatMap((week) => week.days) : [];
  const activeDays = heatCells.filter((cell) => cell.hasData && !cell.future && cell.date <= (data?.heatmap.today ?? '')).length;
  const weekCount = data ? data.heatmap.weeks.length : 0;
  const allTimeMinutes = data ? data.study.allTime.totalMinutes : 0;
  const consistencyPercent = data ? data.fitness.consistency.percent : null;

  return (
    <div className="page stats-page an-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Stats &amp; analytics</p>
          <h1 className="page-title">Small choices, seen from above.</h1>
          <p className="page-subtitle">
            A clear view of consistency, study, wellness and strength ending{' '}
            {isToday(selectedDate) ? 'today' : formatMediumDate(selectedDate)}. Nothing appears until you log it.
          </p>
        </div>
        <div className="page-stats">
          <div className="page-stat">
            <span className="page-stat-value">
              <AnimatedNumber value={allTimeMinutes / 60} format={(value) => `${formatNum(value, 1)}h`} />
            </span>
            <span className="page-stat-label">study all time</span>
          </div>
          <div className="page-stat">
            <span className="page-stat-value">
              {consistencyPercent !== null ? (
                <AnimatedNumber value={consistencyPercent} format={(value) => `${Math.round(value)}%`} />
              ) : (
                '—'
              )}
            </span>
            <span className="page-stat-label">split consistency</span>
          </div>
          <div className="page-stat">
            <span className="page-stat-value">
              <AnimatedNumber value={activeDays} format={(value) => String(Math.round(value))} />
            </span>
            <span className="page-stat-label">active days · {weekCount || 16} wks</span>
          </div>
        </div>
      </div>

      {!data && loading && (
        <div className="an-loading-grid" role="status" aria-label="Loading statistics">
          {[0, 1, 2].map((item) => (
            <div key={item} className="card an-loading-card">
              <span className="skeleton skeleton-sm" />
              <span className="skeleton skeleton-card" />
            </div>
          ))}
        </div>
      )}

      {!data && !loading && error && (
        <div className="card an-error-card" role="alert">
          <span className="empty-icon" aria-hidden="true">
            <LineChart size={22} />
          </span>
          <p className="empty-title">Could not load your stats</p>
          <p className="empty-text">{error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReloadKey((value) => value + 1)}>
            <RotateCw size={14} aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {data && (
        <>
          {error && (
            <div className="form-error an-refresh-error" role="alert">
              {error}
            </div>
          )}
          <WeeklyWrapCard active={active} username={username} day={day} held={wrapHeld} />
          <ConsistencyHeatmap heatmap={data.heatmap} />
          <StudyBreakdown data={data.study} filter={studyFilter} onFilter={setStudyFilter} />
          <WellnessTrends trends={data.trends} />
          <FitnessStats
            fitness={data.fitness}
            selectedExercise={selectedExercise}
            onSelectExercise={setSelectedExercise}
            progression={progression}
            loading={progressionLoading}
            error={progressionError}
            onRetry={() => setProgressionKey((value) => value + 1)}
          />
          <div className="an-export-foot">
            <button
              type="button"
              className="btn btn-quiet btn-sm an-export-btn"
              onClick={() => void handleExport()}
              disabled={exporting}
            >
              {exporting ? (
                <Loader2 size={14} className="spin" aria-hidden="true" />
              ) : (
                <Download size={14} aria-hidden="true" />
              )}
              Export My Data (JSON)
            </button>
            <span className="an-export-note">
              Downloads a backup of {username}&apos;s logs, plans, meals and companion progress.
            </span>
          </div>
        </>
      )}
    </div>
  );
}
