import {
  BookOpen,
  Check,
  CloudRain,
  Coffee,
  Eye,
  Lightbulb,
  Lock,
  Play,
  Plus,
  Sparkles,
  Trees,
  TrendingUp,
} from 'lucide-react';
import { CompanionArt } from './CompanionArt';

/* Small mock panels for the landing feature grid. They are decorative previews,
   marked aria-hidden, so screen readers hear only the card title and copy. */

const CALENDAR_DOWS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
// December 2026 starts on a Tuesday. 28 is "today" for the preview.
const CALENDAR_CELLS = [
  ...Array.from({ length: 35 }, (_, index) => {
    const day = index;
    if (day < 1 || day > 31) return null;
    if (day === 28) return { day, today: true, event: true };
    return { day, today: false, event: [3, 9, 14, 18, 22].includes(day) };
  }),
];

const WEEK_DAYS = [
  { label: 'M', done: true },
  { label: 'T', done: true },
  { label: 'W', done: false },
  { label: 'T', done: true },
  { label: 'F', today: true, done: false },
  { label: 'S', done: false },
  { label: 'S', done: false },
];

export function DailyScorePreview() {
  return (
    <div className="lp-preview lp-preview-score">
      <div className="lp-mock lp-mock-score" aria-hidden="true">
        <div className="lp-score-top">
          <div className="lp-ring">
            <svg viewBox="0 0 92 92">
              <circle className="lp-ring-track" cx="46" cy="46" r="38" />
              <circle
                className="lp-ring-fill"
                cx="46"
                cy="46"
                r="38"
                strokeDasharray="238.76"
                strokeDashoffset="40.6"
                transform="rotate(-90 46 46)"
              />
            </svg>
            <div className="lp-ring-label">
              <strong>83</strong>
              <span>Score</span>
            </div>
          </div>
          <div className="lp-habit-list">
            <div className="lp-habit is-done">
              <span className="lp-check">
                <Check size={11} strokeWidth={3.2} />
              </span>
              Morning pages
            </div>
            <div className="lp-habit is-done">
              <span className="lp-check">
                <Check size={11} strokeWidth={3.2} />
              </span>
              Deep work · 2 hrs
            </div>
            <div className="lp-habit is-done">
              <span className="lp-check">
                <Check size={11} strokeWidth={3.2} />
              </span>
              Water · 8 glasses
            </div>
            <div className="lp-habit">
              <span className="lp-check" />
              Evening walk
            </div>
          </div>
        </div>
        <div className="lp-score-bottom">
          <div className="lp-mini-meter">
            <div className="lp-mini-head">
              <span>Screen time</span>
              <strong>
                2h 14m <em>/ 3h goal</em>
              </strong>
            </div>
            <div className="lp-bar">
              <span style={{ width: '74%' }} />
            </div>
          </div>
          <div className="lp-pet">
            <span className="lp-pet-art">
              <CompanionArt type="shiba" outfit={null} haircut={null} />
            </span>
            <span className="lp-pet-text">
              <strong>Mochi</strong>
              <span>Lv 4 · 320 XP</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TimeblockPreview() {
  return (
    <div className="lp-preview lp-preview-blocks">
      <div className="lp-blocks-grid" aria-hidden="true">
        <div className="lp-mock lp-mock-blocks">
          <div className="lp-blocks-head">
            <span className="lp-mock-label">Today · 15-min grid</span>
            <span className="lp-blocks-total">5h 45m planned</span>
          </div>
          <div className="lp-ticks">
            {Array.from({ length: 17 }, (_, index) => (
              <span key={index} className={index % 4 === 0 ? 'is-major' : ''} />
            ))}
          </div>
          <div className="lp-blocks">
            <div className="lp-block lp-block-deep">
              <span className="lp-block-time">09:00</span>
              <div>
                <strong>Deep work · Thesis</strong>
                <span>1h 30m</span>
              </div>
            </div>
            <div className="lp-block lp-block-study">
              <span className="lp-block-time">10:30</span>
              <div>
                <strong>Study · Statistics</strong>
                <span>45m</span>
              </div>
            </div>
            <div className="lp-block lp-block-fitness">
              <span className="lp-block-time">11:30</span>
              <div>
                <strong>Gym · Push day</strong>
                <span>1h</span>
              </div>
            </div>
            <div className="lp-block lp-block-break">
              <span className="lp-block-time">12:30</span>
              <div>
                <strong>Lunch &amp; walk</strong>
                <span>45m</span>
              </div>
            </div>
          </div>
        </div>
        <div className="lp-mock lp-mock-cal">
          <div className="lp-blocks-head">
            <span className="lp-mock-label">December</span>
            <span className="lp-cal-nav">‹ ›</span>
          </div>
          <div className="lp-cal-grid">
            {CALENDAR_DOWS.map((day, index) => (
              <span key={`dow-${index}`} className="lp-cal-dow">
                {day}
              </span>
            ))}
            {CALENDAR_CELLS.map((cell, index) =>
              cell ? (
                <span
                  key={`day-${cell.day}`}
                  className={`lp-cal-day ${cell.today ? 'is-today' : ''} ${cell.event ? 'is-event' : ''}`}
                >
                  {cell.day}
                </span>
              ) : (
                <span key={`empty-${index}`} className="lp-cal-day is-empty" />
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FocusPreview() {
  return (
    <div className="lp-preview lp-preview-focus">
      <div className="lp-mock lp-mock-focus" aria-hidden="true">
        <div className="lp-focus-main">
          <div className="lp-focus-ring">
            <svg viewBox="0 0 104 104">
              <circle className="lp-ring-track" cx="52" cy="52" r="44" />
              <circle
                className="lp-ring-fill"
                cx="52"
                cy="52"
                r="44"
                strokeDasharray="276.46"
                strokeDashoffset="82.9"
                transform="rotate(-90 52 52)"
              />
            </svg>
            <div className="lp-focus-label">
              <strong>25:00</strong>
              <span>Deep Focus</span>
            </div>
          </div>
          <div className="lp-focus-modes">
            <span className="is-active">Countdown</span>
            <span>Stopwatch</span>
            <span>Manual</span>
          </div>
        </div>
        <div className="lp-focus-sounds">
          <span className="lp-mock-label">Soundscapes</span>
          <div className="lp-sound is-on">
            <CloudRain size={13} />
            Rain on window
            <span className="lp-eq">
              <i />
              <i />
              <i />
            </span>
          </div>
          <div className="lp-sound">
            <Coffee size={13} />
            Café hum
            <Play className="lp-sound-play" size={9} />
          </div>
          <div className="lp-sound">
            <Trees size={13} />
            Forest at dusk
            <Play className="lp-sound-play" size={9} />
          </div>
          <div className="lp-sound">
            <BookOpen size={13} />
            Library quiet
            <Play className="lp-sound-play" size={9} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function FitnessPreview() {
  return (
    <div className="lp-preview lp-preview-fitness">
      <div className="lp-mock lp-mock-fitness" aria-hidden="true">
        <div className="lp-split">
          <span className="lp-mock-label">This week&apos;s split</span>
          <div className="lp-split-row">
            <span>Push</span>
            <div className="lp-bar">
              <span style={{ width: '100%' }} />
            </div>
            <em>100%</em>
          </div>
          <div className="lp-split-row">
            <span>Pull</span>
            <div className="lp-bar">
              <span style={{ width: '88%' }} />
            </div>
            <em>88%</em>
          </div>
          <div className="lp-split-row">
            <span>Legs</span>
            <div className="lp-bar">
              <span style={{ width: '75%' }} />
            </div>
            <em>75%</em>
          </div>
          <div className="lp-week">
            {WEEK_DAYS.map((day, index) => (
              <span
                key={index}
                className={`${day.done ? 'is-done' : ''} ${day.today ? 'is-today' : ''}`}
              >
                {day.label}
              </span>
            ))}
          </div>
        </div>
        <div className="lp-meals">
          <span className="lp-mock-label">Lunch · quick log</span>
          <div className="lp-meal">
            <strong>Chicken rice bowl</strong>
            <span>520 kcal · 42g protein</span>
          </div>
          <div className="lp-meal">
            <strong>Greek yogurt &amp; berries</strong>
            <span>180 kcal · 17g protein</span>
          </div>
          <div className="lp-meal-add">
            <Plus size={11} />
            Log a meal
          </div>
          <div className="lp-meal-total">
            <span>
              1,840 <em>/ 2,200 kcal</em>
            </span>
            <div className="lp-bar">
              <span style={{ width: '84%' }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CoachPreview() {
  return (
    <div className="lp-preview lp-preview-coach">
      <div className="lp-coach" aria-hidden="true">
        <div className="lp-mock lp-mock-coach">
          <div className="lp-blocks-head">
            <span className="lp-mock-label">Weekly review · Week 51</span>
            <span className="lp-ai-chip">
              <Sparkles size={9} />
              AI
            </span>
          </div>
          <p className="lp-coach-quote">&ldquo;A strong week. Protect your mornings.&rdquo;</p>
          <div className="lp-coach-row lp-coach-win">
            <TrendingUp size={13} />
            <div>
              <strong>Win</strong>
              <span>4 workouts and 6h 20m of deep study.</span>
            </div>
          </div>
          <div className="lp-coach-row lp-coach-honest">
            <Eye size={13} />
            <div>
              <strong>Honest</strong>
              <span>Screen time crept up on Thursday evening.</span>
            </div>
          </div>
          <div className="lp-coach-row lp-coach-tip">
            <Lightbulb size={13} />
            <div>
              <strong>Try next</strong>
              <span>Keep 9–11am free for deep work.</span>
            </div>
          </div>
        </div>
        <div className="lp-capsules">
          <div className="lp-mock lp-mock-capsule is-locked">
            <div className="lp-capsule-head">
              <span className="lp-mock-label">Time capsule</span>
              <span className="lp-capsule-lock">
                <Lock size={11} />
              </span>
            </div>
            <strong className="lp-capsule-title">&ldquo;To myself, next December&rdquo;</strong>
            <span className="lp-capsule-meta">Sealed 28 Dec 2026 · Opens 28 Dec 2027</span>
            <div className="lp-capsule-chips">
              <span>Score 83</span>
              <span>6h 20m focus</span>
              <span>Lv 4</span>
            </div>
          </div>
          <div className="lp-mock lp-mock-capsule is-open">
            <span className="lp-mock-label">Opened today</span>
            <strong className="lp-capsule-title">&ldquo;Read this on a hard day&rdquo;</strong>
            <span className="lp-capsule-meta">Written 3 months ago · Snapshot attached</span>
          </div>
        </div>
      </div>
    </div>
  );
}
