import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api.js';
import { Dialog } from '../ui/Dialog.jsx';
import { DAYS, FieldError, formatRs, StateBanner, TYPES } from '../ui/Primitives.jsx';

export function MealFormModal({ open, onClose, initialMeal, defaultDay, defaultType, onSaved }) {
  const isEdit = Boolean(initialMeal?.id);

  const [name, setName] = useState('');
  const [day, setDay] = useState('Monday');
  const [type, setType] = useState('Breakfast');
  const [cost, setCost] = useState('');
  const [calories, setCalories] = useState('');
  const [prep, setPrep] = useState('0');
  const [replace, setReplace] = useState(false);

  const [slotStatus, setSlotStatus] = useState({ checking: false, existing: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});

  useEffect(() => {
    if (!open) return;
    setError('');
    setFields({});
    setReplace(false);
    if (initialMeal) {
      setName(initialMeal.name);
      setDay(initialMeal.day);
      setType(initialMeal.type);
      setCost(String(initialMeal.cost));
      setCalories(String(initialMeal.calories));
      setPrep(String(initialMeal.prep ?? 0));
    } else {
      setName('');
      setDay(defaultDay || 'Monday');
      setType(defaultType || 'Breakfast');
      setCost('');
      setCalories('');
      setPrep('0');
    }
  }, [open, initialMeal, defaultDay, defaultType]);

  // Live server slot-conflict check whenever day or meal type changes
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setSlotStatus({ checking: true, existing: null });

    api
      .checkSlot(day, type, controller.signal)
      .then((res) => {
        const sameAsEditing = isEdit && res.existing?.id === initialMeal.id;
        setSlotStatus({ checking: false, existing: sameAsEditing ? null : res.existing });
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setSlotStatus({ checking: false, existing: null });
        }
      });

    return () => controller.abort();
  }, [open, day, type, isEdit, initialMeal?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});

    const payload = {
      name,
      day,
      type,
      cost: cost === '' ? '' : Number(cost),
      calories: calories === '' ? '' : Number(calories),
      prep: prep === '' ? 0 : Number(prep),
      replace,
    };

    try {
      const saved = isEdit
        ? await api.updateMeal(initialMeal.id, payload)
        : await api.createMeal(payload);
      onSaved(saved, isEdit);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFields(err.fields || {});
        if (err.status === 409 && err.existing) {
          setSlotStatus({ checking: false, existing: err.existing });
        }
      } else {
        setError('Could not save meal. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit meal' : 'Add a meal to your plan'}
      subtitle="Each day and meal type holds one meal to prevent double-counting your budget."
    >
      {error && <StateBanner tone="error" message={error} />}

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="meal-name">Meal name</label>
          <input
            id="meal-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Daal chawal & salad"
            maxLength={40}
            required
            aria-invalid={Boolean(fields.name)}
          />
          <FieldError id="err-meal-name" message={fields.name} />
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor="meal-day">Day</label>
            <select
              id="meal-day"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              aria-invalid={Boolean(fields.day)}
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <FieldError id="err-meal-day" message={fields.day} />
          </div>

          <div className="field">
            <label htmlFor="meal-type">Meal type</label>
            <select
              id="meal-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              aria-invalid={Boolean(fields.type)}
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <FieldError id="err-meal-type" message={fields.type} />
          </div>
        </div>

        {/* Live slot availability indicator */}
        {slotStatus.checking ? (
          <p className="slot-hint">Checking {day} {type} slot…</p>
        ) : slotStatus.existing ? (
          <div className="slot-conflict-box" role="status">
            <p>
              <strong>Slot occupied:</strong> {day} {type} currently has{' '}
              <em>{slotStatus.existing.name}</em> ({formatRs(slotStatus.existing.cost)}).
            </p>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={replace}
                onChange={(e) => setReplace(e.target.checked)}
              />
              <span>Replace existing meal in this slot</span>
            </label>
          </div>
        ) : (
          <p className="slot-hint slot-free">✓ {day} {type} slot is open.</p>
        )}

        <div className="form-row-3">
          <div className="field">
            <label htmlFor="meal-cost">Cost (Rs)</label>
            <input
              id="meal-cost"
              type="number"
              min={0}
              max={5000}
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="150"
              required
              aria-invalid={Boolean(fields.cost)}
            />
            <FieldError id="err-meal-cost" message={fields.cost} />
          </div>

          <div className="field">
            <label htmlFor="meal-calories">Calories (kcal)</label>
            <input
              id="meal-calories"
              type="number"
              min={50}
              max={3000}
              value={calories}
              onChange={(e) => setCalories(e.target.value)}
              placeholder="550"
              required
              aria-invalid={Boolean(fields.calories)}
            />
            <FieldError id="err-meal-calories" message={fields.calories} />
          </div>

          <div className="field">
            <label htmlFor="meal-prep">Prep (min)</label>
            <input
              id="meal-prep"
              type="number"
              min={0}
              max={240}
              value={prep}
              onChange={(e) => setPrep(e.target.value)}
              placeholder="15"
              aria-invalid={Boolean(fields.prep)}
            />
            <FieldError id="err-meal-prep" message={fields.prep} />
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Add to plan'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
