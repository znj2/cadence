import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  ChevronRight,
  ImagePlus,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Quote,
  RotateCw,
  Sparkles,
  Target,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { Modal } from '../components/Modal';
import { TimeCapsuleSection } from '../components/TimeCapsule';
import { useToast } from '../components/Toast';
import type { Goal, GoalMilestone, VisionPin, VisionPinKind } from '../types';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_UPLOAD_DIMENSION = 1000;

/* Resize an uploaded image on the client so it fits the board and the API limit. */
async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (PNG, JPG or WebP).');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('That image is over 8 MB. Choose a smaller one.');
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('That image could not be read. Try a different file.'));
      element.src = objectUrl;
    });
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error('That image could not be read. Try a different file.');
    const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(width, height));
    const outWidth = Math.max(1, Math.round(width * scale));
    const outHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not prepare that image.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, outWidth, outHeight);
    context.drawImage(image, 0, 0, outWidth, outHeight);
    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 1000000 && quality > 0.4) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    if (dataUrl.length > 1100000) throw new Error('That image is still too large after resizing. Try a smaller one.');
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/* ------------------------------- Goal card ------------------------------- */

interface GoalCardProps {
  goal: Goal;
  onUpdated: (goal: Goal) => void;
  onDeleted: (id: number) => void;
}

