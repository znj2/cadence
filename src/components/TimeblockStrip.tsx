import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarRange } from 'lucide-react';
import {
  formatDuration,
  formatHour,
  formatMediumDate,
  formatTime,
  isToday,
  minuteOfDayNow,
  timeToMinutes,
} from '../lib/date';
import type { PlanningBlock } from '../types';

interface TimeblockStripProps {
  date: string;
  blocks: PlanningBlock[];
  onOpenPlanning: () => void;
}

const HOUR_PX = 62;

function rangeFor(blocks: PlanningBlock[]) {
  if (blocks.length === 0) return { start: 7, end: 22 };
  const starts = blocks.map((block) => timeToMinutes(block.startTime));
  const ends = blocks.map((block) => timeToMinutes(block.endTime));
  let start = Math.max(0, Math.floor(Math.min(...starts) / 60) - 1);
  let end = Math.min(24, Math.ceil(Math.max(...ends) / 60) + 1);
  while (end - start < 9) {
    if (end < 24) end += 1;
    else if (start > 0) start -= 1;
    else break;
  }
  return { start, end };
}

export function TimeblockStrip({ date, blocks, onOpenPlanning }: TimeblockStripProps) {
  const [nowMin, setNowMin] = useState(() => minuteOfDayNow());
  const today = isToday(date);

  useEffect(() => {
    if (!today) return;
    setNowMin(minuteOfDayNow());
    const timer = window.setInterval(() => setNowMin(minuteOfDayNow()), 30000);
    return () => window.clearInterval(timer);
  }, [today, date]);

  const totalMinutes = blocks.reduce(
    (total, block) => total + (timeToMinutes(block.endTime) - timeToMinutes(block.startTime)),
    0
  );
  const range = rangeFor(blocks);
  const dayStart = range.start * 60;
  const span = (range.end - range.start) * 60;
  const ticks = Array.from({ length: range.end - range.start + 1 }, (_, index) => range.start + index);
  const nowInRange = today && nowMin >= dayStart && nowMin <= dayStart + span;
  const nowLeft = nowInRange ? ((nowMin - dayStart) / span) * 100 : null;

  return (
    <section className="card strip-card" aria-labelledby="strip-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <CalendarRange size={17} />
          </span>
          <div>
            <h2 id="strip-title" className="card-title">
              Timeblocks
            </h2>
            <p className="card-sub">
              {formatMediumDate(date)} ·{' '}
              {blocks.length > 0
                ? `${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'} · ${formatDuration(totalMinutes)} planned`
                : 'Nothing scheduled yet'}
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onOpenPlanning}>
          Open Planning
          <ArrowUpRight size={14} aria-hidden="true" />
        </button>
      </div>

      {blocks.length === 0 ? (
        <div className="strip-empty">
          <p>No time blocks for this day. Shape the hours that matter most.</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenPlanning}>
            Plan this day
          </button>
        </div>
      ) : (
        <div className="strip-scroll">
          <div className="strip-canvas" style={{ minWidth: `${(range.end - range.start) * HOUR_PX}px` }}>
            <div className="strip-ticks" aria-hidden="true">
              {ticks.map((hour, index) => (
                <span
                  key={hour}
                  className={`strip-tick ${index === 0 ? 'is-first' : ''} ${index === ticks.length - 1 ? 'is-last' : ''}`}
                  style={{ left: `${((hour - range.start) / (range.end - range.start)) * 100}%` }}
                >
                  {formatHour(hour)}
                </span>
              ))}
            </div>
            <div className="strip-lane">
              {ticks.map((hour) => (
                <span
                  key={hour}
                  className="strip-gridline"
                  aria-hidden="true"
                  style={{ left: `${((hour - range.start) / (range.end - range.start)) * 100}%` }}
                />
              ))}
              {blocks.map((block) => {
                const startMinutes = timeToMinutes(block.startTime);
                const endMinutes = timeToMinutes(block.endTime);
                const left = ((startMinutes - dayStart) / span) * 100;
                const width = ((endMinutes - startMinutes) / span) * 100;
                return (
                  <div
                    key={block.id}
                    className="strip-block"
                    data-cat={block.category}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`${block.title} · ${formatTime(block.startTime)}–${formatTime(block.endTime)}`}
                  >
                    <span className="strip-block-title">{block.title}</span>
                    <span className="strip-block-time">
                      {formatTime(block.startTime)} – {formatTime(block.endTime)}
                    </span>
                  </div>
                );
              })}
              {nowLeft !== null && (
                <span className="strip-now" style={{ left: `${nowLeft}%` }} title="Current time">
                  <span className="strip-now-dot" />
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
