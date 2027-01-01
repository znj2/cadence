import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Flame, ListChecks, Loader2, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../api';
import type { DayBundle, DayResponse } from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { useToast } from './Toast';

interface HabitTrackerProps {
  date: string;
  habits: DayBundle['habits'];
  onDayUpdate: (day: DayBundle) => void;
}

export function HabitTracker({ date, habits, onDayUpdate }: HabitTrackerProps) {
  const { notify } = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setError(null);
  }, [date]);

  const doneCount = habits.filter((habit) => habit.done).length;

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('Give your habit a short name first.');
      return;
    }
    if (busy) return;
    setBusy('add');
    setError(null);
    try {
      const response = await api<DayResponse>('/api/habits', {
        method: 'POST',
        body: { name: clean, date, createdDate: date },
      });
      onDayUpdate(response.day);
      setName('');
      inputRef.current?.focus();
    } catch (addError) {
      setError(errorMessage(addError));
    } finally {
      setBusy(null);
    }
  }

  async function handleToggle(habitId: number, nextDone: boolean) {
    if (busy) return;
    setBusy(`toggle:${habitId}`);
    try {
      const response = await api<DayResponse>(`/api/habits/${habitId}/log`, {
        method: 'PUT',
        body: { date, done: nextDone },
      });
      onDayUpdate(response.day);
    } catch (toggleError) {
      notify(errorMessage(toggleError), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete(habitId: number, habitName: string) {
    if (busy) return;
    setBusy(`delete:${habitId}`);
    try {
      const response = await api<DayResponse>(`/api/habits/${habitId}?date=${encodeURIComponent(date)}`, {
        method: 'DELETE',
      });
      onDayUpdate(response.day);
      notify(`"${habitName}" removed.`, 'default');
    } catch (deleteError) {
      notify(errorMessage(deleteError), 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="card habit-card" aria-labelledby="habit-card-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <ListChecks size={17} />
          </span>
          <div>
            <h2 id="habit-card-title" className="card-title">
              Habit tracker
            </h2>
            <p className="card-sub">Small things, done daily.</p>
          </div>
        </div>
        {habits.length > 0 && (
          <span className={`count-pill ${doneCount === habits.length ? 'is-complete' : ''}`}>
            {doneCount}/{habits.length} done
          </span>
        )}
      </div>

      {habits.length === 0 ? (
        <div className="habit-empty">
          <span className="empty-icon" aria-hidden="true">
            <ListChecks size={22} />
          </span>
          <p className="empty-title">No habits yet</p>
          <p className="empty-text">
            Add a daily habit below. It will appear for this day and every day after, and you can tick it off each day.
          </p>
        </div>
      ) : (
        <ul className="habit-list">
          {habits.map((habit) => {
            const toggling = busy === `toggle:${habit.id}`;
            const deleting = busy === `delete:${habit.id}`;
            return (
              <li key={habit.id} className={`habit-row ${habit.done ? 'is-done' : ''}`}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={habit.done}
                  aria-label={habit.done ? `Mark ${habit.name} as not done` : `Mark ${habit.name} as done`}
                  className={`habit-check ${habit.done ? 'is-checked' : ''}`}
                  onClick={() => void handleToggle(habit.id, !habit.done)}
                  disabled={busy !== null}
                >
                  <Check size={13} strokeWidth={3} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="habit-name"
                  onClick={() => void handleToggle(habit.id, !habit.done)}
                  disabled={busy !== null}
                >
                  {habit.name}
                </button>
                {typeof habit.streak === 'number' && (
                  <span
                    key={habit.streak}
                    className={`habit-streak ${habit.done ? 'is-active' : ''}`}
                    title={`${habit.streak}-day streak`}
                  >
                    <Flame size={12} aria-hidden="true" />
                    <AnimatedNumber value={habit.streak} format={(value) => `${Math.round(value)}d`} />
                  </span>
                )}
                {toggling && <Loader2 size={14} className="spin habit-spinner" aria-hidden="true" />}
                <button
                  type="button"
                  className="icon-btn icon-btn-sm habit-delete"
                  onClick={() => void handleDelete(habit.id, habit.name)}
                  disabled={busy !== null}
                  aria-label={`Delete habit ${habit.name}`}
                  title="Delete habit"
                >
                  {deleting ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Trash2 size={15} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form className="habit-add" onSubmit={handleAdd}>
        <label className="habit-add-field">
          <Plus size={15} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
            placeholder="Add a daily habit…"
            aria-label="New habit name"
            maxLength={60}
            disabled={busy === 'add'}
          />
        </label>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy === 'add' || !name.trim()}>
          {busy === 'add' && <Loader2 size={14} className="spin" aria-hidden="true" />}
          Add
        </button>
      </form>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
