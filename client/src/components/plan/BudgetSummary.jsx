import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api.js';
import {
  FieldError,
  formatRs,
  Spinner,
  StateBanner,
  StatusBadge,
  TypeBadge,
} from '../ui/Primitives.jsx';

const BUDGET_PRESETS = [1500, 2000, 2500, 3000];

export function BudgetSummary({
  summary,
  loading,
  error,
  onRetry,
  onBudgetSaved,
  onApplySwap,
  swappingId,
}) {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(summary?.budget ?? 2000));
  const [savingBudget, setSavingBudget] = useState(false);
  const [budgetError, setBudgetError] = useState('');

  useEffect(() => {
    if (summary?.budget !== undefined) {
      setBudgetInput(String(summary.budget));
    }
  }, [summary?.budget]);

  const handleSaveBudget = async (e) => {
    e.preventDefault();
    setSavingBudget(true);
    setBudgetError('');
    try {
      const data = await api.saveBudget(Number(budgetInput));
      setEditingBudget(false);
      onBudgetSaved(data.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setBudgetError(err.fields?.budget || err.message);
      } else {
        setBudgetError('Could not save budget.');
      }
    } finally {
      setSavingBudget(false);
    }
  };

  if (loading && !summary) {
    return (
      <section className="bento-card summary-loading" aria-busy="true">
        <Spinner label="Loading your weekly budget summary…" />
      </section>
    );
  }

  if (error && !summary) {
    return (
      <section className="bento-card">
        <StateBanner
          tone="error"
          title="Could not load weekly summary"
          message={error}
          actionLabel="Try again"
          onAction={onRetry}
        />
      </section>
    );
  }

  if (!summary) return null;

  const progressPct = Math.min(100, Math.max(0, summary.pctUsed));
  const maxDayCost = Math.max(summary.dailyAllowance, ...summary.days.map((d) => d.cost), 1);

  return (
    <section className="summary-section" aria-labelledby="summary-heading">
      <div className="bento-grid">
        {/* Hero Budget Meter Card */}
        <div className="bento-card bento-budget">
          <div className="card-head">
            <div>
              <h2 id="summary-heading" className="card-eyebrow">
                Weekly Budget Health
              </h2>
              <div className="hero-amount-row">
                <span className="hero-amount">{formatRs(summary.totals.cost)}</span>
                <span className="hero-of">of {formatRs(summary.budget)}</span>
              </div>
            </div>
            <StatusBadge status={summary.status} />
          </div>

          <div
            className="meter-track"
            role="progressbar"
            aria-valuenow={summary.pctUsed}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Budget used: ${summary.pctUsed}%`}
          >
            <div
              className={`meter-fill meter-${summary.status}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="meter-caption">
            <span>
              <strong>{summary.pctUsed}%</strong> planned across{' '}
              <strong>{summary.totals.meals}</strong> {summary.totals.meals === 1 ? 'meal' : 'meals'}
            </span>
            <span className={summary.remaining < 0 ? 'text-danger' : 'text-ok'}>
              {summary.remaining >= 0
                ? `${formatRs(summary.remaining)} remaining`
                : `${formatRs(Math.abs(summary.remaining))} over budget`}
            </span>
          </div>

          <div className="budget-controls no-print">
            {!editingBudget ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditingBudget(true)}
              >
                Adjust weekly budget
              </button>
            ) : (
              <form className="budget-inline-form" onSubmit={handleSaveBudget} noValidate>
                <div className="budget-input-row">
                  <label htmlFor="weekly-budget-input" className="visually-hidden">
                    Weekly budget in rupees
                  </label>
                  <div className="input-prefix-wrap">
                    <span className="input-prefix">Rs</span>
                    <input
                      id="weekly-budget-input"
                      type="number"
                      min={100}
                      max={100000}
                      step={50}
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                      aria-invalid={Boolean(budgetError)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingBudget}>
                    {savingBudget ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setEditingBudget(false);
                      setBudgetError('');
                      setBudgetInput(String(summary.budget));
                    }}
                  >
                    Cancel
                  </button>
                </div>
                <div className="preset-row">
                  {BUDGET_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className="chip-btn"
                      onClick={() => setBudgetInput(String(amt))}
                    >
                      {formatRs(amt)}
                    </button>
                  ))}
                </div>
                <FieldError id="err-budget" message={budgetError} />
              </form>
            )}
          </div>
        </div>

        {/* 4 Compact KPI Tiles */}
        <div className="kpi-grid">
          <div className="kpi-tile">
            <span className="kpi-label">Remaining</span>
            <strong className={`kpi-value ${summary.remaining < 0 ? 'text-danger' : 'text-ok'}`}>
              {summary.remaining < 0 ? `-${formatRs(Math.abs(summary.remaining))}` : formatRs(summary.remaining)}
            </strong>
            <span className="kpi-sub">Weekly balance</span>
          </div>
          <div className="kpi-tile">
            <span className="kpi-label">Daily Allowance</span>
            <strong className="kpi-value">{formatRs(summary.dailyAllowance)}</strong>
            <span className="kpi-sub">Budget ÷ 7 days</span>
          </div>
          <div className="kpi-tile">
            <span className="kpi-label">Avg. Calories</span>
            <strong className="kpi-value">{summary.avgCalories.toLocaleString()} kcal</strong>
            <span className="kpi-sub">Total {summary.totals.calories.toLocaleString()} kcal</span>
          </div>
          <div className="kpi-tile">
            <span className="kpi-label">Weekly Prep</span>
            <strong className="kpi-value">{summary.totals.prep} min</strong>
            <span className="kpi-sub">Across {summary.totals.meals} planned slots</span>
          </div>
        </div>

        {/* 7-Day Visual Spending Chart + Meal Type Split */}
        <div className="bento-card bento-chart">
          <div className="card-head">
            <h3 className="card-title">Daily Spending Breakdown</h3>
            <span className="card-meta">Target ≤ {formatRs(summary.dailyAllowance)}/day</span>
          </div>

          <div className="bar-chart" role="list" aria-label="Daily spending chart">
            {summary.days.map((d) => {
              const heightPct = Math.round((d.cost / maxDayCost) * 100);
              const overDay = d.cost > summary.dailyAllowance;
              return (
                <div key={d.day} className="bar-col" role="listitem">
                  <span className="bar-val">{d.cost > 0 ? `Rs ${d.cost}` : '—'}</span>
                  <div className="bar-track">
                    <div
                      className={`bar-fill ${overDay ? 'bar-over' : 'bar-ok'}`}
                      style={{ height: `${Math.max(d.cost > 0 ? 8 : 0, heightPct)}%` }}
                      title={`${d.day}: ${formatRs(d.cost)} (${d.meals} meals, ${d.calories} kcal)`}
                    />
                  </div>
                  <span className="bar-day">{d.day.slice(0, 3)}</span>
                </div>
              );
            })}
          </div>

          <div className="type-split-row">
            {summary.types.map((t) => (
              <div key={t.type} className="type-split-item">
                <TypeBadge type={t.type} />
                <span className="type-split-cost">{formatRs(t.cost)}</span>
                <span className="type-split-count">{t.meals}×</span>
              </div>
            ))}
          </div>
        </div>

        {/* Smart Budget-Swap Suggestions */}
        {summary.swaps?.length > 0 && (
          <div className="bento-card bento-swaps no-print">
            <div className="card-head">
              <div>
                <h3 className="card-title">Smart Budget Swaps</h3>
                <p className="card-meta">
                  Cheaper approved community ideas that fit your existing slots
                </p>
              </div>
            </div>
            <div className="swap-list">
              {summary.swaps.map((s) => (
                <div key={`${s.mealId}-${s.ideaId}`} className="swap-item">
                  <div className="swap-info">
                    <div className="swap-slot">
                      <span>{s.day}</span>
                      <span>·</span>
                      <TypeBadge type={s.type} />
                      <span className="swap-savings">Save {formatRs(s.savings)}</span>
                    </div>
                    <p className="swap-desc">
                      Replace <strong>{s.mealName}</strong> ({formatRs(s.currentCost)}) with{' '}
                      <strong>{s.ideaName}</strong> ({formatRs(s.ideaCost)})
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={swappingId === s.ideaId}
                    onClick={() => onApplySwap(s)}
                  >
                    {swappingId === s.ideaId ? 'Swapping…' : 'Swap meal'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
