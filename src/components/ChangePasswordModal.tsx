import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { api, errorMessage } from '../api';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface ChangePasswordModalProps {
  open: boolean;
  username: string;
  onClose: () => void;
}

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  disabled: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}

function PasswordField({ label, value, onChange, placeholder, autoComplete, disabled, inputRef }: PasswordFieldProps) {
  const [show, setShow] = useState(false);
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        <Lock size={16} className="input-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
        />
        <button
          type="button"
          className="input-action"
          onClick={() => setShow((valueNow) => !valueNow)}
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          tabIndex={-1}
          disabled={disabled}
        >
          {show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </span>
    </label>
  );
}

export function ChangePasswordModal({ open, username, onClose }: ChangePasswordModalProps) {
  const { notify } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setBusy(false);
    } else {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError(null);
      setBusy(false);
    }
  }, [open]);

  function requestClose() {
    if (!busy) onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Fill in all three password fields.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword.length > 200) {
      setError('New password must be 200 characters or fewer.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('New password must be different from your current password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api<{ ok: boolean }>('/api/auth/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      notify('Password updated. Other devices on this profile are signed out.', 'success', 4800);
      onClose();
    } catch (submitError) {
      setError(errorMessage(submitError));
      setBusy(false);
      currentRef.current?.focus();
    }
  }

  return (
    <Modal
      open={open}
      title="Change password"
      description={`Choose a new password for ${username}. Use at least 8 characters. A longer phrase is safer. Other devices signed in to this profile will be signed out.`}
      onClose={requestClose}
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
        <PasswordField
          label="Current password"
          value={currentPassword}
          onChange={(value) => {
            setCurrentPassword(value);
            if (error) setError(null);
          }}
          placeholder="Your current password"
          autoComplete="current-password"
          disabled={busy}
          inputRef={currentRef}
        />
        <PasswordField
          label="New password"
          value={newPassword}
          onChange={(value) => {
            setNewPassword(value);
            if (error) setError(null);
          }}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          disabled={busy}
        />
        <PasswordField
          label="Confirm new password"
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            if (error) setError(null);
          }}
          placeholder="Type the new password again"
          autoComplete="new-password"
          disabled={busy}
        />
        {error && (
          <div className="form-error" role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={requestClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? (
              <>
                <Loader2 size={15} className="spin" aria-hidden="true" />
                Updating…
              </>
            ) : (
              'Update password'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
