import { Brain, Check, Loader2, RotateCw, StickyNote } from 'lucide-react';
import { SCRATCHPAD_MAX_CHARS, useScratchpad } from '../hooks/useScratchpad';

interface ScratchpadCardProps {
  /** `planning` is the full Scratchpad; `study` is the Distraction Dump beside the focus timer. */
  variant: 'planning' | 'study';
  className?: string;
}

/*
 * The scratchpad card used on both Planning and Study & Focus.
 * Both pages render the same shared note, so a thought parked here shows up on the other page at once.
 */
export function ScratchpadCard({ variant, className = '' }: ScratchpadCardProps) {
  const { text, status, error, savedAt, ready, setText, flush, retry } = useScratchpad();
  const isStudy = variant === 'study';
  const title = isStudy ? 'Distraction dump' : 'Scratchpad';
  const subtitle = isStudy
    ? 'Your scratchpad, right beside the timer. Park stray thoughts here so your attention stays on the session. It syncs live with Planning.'
    : 'Quick notes, brain-dumps and reminders. Every change saves to your profile and syncs live with your Focus page.';
  const placeholder = isStudy
    ? 'A thought just popped up? Drop it here and get back to the timer…'
    : 'Brain-dump here… ideas, reminders, anything you want to remember.';
  const titleId = `${variant}-scratchpad-title`;
  const statusLabel =
    status === 'saving' || status === 'dirty'
      ? 'Saving…'
      : status === 'saved'
        ? 'Saved'
        : status === 'error'
          ? 'Not saved'
          : status === 'loading'
            ? 'Loading…'
            : 'Auto-saves';
  const savedTime =
    status === 'saved' && savedAt
      ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(savedAt))
      : null;

  return (
    <section className={`card scratchpad-card ${isStudy ? 'scratchpad-card-study' : ''} ${className}`.trim()} aria-labelledby={titleId}>
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            {isStudy ? <Brain size={17} /> : <StickyNote size={17} />}
          </span>
          <div>
            <h2 id={titleId} className="card-title">
              {title}
            </h2>
            <p className="card-sub">{subtitle}</p>
          </div>
        </div>
        <span className="scratchpad-status" data-state={status} role="status" aria-live="polite">
          {status === 'saving' || status === 'dirty' || status === 'loading' ? (
            <Loader2 size={12} className="spin" aria-hidden="true" />
          ) : status === 'saved' ? (
            <Check size={12} aria-hidden="true" />
          ) : null}
          {statusLabel}
          {savedTime ? <span className="scratchpad-time">{savedTime}</span> : null}
        </span>
      </div>

      {!ready && status === 'loading' ? (
        <div className="scratchpad-loading" role="status">
          <Loader2 size={15} className="spin" aria-hidden="true" />
          Loading your notes…
        </div>
      ) : ready ? (
        <textarea
          className="scratchpad-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => void flush()}
          placeholder={placeholder}
          aria-label={isStudy ? 'Distraction dump scratchpad' : 'Scratchpad notes'}
          maxLength={SCRATCHPAD_MAX_CHARS}
          rows={6}
          spellCheck
        />
      ) : null}

      {status === 'error' && error && (
        <div className="scratchpad-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => retry()}>
            <RotateCw size={13} aria-hidden="true" />
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
