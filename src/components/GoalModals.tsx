import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { api, errorMessage } from '../api';
import { formatNum } from '../lib/date';
import type { DayBundle, DayResponse, Settings } from '../types';
import { Modal } from './Modal';
import { useToast } from './Toast';

export type GoalEditor = 'water' | 'reading' | 'screen' | 'nutrition' | null;

interface GoalModalProps {
  date: string;
  settings: Settings;
  onClose: () => void;
  onSaved: (day: DayBundle) => void;
}

function ModalActions({
  busy,
  canRemove,
  onRemove,
  onClose,
}: {
  busy: boolean;
  canRemove: boolean;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-actions">
      <div>
        {canRemove && (
          <button type="button" className="btn btn-quiet btn-danger-text" onClick={onRemove} disabled={busy}>
            Remove goal
          </button>
        )}
      </div>
      <div className="modal-actions-right">
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy && <Loader2 size={15} className="spin" aria-hidden="true" />}
          Save goal
        </button>
      </div>
    </div>
  );
}

function useGoalSave(date: string, onSaved: (day: DayBundle) => void, onClose: () => void, successMessage: string) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(patch: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api<DayResponse>('/api/settings', {
        method: 'PUT',
        body: { date, ...patch },
      });
      onSaved(response.day);
      notify(successMessage, 'success');
      onClose();
    } catch (saveError) {
      setError(errorMessage(saveError));
      setBusy(false);
    }
  }

  return { busy, error, setError, save };
}