function GoalCard({ goal, onUpdated, onDeleted }: GoalCardProps) {
  const { notify } = useToast();
  const [stepTitle, setStepTitle] = useState('');
  const [stepBusy, setStepBusy] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [toggleBusy, setToggleBusy] = useState<number | null>(null);
  const [deleteStepBusy, setDeleteStepBusy] = useState<number | null>(null);
  const [goalBusy, setGoalBusy] = useState<'delete' | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(goal.title);
  const [editWhy, setEditWhy] = useState(goal.why);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState(goal.notes);
  const [notesBusy, setNotesBusy] = useState(false);

  useEffect(() => {
    if (!notesOpen) setNotesDraft(goal.notes);
  }, [goal.notes, notesOpen]);

  const steps = goal.milestones;
  const doneCount = steps.filter((step) => step.done).length;
  const percent = steps.length === 0 ? 0 : Math.round((doneCount / steps.length) * 100);
  const notesDirty = notesOpen && notesDraft.trim() !== goal.notes.trim();

  async function addStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stepBusy) return;
    const title = stepTitle.trim();
    if (!title) {
      setStepError('Write a milestone step first.');
      return;
    }
    setStepBusy(true);
    setStepError(null);
    try {
      const response = await api<{ goal: Goal }>(`/api/goals/${goal.id}/milestones`, {
        method: 'POST',
        body: { title },
      });
      onUpdated(response.goal);
      setStepTitle('');
    } catch (error) {
      setStepError(errorMessage(error));
    } finally {
      setStepBusy(false);
    }
  }

  async function toggleStep(step: GoalMilestone) {
    if (toggleBusy !== null) return;
    setToggleBusy(step.id);
    try {
      const response = await api<{ goal: Goal }>(`/api/goals/${goal.id}/milestones/${step.id}`, {
        method: 'PUT',
        body: { done: !step.done },
      });
      onUpdated(response.goal);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setToggleBusy(null);
    }
  }

  async function deleteStep(step: GoalMilestone) {
    if (deleteStepBusy !== null) return;
    setDeleteStepBusy(step.id);
    try {
      const response = await api<{ goal: Goal }>(`/api/goals/${goal.id}/milestones/${step.id}`, {
        method: 'DELETE',
      });
      onUpdated(response.goal);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setDeleteStepBusy(null);
    }
  }

  function openEdit() {
    setEditTitle(goal.title);
    setEditWhy(goal.why);
    setEditError(null);
    setEditOpen(true);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editBusy) return;
    const title = editTitle.trim();
    if (!title) {
      setEditError('Enter a goal title.');
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      const response = await api<{ goal: Goal }>(`/api/goals/${goal.id}`, {
        method: 'PUT',
        body: { title, why: editWhy },
      });
      onUpdated(response.goal);
      setEditOpen(false);
      notify('Goal updated.', 'success');
    } catch (error) {
      setEditError(errorMessage(error));
    } finally {
      setEditBusy(false);
    }
  }

  async function saveNotes() {
    if (notesBusy) return;
    setNotesBusy(true);
    try {
      const response = await api<{ goal: Goal }>(`/api/goals/${goal.id}`, {
        method: 'PUT',
        body: { notes: notesDraft },
      });
      onUpdated(response.goal);
      notify('Notes saved.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setNotesBusy(false);
    }
  }

  async function deleteGoal() {
    if (goalBusy) return;
    if (typeof window !== 'undefined' && !window.confirm(`Delete "${goal.title}" and all of its steps?`)) return;
    setGoalBusy('delete');
    try {
      await api(`/api/goals/${goal.id}`, { method: 'DELETE' });
      onDeleted(goal.id);
      notify('Goal deleted.', 'default');
    } catch (error) {
      notify(errorMessage(error), 'error');
      setGoalBusy(null);
    }
  }

  return (
    <article className="card goal-card" aria-labelledby={`goal-title-${goal.id}`}>
      <div className="goal-head">
        <h3 id={`goal-title-${goal.id}`} className="goal-title">
          {goal.title}
        </h3>
        <div className="goal-head-actions">
          <button type="button" className="icon-btn icon-btn-sm" onClick={openEdit} aria-label={`Edit ${goal.title}`} title="Edit goal">
            <Pencil size={14} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm btn-danger-text"
            onClick={() => void deleteGoal()}
            disabled={goalBusy !== null}
            aria-label={`Delete ${goal.title}`}
            title="Delete goal"
          >
            {goalBusy === 'delete' ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
          </button>
        </div>
      </div>

      <div className="goal-why">
        <span className="goal-why-label">
          <Quote size={11} aria-hidden="true" />
          Why I want this
        </span>
        {goal.why ? (
          <p className="goal-why-text">{goal.why}</p>
        ) : (
          <p className="goal-why-text is-empty">Add the reason that matters on the hard days.</p>
        )}
      </div>

      <div className="goal-progress">
        <div className="goal-progress-head">
          <span>Milestone steps</span>
          <span className="goal-progress-count">
            {steps.length === 0 ? 'No steps yet' : `${doneCount} of ${steps.length} done · ${percent}%`}
          </span>
        </div>
        <div
          className="meter"
          role="progressbar"
          aria-label={`${goal.title} completion`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className={`meter-fill ${percent >= 100 ? 'is-full' : ''}`} style={{ width: `${percent}%` }} />
        </div>
      </div>

      {steps.length > 0 && (
        <ul className="goal-steps">
          {steps.map((step) => (
            <li key={step.id} className="goal-step">
              <button
                type="button"
                className={`goal-step-check ${step.done ? 'is-done' : ''}`}
                onClick={() => void toggleStep(step)}
                disabled={toggleBusy !== null}
                aria-pressed={step.done}
                aria-label={step.done ? `Mark "${step.title}" as not done` : `Mark "${step.title}" as done`}
              >
                {toggleBusy === step.id ? (
                  <Loader2 size={11} className="spin" />
                ) : (
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                )}
              </button>
              <span className={`goal-step-title ${step.done ? 'is-done' : ''}`}>{step.title}</span>
              <button
                type="button"
                className="icon-btn icon-btn-sm btn-danger-text goal-step-del"
                onClick={() => void deleteStep(step)}
                disabled={deleteStepBusy !== null}
                aria-label={`Delete step ${step.title}`}
                title="Delete step"
              >
                {deleteStepBusy === step.id ? <Loader2 size={12} className="spin" /> : <X size={13} />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="goal-step-add" onSubmit={addStep} noValidate>
        <span className="input-wrap">
          <input
            type="text"
            value={stepTitle}
            maxLength={140}
            placeholder="Add a milestone step…"
            onChange={(event) => {
              setStepTitle(event.target.value);
              if (stepError) setStepError(null);
            }}
            disabled={stepBusy}
            aria-label="New milestone step"
          />
        </span>
        <button type="submit" className="btn btn-secondary btn-sm" disabled={stepBusy || !stepTitle.trim()}>
          {stepBusy ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
          Add step
        </button>
      </form>
      {stepError && (
        <div className="form-error" role="alert">
          {stepError}
        </div>
      )}

      <div className="goal-notes">
        <button
          type="button"
          className="goal-notes-toggle"
          aria-expanded={notesOpen}
          aria-controls={`goal-notes-${goal.id}`}
          onClick={() => setNotesOpen((value) => !value)}
        >
          <ChevronRight size={14} aria-hidden="true" />
          Notes
          {!notesOpen && goal.notes.trim() && <span className="goal-notes-dot" aria-hidden="true" />}
        </button>
        {notesOpen && (
          <div id={`goal-notes-${goal.id}`} className="goal-notes-body">
            <label className="field">
              <span className="field-label">Extra details</span>
              <span className="input-wrap input-wrap-textarea">
                <textarea
                  value={notesDraft}
                  rows={4}
                  maxLength={4000}
                  placeholder="Extra details, links, or the next move…"
                  onChange={(event) => setNotesDraft(event.target.value)}
                  disabled={notesBusy}
                />
              </span>
            </label>
            <div className="goal-notes-actions">
              <span className="form-hint">{notesDraft.trim().length}/4000</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void saveNotes()}
                disabled={notesBusy || !notesDirty}
              >
                {notesBusy && <Loader2 size={13} className="spin" aria-hidden="true" />}
                Save notes
              </button>
            </div>
          </div>
        )}
      </div>

      {editOpen && (
        <Modal
          open
          title="Edit goal"
          description="Update the goal title or the reason behind it."
          onClose={() => {
            if (!editBusy) setEditOpen(false);
          }}
          size="md"
        >
          <form className="form-stack" onSubmit={saveEdit} noValidate>
            <label className="field">
              <span className="field-label">Goal title</span>
              <span className="input-wrap">
                <input
                  type="text"
                  value={editTitle}
                  maxLength={120}
                  onChange={(event) => {
                    setEditTitle(event.target.value);
                    if (editError) setEditError(null);
                  }}
                  disabled={editBusy}
                  autoFocus
                />
              </span>
            </label>
            <label className="field">
              <span className="field-label">
                Why I want this <span className="field-optional">optional</span>
              </span>
              <span className="input-wrap input-wrap-textarea">
                <textarea
                  value={editWhy}
                  rows={3}
                  maxLength={500}
                  placeholder="What makes this goal matter to you?"
                  onChange={(event) => {
                    setEditWhy(event.target.value);
                    if (editError) setEditError(null);
                  }}
                  disabled={editBusy}
                />
              </span>
            </label>
            {editError && (
              <div className="form-error" role="alert">
                {editError}
              </div>
            )}
            <div className="modal-actions">
              <div />
              <div className="modal-actions-right">
                <button type="button" className="btn btn-secondary" onClick={() => setEditOpen(false)} disabled={editBusy}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={editBusy || !editTitle.trim()}>
                  {editBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                  Save changes
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </article>
  );
}

/* ------------------------------ Pin composer ------------------------------ */

const PIN_KIND_OPTIONS: { key: VisionPinKind; label: string; icon: typeof Quote }[] = [
  { key: 'quote', label: 'Quote', icon: Quote },
  { key: 'reminder', label: 'Reminder', icon: Zap },
  { key: 'image', label: 'Image', icon: ImagePlus },
];

interface PinComposerProps {
  initialKind?: VisionPinKind;
  onClose: () => void;
  onCreated: (pin: VisionPin) => void;
}

function PinComposer({ initialKind = 'quote', onClose, onCreated }: PinComposerProps) {
  const [kind, setKind] = useState<VisionPinKind>(initialKind);
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxText = kind === 'quote' ? 300 : kind === 'reminder' ? 200 : 140;

  // Switching type trims text to the new limit, so a long quote never dead-ends as a reminder.
  function selectKind(next: VisionPinKind) {
    if (next === kind) return;
    setKind(next);
    setError(null);
    if (next === 'image') {
      setCaption((current) => current || text.trim().slice(0, 140));
      setText('');
    } else {
      const limit = next === 'quote' ? 300 : 200;
      setText((current) => (current || caption).slice(0, limit));
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading) return;
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await compressImageFile(file);
      setImageUrl(dataUrl);
    } catch (uploadError) {
      setError(errorMessage(uploadError));
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || uploading) return;
    setBusy(true);
    setError(null);
    try {
      let body: { kind: VisionPinKind; text: string; imageUrl?: string };
      if (kind === 'image') {
        const link = imageUrl.trim();
        if (!link) throw new Error('Upload an image or paste an image link.');
        body = { kind, text: caption.trim(), imageUrl: link };
      } else {
        const clean = text.trim();
        if (!clean) throw new Error(kind === 'quote' ? 'Write a quote to pin.' : 'Write a reminder to pin.');
        body = { kind, text: clean };
      }
      const response = await api<{ pin: VisionPin }>('/api/vision', { method: 'POST', body });
      onCreated(response.pin);
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Add to your board"
      description="Pin a quote, a short reminder, or an image that pulls you forward."
      onClose={() => {
        if (!busy && !uploading) onClose();
      }}
      size="md"
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="pin-kind-tabs" role="group" aria-label="Pin type">
          {PIN_KIND_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={kind === option.key}
                className={`pin-kind-tab ${kind === option.key ? 'is-active' : ''}`}
                onClick={() => selectKind(option.key)}
                disabled={busy}
              >
                <Icon size={14} aria-hidden="true" />
                {option.label}
              </button>
            );
          })}
        </div>

        {kind === 'image' ? (
          <>
            <label className="vision-upload-drop">
              <input
                type="file"
                className="vision-upload-input"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => void handleFile(event)}
                disabled={busy || uploading}
              />
              {uploading ? (
                <Loader2 size={18} className="spin" aria-hidden="true" />
              ) : (
                <ImagePlus size={18} aria-hidden="true" />
              )}
              <span>{uploading ? 'Preparing image…' : 'Upload an image'}</span>
              <span className="vision-upload-hint">PNG, JPG or WebP. Resized to fit the board.</span>
            </label>
            <label className="field">
              <span className="field-label">Or paste an image link</span>
              <span className="input-wrap">
                <Link2 size={15} className="input-icon" aria-hidden="true" />
                <input
                  type="url"
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  maxLength={700}
                  placeholder="https://…"
                  onChange={(event) => {
                    setImageUrl(event.target.value);
                    if (error) setError(null);
                  }}
                  disabled={busy || uploading}
                />
              </span>
            </label>
            {imageUrl && (
              <div className="vision-preview">
                <img src={imageUrl} alt="Board pin preview" />
                <button
                  type="button"
                  className="vision-preview-clear"
                  onClick={() => setImageUrl('')}
                  aria-label="Remove image"
                  title="Remove image"
                >
                  <X size={13} />
                </button>
              </div>
            )}
            <label className="field">
              <span className="field-label">
                Caption <span className="field-optional">optional</span>
              </span>
              <span className="input-wrap">
                <input
                  type="text"
                  value={caption}
                  maxLength={140}
                  placeholder="A short note under the image"
                  onChange={(event) => {
                    setCaption(event.target.value);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                />
              </span>
            </label>
          </>
        ) : (
          <label className="field">
            <span className="field-label">{kind === 'quote' ? 'Quote' : 'Short reminder'}</span>
            <span className="input-wrap input-wrap-textarea">
              <textarea
                value={text}
                rows={4}
                maxLength={maxText}
                placeholder={
                  kind === 'quote'
                    ? 'e.g. Discipline is choosing what you want most over what you want now.'
                    : 'e.g. Phone in the drawer for the first focus block.'
                }
                onChange={(event) => {
                  setText(event.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
                autoFocus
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
          <div>
            <span className="form-hint">
              {(kind === 'image' ? caption : text).trim().length}/{kind === 'image' ? 140 : maxText}
            </span>
          </div>
          <div className="modal-actions-right">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy || uploading}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || uploading}>
              {busy && <Loader2 size={15} className="spin" aria-hidden="true" />}
              Pin to board
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------- Goals page ------------------------------ */

export function GoalsPage() {
  const { notify } = useToast();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalsLoading, setGoalsLoading] = useState(true);
  const [goalsError, setGoalsError] = useState<string | null>(null);
  const [goalsRefresh, setGoalsRefresh] = useState(0);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newWhy, setNewWhy] = useState('');
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);

  const [pins, setPins] = useState<VisionPin[]>([]);
  const [pinsLoading, setPinsLoading] = useState(true);
  const [pinsError, setPinsError] = useState<string | null>(null);
  const [pinsRefresh, setPinsRefresh] = useState(0);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinStartKind, setPinStartKind] = useState<VisionPinKind>('quote');
  const [pinBusy, setPinBusy] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setGoalsLoading(true);
    setGoalsError(null);
    api<{ goals: Goal[] }>('/api/goals')
      .then((response) => {
        if (!cancelled) setGoals(response.goals);
      })
      .catch((error) => {
        if (!cancelled) setGoalsError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setGoalsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [goalsRefresh]);

  useEffect(() => {
    let cancelled = false;
    setPinsLoading(true);
    setPinsError(null);
    api<{ pins: VisionPin[] }>('/api/vision')
      .then((response) => {
        if (!cancelled) setPins(response.pins);
      })
      .catch((error) => {
        if (!cancelled) setPinsError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setPinsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pinsRefresh]);

  const totalSteps = goals.reduce((sum, goal) => sum + goal.milestones.length, 0);
  const doneSteps = goals.reduce(
    (sum, goal) => sum + goal.milestones.filter((step) => step.done).length,
    0
  );
  const overallPercent = totalSteps === 0 ? 0 : Math.round((doneSteps / totalSteps) * 100);

  function openGoalModal() {
    setNewTitle('');
    setNewWhy('');
    setGoalError(null);
    setGoalModalOpen(true);
  }

  function openPin(kind: VisionPinKind) {
    setPinStartKind(kind);
    setPinOpen(true);
  }

  async function createGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (goalBusy) return;
    const title = newTitle.trim();
    if (!title) {
      setGoalError('Enter a goal title.');
      return;
    }
    setGoalBusy(true);
    setGoalError(null);
    try {
      const response = await api<{ goal: Goal }>('/api/goals', {
        method: 'POST',
        body: { title, why: newWhy },
      });
      setGoals((current) => [...current, response.goal]);
      setGoalModalOpen(false);
      notify('Goal added. Add the first steps when you are ready.', 'success');
    } catch (error) {
      setGoalError(errorMessage(error));
    } finally {
      setGoalBusy(false);
    }
  }

  async function deletePin(pin: VisionPin) {
    if (pinBusy !== null) return;
    setPinBusy(pin.id);
    try {
      await api(`/api/vision/${pin.id}`, { method: 'DELETE' });
      setPins((current) => current.filter((entry) => entry.id !== pin.id));
      notify('Pin removed from the board.', 'default');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setPinBusy(null);
    }
  }

  return (
    <div className="page goals-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Direction</p>
          <h1 className="page-title">Goals &amp; Vision</h1>
          <p className="page-subtitle">
            Name what matters, break it into steps, and keep your reason and inspiration in sight.
          </p>
        </div>
        <div className="page-stats">
          <div className="page-stat">
            <span className="page-stat-value">{goals.length}</span>
            <span className="page-stat-label">{goals.length === 1 ? 'goal' : 'goals'}</span>
          </div>
          <div className="page-stat">
            <span className="page-stat-value">{totalSteps === 0 ? '—' : `${overallPercent}%`}</span>
            <span className="page-stat-label">steps done</span>
          </div>
        </div>
      </div>

      <section className="goals-section" aria-labelledby="top-goals-title">
        <div className="goals-section-head">
          <div>
            <h2 id="top-goals-title" className="goals-section-title">
              Top Goals
            </h2>
            <p className="goals-section-sub">
              Each goal keeps your why, tickable milestone steps with live progress, and a place for notes.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openGoalModal}>
            <Plus size={14} aria-hidden="true" />
            New goal
          </button>
        </div>

        {goalsLoading && goals.length === 0 ? (
          <div className="card">
            <p className="goals-state" role="status">
              <Loader2 size={15} className="spin" aria-hidden="true" />
              Loading goals…
            </p>
          </div>
        ) : goalsError && goals.length === 0 ? (
          <div className="card">
            <div className="nut-saved-state" role="alert">
              <span>{goalsError}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setGoalsRefresh((value) => value + 1)}
              >
                <RotateCw size={13} aria-hidden="true" />
                Try again
              </button>
            </div>
          </div>
        ) : goals.length === 0 ? (
          <div className="card">
            <div className="card-empty goals-empty">
              <span className="empty-icon" aria-hidden="true">
                <Target size={22} />
              </span>
              <p className="empty-title">No goals yet</p>
              <p className="empty-text">
                Start with one goal that matters this season. Add your why, then break it into small steps you can tick
                off.
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={openGoalModal}>
                <Plus size={14} aria-hidden="true" />
                Create your first goal
              </button>
            </div>
          </div>
        ) : (
          <div className="goal-grid">
            {goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                onUpdated={(next) =>
                  setGoals((current) => current.map((entry) => (entry.id === next.id ? next : entry)))
                }
                onDeleted={(id) => setGoals((current) => current.filter((entry) => entry.id !== id))}
              />
            ))}
          </div>
        )}
      </section>

      <section className="goals-section" aria-labelledby="vision-board-title">
        <div className="goals-section-head">
          <div>
            <h2 id="vision-board-title" className="goals-section-title">
              Vision &amp; Inspiration Board
            </h2>
            <p className="goals-section-sub">
              Pin quotes, short reminders and images that pull you toward the life you are building.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openPin('quote')}>
            <Plus size={14} aria-hidden="true" />
            Add pin
          </button>
        </div>

        {pinsLoading && pins.length === 0 ? (
          <div className="card">
            <p className="goals-state" role="status">
              <Loader2 size={15} className="spin" aria-hidden="true" />
              Loading your board…
            </p>
          </div>
        ) : pinsError && pins.length === 0 ? (
          <div className="card">
            <div className="nut-saved-state" role="alert">
              <span>{pinsError}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPinsRefresh((value) => value + 1)}
              >
                <RotateCw size={13} aria-hidden="true" />
                Try again
              </button>
            </div>
          </div>
        ) : pins.length === 0 ? (
          <div className="card">
            <div className="card-empty goals-empty">
              <span className="empty-icon" aria-hidden="true">
                <Sparkles size={22} />
              </span>
              <p className="empty-title">Your board is empty</p>
              <p className="empty-text">
                Pin a line you keep coming back to, a reminder for hard mornings, or an image of where you are headed.
              </p>
              <div className="goals-empty-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPin('quote')}>
                  <Quote size={13} aria-hidden="true" />
                  Pin a quote
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPin('image')}>
                  <ImagePlus size={13} aria-hidden="true" />
                  Pin an image
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="vision-board">
            {pins.map((pin) => (
              <article key={pin.id} className={`vision-pin vision-pin-${pin.kind}`}>
                <button
                  type="button"
                  className="vision-pin-del"
                  onClick={() => void deletePin(pin)}
                  disabled={pinBusy !== null}
                  aria-label="Remove pin"
                  title="Remove pin"
                >
                  {pinBusy === pin.id ? <Loader2 size={13} className="spin" /> : <X size={14} />}
                </button>
                {pin.kind === 'image' ? (
                  <>
                    <img
                      src={pin.imageUrl}
                      alt={pin.text || 'Inspiration board image'}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                    {pin.text && <p className="vision-pin-caption">{pin.text}</p>}
                  </>
                ) : pin.kind === 'quote' ? (
                  <>
                    <span className="vision-pin-label">
                      <Quote size={11} aria-hidden="true" />
                      Quote
                    </span>
                    <p className="vision-pin-text">{pin.text}</p>
                  </>
                ) : (
                  <>
                    <span className="vision-pin-label">
                      <Zap size={11} aria-hidden="true" />
                      Remember
                    </span>
                    <p className="vision-pin-text">{pin.text}</p>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <TimeCapsuleSection collapsible />

      {goalModalOpen && (
        <Modal
          open
          title="New goal"
          description="Give it a clear title and the reason that matters to you."
          onClose={() => {
            if (!goalBusy) setGoalModalOpen(false);
          }}
          size="md"
        >
          <form className="form-stack" onSubmit={createGoal} noValidate>
            <label className="field">
              <span className="field-label">Goal title</span>
              <span className="input-wrap">
                <input
                  type="text"
                  value={newTitle}
                  maxLength={120}
                  placeholder="e.g. Finish the first draft of my thesis"
                  onChange={(event) => {
                    setNewTitle(event.target.value);
                    if (goalError) setGoalError(null);
                  }}
                  disabled={goalBusy}
                  autoFocus
                />
              </span>
            </label>
            <label className="field">
              <span className="field-label">
                Why I want this <span className="field-optional">optional</span>
              </span>
              <span className="input-wrap input-wrap-textarea">
                <textarea
                  value={newWhy}
                  rows={3}
                  maxLength={500}
                  placeholder="What will this change for you? Why does it matter?"
                  onChange={(event) => {
                    setNewWhy(event.target.value);
                    if (goalError) setGoalError(null);
                  }}
                  disabled={goalBusy}
                />
              </span>
            </label>
            {goalError && (
              <div className="form-error" role="alert">
                {goalError}
              </div>
            )}
            <div className="modal-actions">
              <div />
              <div className="modal-actions-right">
                <button type="button" className="btn btn-secondary" onClick={() => setGoalModalOpen(false)} disabled={goalBusy}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={goalBusy || !newTitle.trim()}>
                  {goalBusy && <Loader2 size={15} className="spin" aria-hidden="true" />}
                  Add goal
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {pinOpen && (
        <PinComposer
          initialKind={pinStartKind}
          onClose={() => setPinOpen(false)}
          onCreated={(pin) => {
            setPins((current) => [pin, ...current]);
            setPinOpen(false);
            notify(
              pin.kind === 'image'
                ? 'Image pinned to your board.'
                : pin.kind === 'quote'
                  ? 'Quote pinned to your board.'
                  : 'Reminder pinned to your board.',
              'success'
            );
          }}
        />
      )}
    </div>
  );
}
