import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, errorMessage } from '../api';
import { SUBJECT_COLORS, safeSubjectColor } from '../lib/study';
import type { StudyColor, StudySubject } from '../types';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface SubjectsModalProps {
  open: boolean;
  subjects: StudySubject[];
  onClose: () => void;
  onCreated: (subject: StudySubject) => void;
  onUpdated: (subject: StudySubject) => void;
  onDeleted: (id: number) => void;
}

function ColorSwatches({
  value,
  onChange,
  label,
  disabled,
}: {
  value: StudyColor;
  onChange: (color: StudyColor) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="subject-color-row" role="group" aria-label={label}>
      {SUBJECT_COLORS.map((color) => (
        <button
          key={color.key}
          type="button"
          className={`subject-color-dot ${value === color.key ? 'is-active' : ''}`}
          data-subject-color={color.key}
          aria-label={color.label}
          aria-pressed={value === color.key}
          title={color.label}
          onClick={() => onChange(color.key)}
          disabled={disabled}
        />
      ))}
    </div>
  );
}

export function SubjectsModal({
  open,
  subjects,
  onClose,
  onCreated,
  onUpdated,
  onDeleted,
}: SubjectsModalProps) {
  const { notify } = useToast();
  const [name, setName] = useState('');
  const [color, setColor] = useState<StudyColor>('sage');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<StudyColor>('sage');
  const [rowBusy, setRowBusy] = useState<number | 'save' | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      setEditingId(null);
      setRowBusy(null);
    }
  }, [open]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;
    const clean = name.trim();
    if (!clean) {
      setError('Give the subject a short name.');
      return;
    }
    setAdding(true);
    setError(null);
    try {
      const response = await api<{ subject: StudySubject }>('/api/subjects', {
        method: 'POST',
        body: { name: clean, color },
      });
      onCreated(response.subject);
      setName('');
      setColor(SUBJECT_COLORS[(SUBJECT_COLORS.findIndex((entry) => entry.key === color) + 1) % SUBJECT_COLORS.length].key);
    } catch (addError) {
      setError(errorMessage(addError));
    } finally {
      setAdding(false);
    }
  }

  function startEdit(subject: StudySubject) {
    setEditingId(subject.id);
    setEditName(subject.name);
    setEditColor(safeSubjectColor(subject.color));
    setError(null);
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>, subject: StudySubject) {
    event.preventDefault();
    if (rowBusy !== null) return;
    const clean = editName.trim();
    if (!clean) {
      setError('Give the subject a short name.');
      return;
    }
    setRowBusy('save');
    setError(null);
    try {
      const response = await api<{ subject: StudySubject }>(`/api/subjects/${subject.id}`, {
        method: 'PUT',
        body: { name: clean, color: editColor },
      });
      onUpdated(response.subject);
      setEditingId(null);
      notify('Subject updated.', 'success');
    } catch (editError) {
      setError(errorMessage(editError));
    } finally {
      setRowBusy(null);
    }
  }

  async function handleDelete(subject: StudySubject) {
    if (rowBusy !== null) return;
    setRowBusy(subject.id);
    setError(null);
    try {
      await api<{ ok: boolean }>(`/api/subjects/${subject.id}`, { method: 'DELETE' });
      onDeleted(subject.id);
      if (editingId === subject.id) setEditingId(null);
      notify('Subject removed. Saved sessions stay in your log.', 'default');
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setRowBusy(null);
    }
  }

  return (
    <Modal
      open={open}
      title="Subjects"
      description="Add your own subjects and give each one a color tag. Pick a subject on the timer before you start."
      onClose={onClose}
      size="md"
    >
      <form className="subject-add-form" onSubmit={handleAdd} noValidate>
        <label className="field field-grow">
          <span className="field-label">New subject</span>
          <span className="input-wrap">
            <input
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Organic chemistry"
              maxLength={40}
              aria-label="New subject name"
              disabled={adding}
              autoFocus
            />
          </span>
        </label>
        <div className="subject-add-colors">
          <span className="field-label">Color</span>
          <ColorSwatches value={color} onChange={setColor} label="New subject color" disabled={adding} />
        </div>
        <button type="submit" className="btn btn-primary btn-sm subject-add-btn" disabled={adding || !name.trim()}>
          {adding ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
          Add
        </button>
      </form>

      {error && (
        <div className="form-error subject-error" role="alert">
          {error}
        </div>
      )}

      {subjects.length === 0 ? (
        <div className="subject-manage-empty">
          <p className="empty-text">No subjects yet. Add one above. It starts empty on purpose.</p>
        </div>
      ) : (
        <ul className="subject-manage-list">
          {subjects.map((subject) => {
            const editing = editingId === subject.id;
            const busy = rowBusy === subject.id || rowBusy === 'save';
            return (
              <li key={subject.id} className="subject-manage-row" data-subject-color={safeSubjectColor(subject.color)}>
                {editing ? (
                  <form className="subject-edit-form" onSubmit={(event) => void handleSaveEdit(event, subject)}>
                    <div className="subject-edit-line">
                      <span className="subject-dot" aria-hidden="true" />
                      <span className="input-wrap subject-edit-input">
                        <input
                          type="text"
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          maxLength={40}
                          aria-label={`Edit subject name for ${subject.name}`}
                          disabled={busy}
                        />
                      </span>
                      <button
                        type="submit"
                        className="icon-btn icon-btn-sm"
                        aria-label="Save subject"
                        title="Save"
                        disabled={busy}
                      >
                        {busy ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        aria-label="Cancel edit"
                        title="Cancel"
                        onClick={() => setEditingId(null)}
                        disabled={busy}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    </div>
                    <ColorSwatches value={editColor} onChange={setEditColor} label={`Color for ${subject.name}`} disabled={busy} />
                  </form>
                ) : (
                  <>
                    <span className="subject-dot" aria-hidden="true" />
                    <span className="subject-manage-name">{subject.name}</span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label={`Edit ${subject.name}`}
                      title="Edit subject"
                      onClick={() => startEdit(subject)}
                      disabled={rowBusy !== null}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm subject-delete"
                      aria-label={`Delete ${subject.name}`}
                      title="Delete subject"
                      onClick={() => void handleDelete(subject)}
                      disabled={rowBusy !== null}
                    >
                      {rowBusy === subject.id ? (
                        <Loader2 size={14} className="spin" aria-hidden="true" />
                      ) : (
                        <Trash2 size={14} aria-hidden="true" />
                      )}
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