export function WaterGoalModal({ date, settings, onClose, onSaved }: GoalModalProps) {
  const [unit, setUnit] = useState<'glasses' | 'ml'>(settings.waterUnit ?? 'glasses');
  const [goal, setGoal] = useState(
    settings.waterGoal !== null ? String(settings.waterGoal) : settings.waterUnit === 'ml' ? '2000' : '8'
  );
  const [glass, setGlass] = useState(String(settings.glassMl || 250));
  const { busy, error, setError, save } = useGoalSave(date, onSaved, onClose, 'Water goal updated.');

  function switchUnit(next: 'glasses' | 'ml') {
    if (next === unit) return;
    const currentGoal = Number(goal);
    const currentGlass = Number(glass);
    if (Number.isFinite(currentGoal) && Number.isFinite(currentGlass) && currentGlass > 0) {
      if (next === 'ml') setGoal(String(Math.round(currentGoal * currentGlass)));
      else setGoal(String(Math.max(1, Math.round(currentGoal / currentGlass))));
    }
    setUnit(next);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const goalNumber = Number(goal);
    const glassNumber = Number(glass);
    if (unit === 'glasses') {
      if (!Number.isInteger(goalNumber) || goalNumber < 1 || goalNumber > 40) {
        setError('Enter a whole number of glasses between 1 and 40.');
        return;
      }
      if (!Number.isInteger(glassNumber) || glassNumber < 50 || glassNumber > 2000) {
        setError('Glass size must be a whole number between 50 and 2000 ml.');
        return;
      }
    } else if (!Number.isInteger(goalNumber) || goalNumber < 50 || goalNumber > 20000) {
      setError('Enter a water goal between 50 and 20000 ml.');
      return;
    }
    await save({ waterUnit: unit, waterGoal: goalNumber, glassMl: glassNumber });
  }

  const goalNumber = Number(goal);
  const glassNumber = Number(glass);
  const previewMl =
    Number.isFinite(goalNumber) && Number.isFinite(glassNumber)
      ? unit === 'ml'
        ? goalNumber
        : goalNumber * glassNumber
      : null;

  return (
    <Modal
      open
      title="Water goal"
      description="Choose how you like to measure hydration. Quick-add buttons will follow this unit."
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <span className="field-label">Track water in</span>
          <div className="segmented" role="group" aria-label="Water unit">
            <button
              type="button"
              className={unit === 'glasses' ? 'is-active' : ''}
              aria-pressed={unit === 'glasses'}
              onClick={() => switchUnit('glasses')}
            >
              Glasses
            </button>
            <button
              type="button"
              className={unit === 'ml' ? 'is-active' : ''}
              aria-pressed={unit === 'ml'}
              onClick={() => switchUnit('ml')}
            >
              Milliliters
            </button>
          </div>
        </div>

        <label className="field">
          <span className="field-label">{unit === 'glasses' ? 'Daily glasses' : 'Daily water (ml)'}</span>
          <span className="input-wrap">
            <input
              type="number"
              inputMode="numeric"
              min={unit === 'glasses' ? 1 : 50}
              max={unit === 'glasses' ? 40 : 20000}
              step={unit === 'glasses' ? 1 : 50}
              value={goal}
              onChange={(event) => {
                setGoal(event.target.value);
                if (error) setError(null);
              }}
              autoFocus
            />
            <span className="input-suffix">{unit === 'glasses' ? 'glasses' : 'ml'}</span>
          </span>
        </label>

        {unit === 'glasses' && (
          <label className="field">
            <span className="field-label">Milliliters per glass</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="numeric"
                min={50}
                max={2000}
                step={10}
                value={glass}
                onChange={(event) => {
                  setGlass(event.target.value);
                  if (error) setError(null);
                }}
              />
              <span className="input-suffix">ml</span>
            </span>
          </label>
        )}

        {previewMl !== null && previewMl > 0 && (
          <p className="form-hint">
            {unit === 'glasses'
              ? `${goalNumber} glasses × ${glassNumber} ml = ${previewMl.toLocaleString()} ml per day.`
              : `${goalNumber.toLocaleString()} ml per day. Quick add buttons use 250 ml steps.`}
          </p>
        )}

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <ModalActions
          busy={busy}
          canRemove={settings.waterGoal !== null}
          onRemove={() => {
            const glassNumber = Number(glass);
            const safeGlass =
              Number.isInteger(glassNumber) && glassNumber >= 50 && glassNumber <= 2000
                ? glassNumber
                : settings.glassMl;
            void save({ waterUnit: null, waterGoal: null, glassMl: safeGlass });
          }}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}

function ReadingGoalModal({ date, settings, onClose, onSaved }: GoalModalProps) {
  const [goal, setGoal] = useState(settings.readingGoal !== null ? String(settings.readingGoal) : '20');
  const { busy, error, setError, save } = useGoalSave(date, onSaved, onClose, 'Reading goal updated.');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const number = Number(goal);
    if (!Number.isInteger(number) || number < 1 || number > 2000) {
      setError('Enter a whole number of pages between 1 and 2000.');
      return;
    }
    await save({ readingGoal: number });
  }

  return (
    <Modal open title="Reading goal" description="Set a daily page target. Every page you log counts toward it." onClose={onClose}>
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span className="field-label">Pages per day</span>
          <span className="input-wrap">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={2000}
              step={1}
              value={goal}
              onChange={(event) => {
                setGoal(event.target.value);
                if (error) setError(null);
              }}
              autoFocus
            />
            <span className="input-suffix">pages</span>
          </span>
        </label>
        <p className="form-hint">A little reading each day adds up faster than you think.</p>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <ModalActions
          busy={busy}
          canRemove={settings.readingGoal !== null}
          onRemove={() => void save({ readingGoal: null })}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}

function ScreenGoalModal({ date, settings, onClose, onSaved }: GoalModalProps) {
  const [hours, setHours] = useState(
    settings.screenGoalMin !== null ? formatNum(settings.screenGoalMin / 60, 2) : '2'
  );
  const { busy, error, setError, save } = useGoalSave(date, onSaved, onClose, 'Screen time limit updated.');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const number = Number(hours);
    if (!Number.isFinite(number) || number < 0.25 || number > 24) {
      setError('Enter a daily limit between 0.25 and 24 hours.');
      return;
    }
    const minutes = Math.round(number * 60);
    if (minutes < 15 || minutes > 1440) {
      setError('Enter a daily limit between 15 minutes and 24 hours.');
      return;
    }
    await save({ screenGoalMin: minutes });
  }

  return (
    <Modal
      open
      title="Screen time limit"
      description="Set the most screen time you want in a day. The goal is met when your logged time is at or under it."
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span className="field-label">Daily limit</span>
          <span className="input-wrap">
            <input
              type="number"
              inputMode="decimal"
              min={0.25}
              max={24}
              step={0.25}
              value={hours}
              onChange={(event) => {
                setHours(event.target.value);
                if (error) setError(null);
              }}
              autoFocus
            />
            <span className="input-suffix">hours</span>
          </span>
        </label>
        <p className="form-hint">Example: 2 hours means 2.0 or less keeps the goal complete.</p>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <ModalActions
          busy={busy}
          canRemove={settings.screenGoalMin !== null}
          onRemove={() => void save({ screenGoalMin: null })}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}

function NutritionGoalModal({ date, settings, onClose, onSaved }: GoalModalProps) {
  const [calories, setCalories] = useState(settings.calorieGoal !== null ? String(settings.calorieGoal) : '');
  const [protein, setProtein] = useState(settings.proteinGoal !== null ? String(settings.proteinGoal) : '');
  const [carbs, setCarbs] = useState(settings.carbsGoal !== null ? String(settings.carbsGoal) : '');
  const [fats, setFats] = useState(settings.fatsGoal !== null ? String(settings.fatsGoal) : '');
  const { busy, error, setError, save } = useGoalSave(date, onSaved, onClose, 'Nutrition goals updated.');
  const canRemove =
    settings.calorieGoal !== null ||
    settings.proteinGoal !== null ||
    settings.carbsGoal !== null ||
    settings.fatsGoal !== null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const calorieNumber = Number(calories);
    const proteinNumber = Number(protein);
    if (calories.trim() === '' || !Number.isInteger(calorieNumber) || calorieNumber < 500 || calorieNumber > 15000) {
      setError('Enter a daily calorie goal between 500 and 15000 kcal.');
      return;
    }
    if (protein.trim() === '' || !Number.isInteger(proteinNumber) || proteinNumber < 10 || proteinNumber > 500) {
      setError('Enter a daily protein goal between 10 and 500 g.');
      return;
    }
    const carbsNumber = carbs.trim() === '' ? null : Number(carbs);
    if (carbsNumber !== null && (!Number.isInteger(carbsNumber) || carbsNumber < 0 || carbsNumber > 1000)) {
      setError('Carbs must be a whole number between 0 and 1000 g, or left blank.');
      return;
    }
    const fatsNumber = fats.trim() === '' ? null : Number(fats);
    if (fatsNumber !== null && (!Number.isInteger(fatsNumber) || fatsNumber < 0 || fatsNumber > 500)) {
      setError('Fats must be a whole number between 0 and 500 g, or left blank.');
      return;
    }
    await save({
      calorieGoal: calorieNumber,
      proteinGoal: proteinNumber,
      carbsGoal: carbsNumber,
      fatsGoal: fatsNumber,
    });
  }

  return (
    <Modal
      open
      title="Nutrition goals"
      description="Set your daily calorie and protein goals. Carbs and fats are optional."
      onClose={onClose}
      size="md"
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field-row">
          <label className="field">
            <span className="field-label">Calories</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="numeric"
                min={500}
                max={15000}
                step={1}
                value={calories}
                placeholder="2000"
                onChange={(event) => {
                  setCalories(event.target.value);
                  if (error) setError(null);
                }}
                autoFocus
              />
              <span className="input-suffix">kcal</span>
            </span>
          </label>
          <label className="field">
            <span className="field-label">Protein</span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="numeric"
                min={10}
                max={500}
                step={1}
                value={protein}
                placeholder="120"
                onChange={(event) => {
                  setProtein(event.target.value);
                  if (error) setError(null);
                }}
              />
              <span className="input-suffix">g</span>
            </span>
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            <span className="field-label">
              Carbs <span className="field-optional">Optional</span>
            </span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                step={1}
                value={carbs}
                placeholder="250"
                onChange={(event) => {
                  setCarbs(event.target.value);
                  if (error) setError(null);
                }}
              />
              <span className="input-suffix">g</span>
            </span>
          </label>
          <label className="field">
            <span className="field-label">
              Fats <span className="field-optional">Optional</span>
            </span>
            <span className="input-wrap">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={500}
                step={1}
                value={fats}
                placeholder="70"
                onChange={(event) => {
                  setFats(event.target.value);
                  if (error) setError(null);
                }}
              />
              <span className="input-suffix">g</span>
            </span>
          </label>
        </div>
        <p className="form-hint">Calories and protein feed your Overview progress bar. Carbs and fats add detail to your daily macro bars.</p>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <ModalActions
          busy={busy}
          canRemove={canRemove}
          onRemove={() =>
            void save({ calorieGoal: null, proteinGoal: null, carbsGoal: null, fatsGoal: null, nutritionGoal: null })
          }
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}

export const GoalModals = {
  Water: WaterGoalModal,
  Reading: ReadingGoalModal,
  Screen: ScreenGoalModal,
  Nutrition: NutritionGoalModal,
};
