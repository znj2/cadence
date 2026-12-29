import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Hourglass, Loader2, Lock, LockOpen, Plus, RotateCw, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../api';
import { Modal } from './Modal';
import { useToast } from './Toast';
import {
  addDaysKey,
  formatCountdown,
  formatDuration,
  formatMDY,
  formatMediumDate,
  formatNum,
  todayKey,
} from '../lib/date';
import type { TimeCapsule, TimeCapsuleSnapshot } from '../types';

function snapshotItems(snapshot: TimeCapsuleSnapshot): { label: string; value: string }[] {
  return [
    { label: 'Daily progress', value: `${snapshot.progressPercent}%` },
    { label: 'Study', value: formatDuration(snapshot.studyMinutes) },
    { label: 'Sleep', value: snapshot.sleepHours !== null ? `${formatNum(snapshot.sleepHours, 1)}h` : '—' },
    {
      label: 'Screen time',
      value: snapshot.screenMin !== null ? `${formatNum(snapshot.screenMin / 60, 2)}h` : '—',
    },
    { label: 'Water', value: snapshot.waterMl > 0 ? `${formatNum(snapshot.waterMl / 1000, 1)}L` : '—' },
    { label: 'Habits', value: snapshot.habitsTotal > 0 ? `${snapshot.habitsDone}/${snapshot.habitsTotal}` : '—' },
    { label: 'Workout', value: snapshot.workoutTotal > 0 ? `${snapshot.workoutDone}/${snapshot.workoutTotal}` : '—' },
    { label: 'Nutrition', value: snapshot.calories > 0 ? `${snapshot.calories.toLocaleString()} kcal` : '—' },
    { label: 'Companion', value: `Lv ${snapshot.companionLevel}` },
  ];
}

interface TimeCapsuleSectionProps {
  collapsible?: boolean;
  defaultOpen?: boolean;
}

