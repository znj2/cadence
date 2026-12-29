import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, MoonStar, RotateCw } from 'lucide-react';
import { api, errorMessage } from '../api';
import { formatLongDate, isToday } from '../lib/date';
import type { DayBundle, DayResponse, EveningCheckin } from '../types';

const MOOD_SCALE = [
  { value: 1, label: 'Drained' },
  { value: 2, label: 'Low' },
  { value: 3, label: 'Steady' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Energised' },
];
const MAX_NOTE = 140;

interface EveningCheckinCardProps {
  date: string;
  checkin: EveningCheckin | null;
  onDayUpdate: (day: DayBundle) => void;
}

type CheckinPatch = { mood?: number | null; note?: string };

/*
 * Compact end-of-day check-in: a 1-tap mood/energy score (1–5) and one optional line.
 * Saved per date. The Weekly Coach reads these check-ins on the Stats page.
 */
export function EveningCheckinCard({ date, checkin, onDayUpdate }: EveningCheckinCardProps) {
  const [mood, setMood] = useState<number | null>(checkin?.mood ?? null);
  const [note, setNote] = useState(checkin?.note ?? '');
  const [busy, setBusy] = useState<'mood' | 'note' | null>(null);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ patch: CheckinPatch; kind: 'mood' | 'note' } | null>(null);
  const savedNoteRef = useRef(checkin?.note ?? '');
  const savedMoodRef = useRef<number | null>(checkin?.mood ?? null);
  const savedTimerRef = useRef<number | null>(null);
  const dateRef = useRef(date);
  dateRef.current = date;

  // A new date starts from that date's saved check-in.
  useEffect(() => {
    savedNoteRef.current = checkin?.note ?? '';
    savedMoodRef.current = checkin?.mood ?? null;
    setMood(checkin?.mood ?? null);
    setNote(checkin?.note ?? '');
    setBusy(null);
    setError(null);
    setFailed(null);
    setStatus('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  // Follow server-confirmed values when they change (for example after a save).
  useEffect(() => {
    const incoming = checkin?.mood ?? null;
    if (incoming !== savedMoodRef.current) {
      savedMoodRef.current = incoming;
      setMood(incoming);
    }
  }, [checkin?.mood]);

  useEffect(() => {
    const incoming = checkin?.note ?? '';
    if (incoming !== savedNoteRef.current) {
      savedNoteRef.current = incoming;
      setNote(incoming);
    }
  }, [checkin?.note]);

  useEffect(
    () => () => {
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    },
    []
  );

  function flashSaved() {
    setStatus('saved');
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => {
      savedTimerRef.current = null;
      setStatus((current) => (current === 'saved' ? 'idle' : current));
    }, 2600);
  }

  async function save(patch: CheckinPatch, kind: 'mood' | 'note') {
    if (busy) return;
    setBusy(kind);
    setError(null);
    setFailed(null);
    try {
      const response = await api<DayResponse & { checkin: EveningCheckin | null }>(`/api/checkins/${date}`, {
        method: 'PUT',
        body: patch,
      });
      // The user moved to another date while this saved. Keep the new date's draft untouched;
      // the parent refreshes the day it shows.
      if (dateRef.current !== date) {
        onDayUpdate(response.day);
        return;
      }
      if (kind === 'mood') {
        const next = response.checkin?.mood ?? null;
        savedMoodRef.current = next;
        setMood(next);
      } else {
        const next = response.checkin?.note ?? '';
        savedNoteRef.current = next;
        setNote(next);
      }
      onDayUpdate(response.day);
      flashSaved();
    } catch (submitError) {
      if (dateRef.current !== date) return;
      setError(errorMessage(submitError));
      setStatus('error');
      setFailed({ patch, kind });
      if (kind === 'mood') setMood(savedMoodRef.current);
      if (kind === 'note') setNote(savedNoteRef.current);
    } finally {
      if (dateRef.current === date) setBusy(null);
    }
  }

  function pickMood(value: number) {
    if (busy) return;
    const next = mood === value ? null : value;
    setMood(next);
    void save({ mood: next }, 'mood');
  }

  function commitNote() {
    if (busy) return;
    const clean = note.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE);
    setNote(clean);
    if (clean === savedNoteRef.current) return;
    void save({ note: clean }, 'note');
  }

  function retry() {
    if (!failed || busy) return;
    if (failed.kind === 'mood') setMood(failed.patch.mood ?? null);
    void save(failed.patch, failed.kind);
  }

  const moodLabel = mood !== null ? MOOD_SCALE[mood - 1]?.label : null;
  const statusLabel = busy ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? 'Not saved' : 'Optional';

  return (
    <section className="card checkin-card" aria-labelledby="evening-checkin-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <MoonStar size={17} />
          </span>
          <div>
            <h2 id="evening-checkin-title" className="card-title">
              End-of-day check-in
            </h2>
            <p className="card-sub">
              {isToday(date) ? 'Tonight' : formatLongDate(date)} · One tap for mood, one line for tomorrow. Feeds your
              Weekly Coach.
            </p>
          </div>
        </div>
        <span className="checkin-status" data-state={busy ? 'saving' : status} role="status" aria-live="polite">
          {busy ? (
            <Loader2 size={12} className="spin" aria-hidden="true" />
          ) : status === 'saved' ? (
            <Check size={12} aria-hidden="true" />
          ) : null}
          {statusLabel}
        </span>
      </div>

      <div className="checkin-body">
        <div className="checkin-mood">
          <div className="checkin-field-head">
            <span className="checkin-label">Mood / energy</span>
            <span className="checkin-value">{mood !== null && moodLabel ? `${mood}/5 · ${moodLabel}` : 'Tap one'}</span>
          </div>
          <div className="mood-scale" role="radiogroup" aria-label="Mood and energy for this day">
            {MOOD_SCALE.map((step) => {
              const active = mood === step.value;
              return (
                <button
                  key={step.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`${step.value} out of 5 — ${step.label}`}
                  className={`mood-btn ${active ? 'is-active' : ''}`}
                  data-level={step.value}
                  title={step.label}
                  onClick={() => pickMood(step.value)}
                  disabled={busy !== null}
                >
                  <span className="mood-btn-num">{step.value}</span>
                  <span className="mood-btn-label">{step.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="checkin-note">
          <label className="checkin-field-head" htmlFor="evening-checkin-note">
            <span className="checkin-label">
              1-line highlight or tomorrow&apos;s #1 fix <span className="field-optional">optional</span>
            </span>
            <span className="checkin-count">
              {note.length}/{MAX_NOTE}
            </span>
          </label>
          <div className="checkin-note-field">
            <input
              id="evening-checkin-note"
              type="text"
              value={note}
              onChange={(event) => setNote(event.target.value.slice(0, MAX_NOTE))}
              onBlur={commitNote}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
              placeholder="e.g. Finished the essay intro — start with calculus tomorrow"
              maxLength={MAX_NOTE}
              disabled={busy === 'note'}
              autoComplete="off"
              enterKeyHint="done"
            />
          </div>
        </div>
      </div>

      {status === 'error' && error && (
        <div className="checkin-error" role="alert">
          <span>{error}</span>
          {failed && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={retry} disabled={busy !== null}>
              <RotateCw size={13} aria-hidden="true" />
              Try again
            </button>
          )}
        </div>
      )}
    </section>
  );
}
