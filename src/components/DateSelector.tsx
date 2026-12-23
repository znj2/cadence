import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDaysKey, formatMDY, relativeDateLabel, todayKey } from '../lib/date';

interface DateSelectorProps {
  date: string;
  onChange: (date: string) => void;
}

export function DateSelector({ date, onChange }: DateSelectorProps) {
  const today = todayKey();
  const primary = relativeDateLabel(date, today);

  return (
    <div className="date-nav" role="group" aria-label="Date selector">
      <button
        type="button"
        className="icon-btn date-arrow"
        onClick={() => onChange(addDaysKey(date, -1))}
        aria-label="Previous day"
        title="Previous day"
      >
        <ChevronLeft size={17} />
      </button>

      <label className="date-display" title="Choose a date">
        <CalendarDays size={15} aria-hidden="true" />
        <span className="date-copy">
          <span className="date-primary">{primary}</span>
          <span className="date-secondary">{formatMDY(date)}</span>
        </span>
        <input
          type="date"
          className="date-native"
          value={date}
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value);
          }}
          onClick={(event) => {
            try {
              event.currentTarget.showPicker?.();
            } catch {
              // Some browsers open the native picker without showPicker().
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
              try {
                event.currentTarget.showPicker?.();
              } catch {
                // Ignore when showPicker is unavailable.
              }
            }
          }}
          aria-label="Choose a date"
        />
      </label>

      <button
        type="button"
        className="icon-btn date-arrow"
        onClick={() => onChange(addDaysKey(date, 1))}
        aria-label="Next day"
        title="Next day"
      >
        <ChevronRight size={17} />
      </button>

      {date !== today && (
        <button type="button" className="btn btn-ghost btn-sm date-today" onClick={() => onChange(today)}>
          Today
        </button>
      )}
    </div>
  );
}
