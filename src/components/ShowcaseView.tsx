import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Check, Flame } from 'lucide-react';
import { AnimatedNumber, REEL_EASE } from './AnimatedNumber';
import {
  SHOWCASE_ANIM_MS,
  SHOWCASE_EASE_CSS,
  SHOWCASE_HEAT_PAST,
  SHOWCASE_HEAT_WEEKS,
  type ShowcaseState,
} from '../lib/showcase';

const RING_RADIUS = 86;
const RING_CENTER = 110;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const ROLL_CLEANUP_MS = SHOWCASE_ANIM_MS + 50;

/* Runtime CSS timing comes from the same TS constants as the number rolls. */
const SHOWCASE_STYLE = {
  '--reel-dur': `${SHOWCASE_ANIM_MS}ms`,
  '--reel-ease': SHOWCASE_EASE_CSS,
} as CSSProperties;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function formatFocus(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return `${hours}h ${String(rest).padStart(2, '0')}m`;
}

function formatWater(liters: number): string {
  return `${Math.max(0, liters).toFixed(2)}L`;
}

function formatLevel(level: number): string {
  return `Level ${Math.round(level)}`;
}

/**
 * Odometer roll for single-step integers (streak days, companion level).
 * The old digit slides up and out while the new digit rises into place over
 * the full 900ms cubic-bezier(0.22, 1, 0.36, 1) window, so 14d -> 15d and
 * Level 6 -> Level 7 visibly roll instead of flipping early.
 */
