import { useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { api, errorMessage } from '../api';
import { Modal } from './Modal';
import { useToast } from './Toast';

export interface ReflectionPrompt {
  sessionId: number | null;
  date: string;
  subjectName: string;
  minutes: number;
  mode: 'countdown' | 'stopwatch' | 'manual';
}

const RATINGS = [1, 2, 3, 4, 5];
const DISTRACTION_TAGS = ['Phone', 'Social media', 'Tired', 'Noise', 'Stress', 'Hunger', 'Lost motivation', 'Multitasking'];
const HELPER_TAGS = ['No phone', 'Good sleep', 'Clear plan', 'Quiet space', 'Music', 'Deadline', 'Short breaks', 'Momentum'];

export function StudyReflectionModal({ prompt, onClose }: { prompt: ReflectionPrompt; onClose: () => void }) {
  const { notify } = useToast();
  const [focus, setFocus] = useState<number | null>(null);
  const [productivity, setProductivity] = useState<number | null>(null);
  const [distractors, setDistractors] = useState<string[]>([]);
  const [helpers, setHelpers] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const low = (focus !== null && focus <= 2) || (productivity !== null && productivity <= 2);
  const high = (focus !== null && focus >= 4) || (productivity !== null && productivity >= 4);
  const canSave = focus !== null && productivity !== null && !busy;

  function toggleTag(list: string[], setList: (next: string[]) => void, tag: string) {
    setList(list.includes(tag) ? list.filter((entry) => entry !== tag) : [...list, tag]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (focus === null || productivity === null || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api('/api/study/reflections', {
        method: 'POST',
        body: {
          sessionId: prompt.sessionId,
          date: prompt.date,
          subjectName: prompt.subjectName,
          minutes: prompt.minutes,
          mode: prompt.mode,
          focus,
          productivity,
          distractors: low ? distractors : [],
          helpers: high ? helpers : [],
          note: note.trim() || undefined,
        },
      });
      notify('Focus reflection saved.', 'success');
      onClose();
    } catch (saveError) {
      setError(errorMessage(saveError));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="How did that session go?"
      description={`${prompt.subjectName || 'Focus session'} · ${prompt.minutes} min · quick reflection`}
      onClose={() => {
        if (!busy) onClose();
      }}
      size="md"
    >
      <form className="form-stack reflect-form" onSubmit={handleSubmit} noValidate>
        <div className="reflect-rating">
          <span className="field-label">Focus</span>
          <div className="reflect-scale" role="group" aria-label="Focus rating from 1 to 5">
            {RATINGS.map((value) => (
              <button
                key={value}
                type="button"
                className={`reflect-rate-btn ${focus === value ? 'is-active' : ''}`}
                aria-pressed={focus === value}
                onClick={() => {
                  setFocus(value);
                  if (error) setError(null);
                }}
                disabled={busy}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="reflect-rating">
          <span className="field-label">Productivity / Efficiency</span>
          <div className="reflect-scale" role="group" aria-label="Productivity rating from 1 to 5">
            {RATINGS.map((value) => (
              <button
                key={value}
                type="button"
                className={`reflect-rate-btn ${productivity === value ? 'is-active' : ''}`}
                aria-pressed={productivity === value}
                onClick={() => {
                  setProductivity(value);
                  if (error) setError(null);
                }}
                disabled={busy}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <p className="reflect-scale-hint">1 = low · 5 = high</p>

        {low && (
          <div className="reflect-followup">
            <p className="reflect-question">What distracted you?</p>
            <div className="reflect-tags" role="group" aria-label="Quick distraction tags">
              {DISTRACTION_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`reflect-tag ${distractors.includes(tag) ? 'is-active' : ''}`}
                  aria-pressed={distractors.includes(tag)}
                  onClick={() => toggleTag(distractors, setDistractors, tag)}
                  disabled={busy}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        {high && (
          <div className="reflect-followup">
            <p className="reflect-question">What helped you lock in?</p>
            <div className="reflect-tags" role="group" aria-label="Quick focus helper tags">
              {HELPER_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`reflect-tag is-helper ${helpers.includes(tag) ? 'is-active' : ''}`}
                  aria-pressed={helpers.includes(tag)}
                  onClick={() => toggleTag(helpers, setHelpers, tag)}
                  disabled={busy}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        {(low || high) && (
          <label className="field">
            <span className="field-label">
              Anything else? <span className="field-optional">optional</span>
            </span>
            <span className="input-wrap">
              <input
                type="text"
                value={note}
                maxLength={300}
                placeholder="One short line about this session…"
                onChange={(event) => setNote(event.target.value)}
                disabled={busy}
              />
            </span>
          </label>
        )}

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <div className="modal-actions">
          <div />
          <div className="modal-actions-right">
            <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
              Skip
            </button>
            <button type="submit" className="btn btn-primary" disabled={!canSave}>
              {busy ? (
                <Loader2 size={15} className="spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={15} aria-hidden="true" />
              )}
              Save reflection
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