export function TimeCapsuleSection({ collapsible = false, defaultOpen = !collapsible }: TimeCapsuleSectionProps = {}) {
  const { notify } = useToast();
  const [collapsed, setCollapsed] = useState(collapsible ? !defaultOpen : false);
  const [capsules, setCapsules] = useState<TimeCapsule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [today, setToday] = useState(() => todayKey());

  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [unlockDate, setUnlockDate] = useState('');
  const [letter, setLetter] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api<{ capsules: TimeCapsule[]; today?: string }>('/api/capsules')
      .then((response) => {
        if (cancelled) return;
        setCapsules(response.capsules);
        setToday(response.today || todayKey());
      })
      .catch((loadError) => {
        if (!cancelled) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Check the date again when the tab becomes visible, so capsules unlock on their day.
  useEffect(() => {
    function handleVisible() {
      if (document.visibilityState !== 'visible') return;
      const nowKey = todayKey();
      if (nowKey !== today) {
        setToday(nowKey);
        setReloadKey((value) => value + 1);
      }
    }
    document.addEventListener('visibilitychange', handleVisible);
    return () => document.removeEventListener('visibilitychange', handleVisible);
  }, [today]);

  // A capsule that reached its unlock date but is still marked locked gets a refetch.
  useEffect(() => {
    if (capsules.some((capsule) => !capsule.unlocked && capsule.unlockDate <= today)) {
      setReloadKey((value) => value + 1);
    }
  }, [capsules, today]);

  function openCompose() {
    setTitle('');
    setLetter('');
    setUnlockDate(addDaysKey(todayKey(), 30));
    setFormError(null);
    setComposeOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const cleanLetter = letter.trim();
    if (!cleanLetter) {
      setFormError('Write your letter first.');
      return;
    }
    if (!unlockDate) {
      setFormError('Pick an unlock date.');
      return;
    }
    if (unlockDate < todayKey()) {
      setFormError('Unlock date must be today or later.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const response = await api<{ capsule: TimeCapsule }>('/api/capsules', {
        method: 'POST',
        body: { title: title.trim(), body: cleanLetter, unlockDate },
      });
      setCapsules((current) => [response.capsule, ...current]);
      setComposeOpen(false);
      if (collapsible) setCollapsed(false);
      notify(
        response.capsule.unlocked
          ? 'Time capsule saved and opened.'
          : 'Time capsule sealed until its unlock date.',
        'success'
      );
    } catch (saveError) {
      setFormError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(capsule: TimeCapsule) {
    if (busyId !== null) return;
    setBusyId(capsule.id);
    try {
      await api(`/api/capsules/${capsule.id}`, { method: 'DELETE' });
      setCapsules((current) => current.filter((entry) => entry.id !== capsule.id));
      notify('Time capsule deleted.', 'default');
    } catch (deleteError) {
      notify(errorMessage(deleteError), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card capsule-card" aria-labelledby="capsule-title">
      <div className="card-head">
        <div className="card-title-wrap">
          <span className="card-icon" aria-hidden="true">
            <Hourglass size={17} />
          </span>
          <div>
            <h2 id="capsule-title" className="card-title">
              Time Capsule
            </h2>
            <p className="card-sub">
              Write a letter or prediction to your future self. It stays sealed until the unlock date, then opens with a
              snapshot of the day you wrote it.
            </p>
          </div>
        </div>
        <div className="capsule-head-actions">
          {collapsible && (
            <span className="count-pill">
              {capsules.length} {capsules.length === 1 ? 'capsule' : 'capsules'}
            </span>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={openCompose}>
            <Plus size={14} aria-hidden="true" />
            Write a letter
          </button>
          {collapsible && (
            <button
              type="button"
              className="icon-btn icon-btn-sm capsule-collapse-btn"
              onClick={() => setCollapsed((value) => !value)}
              aria-expanded={!collapsed}
              aria-controls="capsule-body"
              aria-label={collapsed ? 'Expand Time Capsule' : 'Collapse Time Capsule'}
              title={collapsed ? 'Expand Time Capsule' : 'Collapse Time Capsule'}
            >
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div id="capsule-body" hidden={collapsed}>
      {loading && capsules.length === 0 ? (
        <div className="capsule-state" role="status">
          <Loader2 size={15} className="spin" aria-hidden="true" />
          Loading capsules…
        </div>
      ) : error && capsules.length === 0 ? (
        <div className="capsule-state is-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            <RotateCw size={13} aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : capsules.length === 0 ? (
        <div className="card-empty capsule-empty">
          <span className="empty-icon" aria-hidden="true">
            <Hourglass size={22} />
          </span>
          <p className="empty-title">No capsules yet</p>
          <p className="empty-text">
            Write to your future self for Exam Results Day, New Year&apos;s Eve, or any date that matters. Today&apos;s
            stats get sealed inside.
          </p>
        </div>
      ) : (
        <ul className="capsule-list">
          {capsules.map((capsule) => {
            const remaining = formatCountdown(capsule.unlockDate, today);
            const displayTitle = capsule.title.trim() || 'Letter to my future self';
            return (
              <li key={capsule.id} className={`capsule-item ${capsule.unlocked ? 'is-open' : 'is-locked'}`}>
                <div className="capsule-item-head">
                  <div className="capsule-item-copy">
                    <span className="capsule-item-title">
                      {capsule.unlocked ? (
                        <LockOpen size={14} aria-hidden="true" />
                      ) : (
                        <Lock size={14} aria-hidden="true" />
                      )}
                      {displayTitle}
                    </span>
                    <span className="capsule-item-meta">
                      Written {formatMediumDate(capsule.writtenDate)} ·{' '}
                      {capsule.unlocked
                        ? `Unlocked ${formatMDY(capsule.unlockDate)}`
                        : `Sealed until ${formatMDY(capsule.unlockDate)}`}
                    </span>
                  </div>
                  <div className="capsule-item-side">
                    {!capsule.unlocked && (
                      <span className="capsule-countdown" title={`Unlocks ${formatMDY(capsule.unlockDate)}`}>
                        {remaining === 'Today' ? 'Opens today' : remaining === 'Done' ? 'Opening…' : remaining}
                      </span>
                    )}
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm btn-danger-text"
                      onClick={() => void handleDelete(capsule)}
                      disabled={busyId !== null}
                      aria-label={`Delete capsule ${displayTitle}`}
                      title="Delete capsule"
                    >
                      {busyId === capsule.id ? (
                        <Loader2 size={14} className="spin" aria-hidden="true" />
                      ) : (
                        <Trash2 size={14} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                {capsule.unlocked ? (
                  <>
                    <div className="capsule-letter">{capsule.body}</div>
                    {capsule.snapshot && (
                      <div className="capsule-snapshot">
                        <span className="capsule-snapshot-label">
                          Snapshot from {formatMediumDate(capsule.snapshot.date)}
                        </span>
                        <div className="capsule-snapshot-grid">
                          {snapshotItems(capsule.snapshot).map((item) => (
                            <div key={item.label} className="capsule-snapshot-item">
                              <span className="capsule-snapshot-value">{item.value}</span>
                              <span className="capsule-snapshot-key">{item.label}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="capsule-sealed">
                    <span className="capsule-sealed-line" aria-hidden="true" />
                    <span>The letter stays sealed until {formatMDY(capsule.unlockDate)}.</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      </div>

      {composeOpen && (
        <Modal
          open
          title="Write to your future self"
          description="This letter locks until your unlock date. A snapshot of today's stats is saved with it."
          onClose={() => {
            if (!saving) setComposeOpen(false);
          }}
          size="md"
        >
          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            <div className="field-row">
              <label className="field">
                <span className="field-label">
                  Capsule title <span className="field-optional">optional</span>
                </span>
                <span className="input-wrap">
                  <input
                    type="text"
                    value={title}
                    maxLength={80}
                    placeholder="e.g. Exam results day"
                    onChange={(event) => {
                      setTitle(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    disabled={saving}
                    autoFocus
                  />
                </span>
              </label>
              <label className="field">
                <span className="field-label">Unlock date</span>
                <span className="input-wrap">
                  <input
                    type="date"
                    value={unlockDate}
                    min={todayKey()}
                    onChange={(event) => {
                      setUnlockDate(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    disabled={saving}
                  />
                </span>
              </label>
            </div>
            <label className="field">
              <span className="field-label">Letter to your future self</span>
              <span className="input-wrap input-wrap-textarea">
                <textarea
                  value={letter}
                  maxLength={5000}
                  rows={8}
                  placeholder="Dear future me…"
                  onChange={(event) => {
                    setLetter(event.target.value);
                    if (formError) setFormError(null);
                  }}
                  disabled={saving}
                />
              </span>
            </label>
            {formError && (
              <div className="form-error" role="alert">
                {formError}
              </div>
            )}
            <div className="modal-actions">
              <div>
                <span className="form-hint">{letter.trim().length}/5000</span>
              </div>
              <div className="modal-actions-right">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setComposeOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving || !letter.trim() || !unlockDate}>
                  {saving && <Loader2 size={15} className="spin" aria-hidden="true" />}
                  Seal capsule
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