function RollingNumber({ value, minChars = 1 }: { value: number; minChars?: number }) {
  const [current, setCurrent] = useState(value);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [sequence, setSequence] = useState(0);

  useEffect(() => {
    if (value === current) return;
    setLeaving(current);
    setCurrent(value);
    setSequence((count) => count + 1);
  }, [value, current]);

  useEffect(() => {
    if (leaving === null) return;
    const timer = window.setTimeout(() => setLeaving(null), ROLL_CLEANUP_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, sequence]);

  const rolling = leaving !== null && leaving !== current;
  const width = { minWidth: `${minChars}ch` };
  return (
    <span className="sc-roll" style={width}>
      <span className="sc-roll-window" style={width}>
        {rolling && (
          <span
            key={`old-${sequence}`}
            className="sc-roll-old"
            aria-hidden="true"
            onAnimationEnd={() => setLeaving(null)}
          >
            {leaving}
          </span>
        )}
        <span key={`new-${sequence}`} className={rolling ? 'sc-roll-new is-rolling' : 'sc-roll-new'}>
          {current}
        </span>
      </span>
    </span>
  );
}

/**
 * Dedicated single-screen showcase used by Auto-Showcase only.
 * Fixed palette: warm obsidian #0F0F0D, stone #171714, cream #F3F2EE, sage #5C735B.
 * Every animated bar, ring sweep and number roll uses 900ms cubic-bezier(0.22, 1, 0.36, 1).
 */
export function ShowcaseView({ state }: { state: ShowcaseState }) {
  const percent = Math.min(100, Math.max(0, Math.round(state.percent)));
  const ringOffset = RING_CIRCUMFERENCE * (1 - percent / 100);
  const complete = percent >= 100;
  const focusRatio = clamp01(state.focusMin / state.focusTargetMin);
  const waterRatio = clamp01(state.waterL / state.waterGoalL);
  const screenRatio = clamp01(state.screenMin / state.screenLimitMin);
  const xpRatio = clamp01(state.companionProgress);
  const consistencyRatio = clamp01(state.consistency / 100);

  return (
    <div
      className={`showcase${state.celebrate ? ' is-celebrating' : ''}`}
      role="main"
      aria-label="Cindell daily showcase"
      style={SHOWCASE_STYLE}
      data-showcase-percent={percent}
    >
      <div className="showcase-aura" aria-hidden="true" />

      <div className="showcase-grid">
        <section
          className={`sc-card sc-ring${complete ? ' is-complete' : ''}${state.celebrate ? ' is-celebrating' : ''}`}
          aria-label="Daily mastery progress"
        >
          <header className="sc-card-head sc-ring-head">
            <div className="sc-head-copy">
              <span className="sc-eyebrow">Daily mastery</span>
              <h2 className="sc-title">Today's progress</h2>
            </div>
            <span className={`sc-chip${complete ? ' is-complete' : ''}`}>
              <i aria-hidden="true" />
              {complete ? 'Complete' : 'In progress'}
            </span>
          </header>

          <div className="sc-ring-wrap">
            <span className="sc-ring-halo" aria-hidden="true" />
            <svg
              className="sc-ring-svg"
              viewBox={`0 0 ${RING_CENTER * 2} ${RING_CENTER * 2}`}
              role="img"
              aria-label={`${percent}% daily mastery`}
            >
              <circle className="sc-ring-track" cx={RING_CENTER} cy={RING_CENTER} r={RING_RADIUS} />
              <circle
                className="sc-ring-progress"
                cx={RING_CENTER}
                cy={RING_CENTER}
                r={RING_RADIUS}
                style={{ strokeDasharray: RING_CIRCUMFERENCE, strokeDashoffset: ringOffset }}
              />
            </svg>
            <div className="sc-ring-center">
              <span className="sc-ring-value">
                <AnimatedNumber value={percent} duration={SHOWCASE_ANIM_MS} easing={REEL_EASE} />
                <span className="sc-ring-unit">%</span>
              </span>
              <span className="sc-ring-caption">complete</span>
            </div>
          </div>

          <p className="sc-ring-foot">Habits, focus, hydration and consistency in one calm view.</p>
        </section>

        <section className="sc-card sc-habits" aria-label="Today's habits and priority tasks">
          <header className="sc-card-head">
            <div className="sc-head-copy">
              <span className="sc-eyebrow">Today</span>
              <h2 className="sc-title">Habits &amp; Priority Tasks</h2>
            </div>
          </header>

          <ul className="sc-list sc-habit-list">
            {state.habits.map((habit) => (
              <li key={habit.id} className={`sc-row${habit.done ? ' is-done' : ''}`}>
                <span className={`sc-check${habit.done ? ' is-checked' : ''}`} aria-hidden="true">
                  {habit.done && <Check size={13} strokeWidth={3.2} />}
                </span>
                <span className="sc-row-label">{habit.label}</span>
                <span className={`sc-streak${habit.done ? ' is-active' : ''}`} aria-label={`${habit.streak} day streak`}>
                  <Flame size={11} strokeWidth={2.4} aria-hidden="true" />
                  <RollingNumber value={habit.streak} minChars={2} />
                  <span>d</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="sc-divider" aria-hidden="true">
            <span>Priority tasks</span>
          </div>

          <ul className="sc-list sc-task-list">
            {state.tasks.map((task) => (
              <li key={task.id} className={`sc-row${task.done ? ' is-done' : ''}`}>
                <span className={`sc-check${task.done ? ' is-checked' : ''}`} aria-hidden="true">
                  {task.done && <Check size={13} strokeWidth={3.2} />}
                </span>
                <span className="sc-row-label">{task.label}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="sc-card sc-metrics" aria-label="Live metrics">
          <header className="sc-card-head">
            <div className="sc-head-copy">
              <span className="sc-eyebrow">Live metrics</span>
              <h2 className="sc-title">Focus, Fuel &amp; Progress</h2>
            </div>
          </header>

          <div className="sc-metric-list">
            <div className="sc-metric">
              <div className="sc-metric-top">
                <span className="sc-metric-label">Deep Focus</span>
                <span className="sc-metric-value sc-num">
                  <AnimatedNumber
                    value={state.focusMin}
                    format={formatFocus}
                    duration={SHOWCASE_ANIM_MS}
                    easing={REEL_EASE}
                  />
                  <span className="sc-metric-target"> / {formatFocus(state.focusTargetMin)}</span>
                </span>
              </div>
              <div className="sc-bar" aria-hidden="true">
                <span className="sc-bar-fill" style={{ width: `${focusRatio * 100}%` }} />
              </div>
            </div>

            <div className="sc-metric">
              <div className="sc-metric-top">
                <span className="sc-metric-label">Hydration</span>
                <span className="sc-metric-value sc-num">
                  <AnimatedNumber
                    value={state.waterL}
                    format={formatWater}
                    duration={SHOWCASE_ANIM_MS}
                    easing={REEL_EASE}
                  />
                  <span className="sc-metric-target"> / {formatWater(state.waterGoalL)}</span>
                </span>
              </div>
              <div className="sc-bar" aria-hidden="true">
                <span className="sc-bar-fill" style={{ width: `${waterRatio * 100}%` }} />
              </div>
            </div>

            <div className="sc-metric">
              <div className="sc-metric-top">
                <span className="sc-metric-label">Screen Time</span>
                <span className="sc-metric-value sc-num">
                  {formatFocus(state.screenMin)}
                  <span className="sc-metric-target"> / {formatFocus(state.screenLimitMin)} limit</span>
                </span>
              </div>
              <div className="sc-bar" aria-hidden="true">
                <span className="sc-bar-fill" style={{ width: `${screenRatio * 100}%` }} />
              </div>
            </div>

            <div className={`sc-metric${state.companionLevel >= 7 ? ' is-leveled' : ''}`}>
              <div className="sc-metric-top">
                <span className="sc-metric-label">Accountability Partner XP</span>
                <span
                  className="sc-metric-value sc-num"
                  aria-label={`${formatLevel(state.companionLevel)} experience`}
                >
                  Level <RollingNumber value={state.companionLevel} />
                </span>
              </div>
              <div className="sc-bar" aria-hidden="true">
                <span className="sc-bar-fill" style={{ width: `${xpRatio * 100}%` }} />
              </div>
            </div>
          </div>
        </section>

        <section className="sc-card sc-heat" aria-label="Consistency heatmap and weekly momentum">
          <header className="sc-card-head">
            <div className="sc-head-copy">
              <span className="sc-eyebrow">Consistency heatmap</span>
              <h2 className="sc-title">Weekly Momentum</h2>
            </div>
          </header>

          <div className="sc-heat-body">
            <div className="sc-heatmap">
              <div
                className="sc-heat-grid"
                role="img"
                aria-label={`${SHOWCASE_HEAT_WEEKS} week consistency heatmap`}
              >
                {SHOWCASE_HEAT_PAST.map((level, index) => (
                  <span key={index} className={`sc-heat-cell sc-heat-l${level}`} />
                ))}
                <span
                  className={`sc-heat-cell sc-heat-today${state.heatLit ? ' is-lit' : ''}`}
                  aria-label="Today"
                />
              </div>
              <div className="sc-heat-meta">
                <span>Last {SHOWCASE_HEAT_WEEKS} weeks</span>
                <span className="sc-heat-today-key">
                  <i aria-hidden="true" />
                  Today
                </span>
              </div>
            </div>

            <div className="sc-momentum">
              <div className="sc-momentum-stat">
                <div className="sc-metric-top">
                  <span className="sc-metric-label">Weekly consistency</span>
                  <span className="sc-metric-value sc-num">
                    <AnimatedNumber
                      value={state.consistency}
                      duration={SHOWCASE_ANIM_MS}
                      easing={REEL_EASE}
                    />
                    <span className="sc-metric-target">%</span>
                  </span>
                </div>
                <div className="sc-bar" aria-hidden="true">
                  <span className="sc-bar-fill" style={{ width: `${consistencyRatio * 100}%` }} />
                </div>
              </div>

              <div className="sc-momentum-stat">
                <div className="sc-metric-top">
                  <span className="sc-metric-label">Study hours</span>
                  <span className="sc-metric-value sc-num sc-study-value">
                    <AnimatedNumber
                      value={state.studyHours}
                      format={(value) => value.toFixed(1)}
                      duration={SHOWCASE_ANIM_MS}
                      easing={REEL_EASE}
                    />
                    <span className="sc-metric-target">h</span>
                  </span>
                </div>
                <span className="sc-momentum-note">This week</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
