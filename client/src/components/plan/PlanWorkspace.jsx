import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../../api.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { Dialog } from '../ui/Dialog.jsx';
import {
  DAYS,
  EmptyState,
  formatRs,
  SkeletonCards,
  StateBanner,
  TypeBadge,
  TYPES,
} from '../ui/Primitives.jsx';
import { BudgetSummary } from './BudgetSummary.jsx';
import { MealFormModal } from './MealFormModal.jsx';

const DEFAULT_FILTERS = {
  q: '',
  day: 'all',
  type: 'all',
  max: '',
  sort: 'week',
};

export function PlanWorkspace({ user, onUserUpdated, onNotify, onSessionExpired }) {
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const [meals, setMeals] = useState([]);
  const [allTotal, setAllTotal] = useState(0);
  const [mealsLoading, setMealsLoading] = useState(true);
  const [mealsError, setMealsError] = useState('');

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const debouncedQ = useDebounce(filters.q, 240);
  const debouncedMax = useDebounce(filters.max, 240);

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'grid'
  const [formState, setFormState] = useState({ open: false, meal: null, day: 'Monday', type: 'Breakfast' });
  const [confirmClear, setConfirmClear] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [swappingId, setSwappingId] = useState('');

  const handleAuthErr = useCallback(
    (err) => {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired();
        return true;
      }
      return false;
    },
    [onSessionExpired]
  );

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const data = await api.getSummary();
      setSummary(data);
    } catch (err) {
      if (!handleAuthErr(err)) {
        setSummaryError(err.message || 'Could not load summary.');
      }
    } finally {
      setSummaryLoading(false);
    }
  }, [handleAuthErr]);

  const loadMeals = useCallback(
    async (signal) => {
      setMealsLoading(true);
      setMealsError('');
      try {
        const params = {
          q: debouncedQ.trim() || undefined,
          day: filters.day !== 'all' ? filters.day : undefined,
          type: filters.type !== 'all' ? filters.type : undefined,
          max: debouncedMax !== '' ? debouncedMax : undefined,
          sort: filters.sort,
        };
        const data = await api.listMeals(params, signal);
        setMeals(data.items);
        setAllTotal(data.allTotal ?? data.total);
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (!handleAuthErr(err)) {
          setMealsError(err.message || 'Could not load meals.');
        }
      } finally {
        setMealsLoading(false);
      }
    },
    [debouncedQ, debouncedMax, filters.day, filters.type, filters.sort, handleAuthErr]
  );

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    const controller = new AbortController();
    loadMeals(controller.signal);
    return () => controller.abort();
  }, [loadMeals]);

  const refreshAll = async () => {
    await Promise.all([loadSummary(), loadMeals()]);
  };

  const hasActiveFilters =
    filters.q !== '' || filters.day !== 'all' || filters.type !== 'all' || filters.max !== '';

  const openAddModal = (day = 'Monday', type = 'Breakfast') => {
    setFormState({ open: true, meal: null, day, type });
  };

  const openEditModal = (meal) => {
    setFormState({ open: true, meal, day: meal.day, type: meal.type });
  };

  const handleMealSaved = async (saved, isEdit) => {
    setFormState((prev) => ({ ...prev, open: false }));
    onNotify('success', isEdit ? `Updated "${saved.name}".` : `Added "${saved.name}" to ${saved.day} ${saved.type}.`);
    await refreshAll();
  };

  const handleDeleteMeal = async (meal) => {
    setBusyAction(`del-${meal.id}`);
    try {
      await api.deleteMeal(meal.id);
      onNotify('success', `Removed "${meal.name}" from your plan.`);
      await refreshAll();
    } catch (err) {
      if (!handleAuthErr(err)) {
        onNotify('error', err.message || 'Could not remove meal.');
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleResetSample = async () => {
    setBusyAction('sample');
    try {
      await api.resetSampleMeals();
      setFilters(DEFAULT_FILTERS);
      onNotify('success', 'Restored the 10 sample student meals.');
      await refreshAll();
    } catch (err) {
      if (!handleAuthErr(err)) {
        onNotify('error', err.message || 'Could not restore sample meals.');
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleClearAll = async () => {
    setBusyAction('clear');
    try {
      const res = await api.clearAllMeals();
      setConfirmClear(false);
      onNotify('success', `Cleared ${res.deleted} meal${res.deleted === 1 ? '' : 's'} from your plan.`);
      await refreshAll();
    } catch (err) {
      if (!handleAuthErr(err)) {
        onNotify('error', err.message || 'Could not clear meal plan.');
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleApplySwap = async (swap) => {
    setSwappingId(swap.ideaId);
    try {
      await api.planIdea(swap.ideaId, { day: swap.day, replace: true });
      onNotify(
        'success',
        `Swapped ${swap.day} ${swap.type} to "${swap.ideaName}" — saved ${formatRs(swap.savings)}!`
      );
      await refreshAll();
    } catch (err) {
      if (!handleAuthErr(err)) {
        onNotify('error', err.message || 'Could not swap meal.');
      }
    } finally {
      setSwappingId('');
    }
  };

  // Lookup map for Weekly Grid view
  const slotMap = new Map(meals.map((m) => [`${m.day}|${m.type}`, m]));

  return (
    <div className="workspace-stack">
      <div className="print-only print-header">
        <h1>Weekly Meal &amp; Budget Plan — {user.displayName}</h1>
        {summary && (
          <p>
            Budget: {formatRs(summary.budget)} · Planned: {formatRs(summary.totals.cost)} · Remaining:{' '}
            {formatRs(summary.remaining)} · Total Calories: {summary.totals.calories.toLocaleString()} kcal
          </p>
        )}
      </div>

      <BudgetSummary
        summary={summary}
        loading={summaryLoading}
        error={summaryError}
        onRetry={loadSummary}
        onBudgetSaved={(updatedUser) => {
          onUserUpdated(updatedUser);
          onNotify('success', `Weekly budget updated to ${formatRs(updatedUser.weeklyBudget)}.`);
          loadSummary();
        }}
        onApplySwap={handleApplySwap}
        swappingId={swappingId}
      />

      {/* Meal Planner Toolbar + Filter Bar + Grid/List */}
      <section className="bento-card" aria-labelledby="meals-heading">
        <div className="section-toolbar">
          <div>
            <h2 id="meals-heading" className="section-title">
              Weekly Meal Plan
            </h2>
            <p className="section-subtitle">
              {mealsLoading
                ? 'Refreshing meals…'
                : `Showing ${meals.length} of ${allTotal} planned ${allTotal === 1 ? 'meal' : 'meals'}`}
            </p>
          </div>

          <div className="toolbar-actions no-print">
            <div className="view-toggle" role="group" aria-label="Meal plan layout">
              <button
                type="button"
                className={viewMode === 'list' ? 'toggle-btn active' : 'toggle-btn'}
                onClick={() => setViewMode('list')}
              >
                Cards
              </button>
              <button
                type="button"
                className={viewMode === 'grid' ? 'toggle-btn active' : 'toggle-btn'}
                onClick={() => setViewMode('grid')}
              >
                Weekly Grid
              </button>
            </div>

            <button type="button" className="btn btn-primary" onClick={() => openAddModal()}>
              + Add meal
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
              Print
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={busyAction === 'sample'}
              onClick={handleResetSample}
            >
              {busyAction === 'sample' ? 'Resetting…' : 'Reset sample'}
            </button>
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              disabled={allTotal === 0 || busyAction === 'clear'}
              onClick={() => setConfirmClear(true)}
            >
              Clear all
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="filter-panel no-print" role="search" aria-label="Filter meals">
          <div className="filter-row">
            <div className="filter-field filter-grow">
              <label htmlFor="filter-q" className="visually-hidden">
                Search meals
              </label>
              <input
                id="filter-q"
                type="search"
                value={filters.q}
                onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                placeholder="Search meals by name (e.g. chai, roti, biryani)…"
                maxLength={40}
              />
            </div>

            <div className="filter-field">
              <label htmlFor="filter-day" className="visually-hidden">
                Filter by day
              </label>
              <select
                id="filter-day"
                value={filters.day}
                onChange={(e) => setFilters((f) => ({ ...f, day: e.target.value }))}
              >
                <option value="all">All days</option>
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field filter-narrow">
              <label htmlFor="filter-max" className="visually-hidden">
                Max cost in Rs
              </label>
              <input
                id="filter-max"
                type="number"
                min={0}
                max={5000}
                value={filters.max}
                onChange={(e) => setFilters((f) => ({ ...f, max: e.target.value }))}
                placeholder="Max Rs"
              />
            </div>

            <div className="filter-field">
              <label htmlFor="filter-sort" className="visually-hidden">
                Sort meals
              </label>
              <select
                id="filter-sort"
                value={filters.sort}
                onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}
              >
                <option value="week">Week order</option>
                <option value="cost-asc">Lowest cost</option>
                <option value="cost-desc">Highest cost</option>
                <option value="calories-desc">Highest calories</option>
              </select>
            </div>
          </div>

          <div className="chip-bar">
            <button
              type="button"
              className={filters.type === 'all' ? 'filter-chip active' : 'filter-chip'}
              onClick={() => setFilters((f) => ({ ...f, type: 'all' }))}
            >
              All types
            </button>
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className={filters.type === t ? 'filter-chip active' : 'filter-chip'}
                onClick={() => setFilters((f) => ({ ...f, type: t }))}
              >
                {t}
              </button>
            ))}
            {hasActiveFilters && (
              <button
                type="button"
                className="link-reset"
                onClick={() => setFilters(DEFAULT_FILTERS)}
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* List / Grid Content States */}
        {mealsError ? (
          <StateBanner
            tone="error"
            title="Could not load your meal plan"
            message={mealsError}
            actionLabel="Try again"
            onAction={() => loadMeals()}
          />
        ) : mealsLoading && meals.length === 0 ? (
          <SkeletonCards count={6} />
        ) : meals.length === 0 ? (
          hasActiveFilters ? (
            <EmptyState
              title="No meals match these filters"
              description="Try clearing your search term, day, meal type, or maximum cost filter."
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setFilters(DEFAULT_FILTERS)}
              >
                Clear filters
              </button>
            </EmptyState>
          ) : (
            <EmptyState
              title="Your weekly plan is empty"
              description="Add your first hostel meal or restore the 10 student sample meals to get started right away."
            >
              <button type="button" className="btn btn-primary" onClick={() => openAddModal()}>
                + Add first meal
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleResetSample}>
                Load 10 sample meals
              </button>
            </EmptyState>
          )
        ) : viewMode === 'grid' ? (
          <div className="week-grid-scroll">
            <table className="week-grid">
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  {TYPES.map((t) => (
                    <th key={t} scope="col">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((day) => (
                  <tr key={day}>
                    <th scope="row" className="week-day-cell">
                      {day}
                    </th>
                    {TYPES.map((type) => {
                      const meal = slotMap.get(`${day}|${type}`);
                      return (
                        <td key={type} className="week-slot-cell">
                          {meal ? (
                            <div className={`grid-meal-chip type-border-${type.toLowerCase()}`}>
                              <button
                                type="button"
                                className="grid-meal-main"
                                onClick={() => openEditModal(meal)}
                              >
                                <span className="grid-meal-name">{meal.name}</span>
                                <span className="grid-meal-meta">
                                  {formatRs(meal.cost)} · {meal.calories} kcal
                                </span>
                              </button>
                              <button
                                type="button"
                                className="grid-meal-del no-print"
                                onClick={() => handleDeleteMeal(meal)}
                                disabled={busyAction === `del-${meal.id}`}
                                aria-label={`Remove ${meal.name}`}
                                title="Remove meal"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="grid-empty-btn no-print"
                              onClick={() => openAddModal(day, type)}
                              aria-label={`Add ${day} ${type}`}
                            >
                              + Add
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="meal-cards-grid">
            {meals.map((meal) => (
              <article key={meal.id} className="meal-card">
                <div className="meal-card-top">
                  <div className="meal-card-badges">
                    <TypeBadge type={meal.type} />
                    <span className="day-pill">{meal.day}</span>
                  </div>
                  <span className="cost-pill">{formatRs(meal.cost)}</span>
                </div>

                <h3 className="meal-card-name">{meal.name}</h3>

                <div className="meal-card-meta">
                  <span>{meal.calories} kcal</span>
                  <span>·</span>
                  <span>{meal.prep > 0 ? `${meal.prep} min prep` : 'Ready / no prep'}</span>
                  {meal.sourceIdea && (
                    <>
                      <span>·</span>
                      <span className="source-tag">Community idea</span>
                    </>
                  )}
                </div>

                <div className="meal-card-actions no-print">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openEditModal(meal)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    disabled={busyAction === `del-${meal.id}`}
                    onClick={() => handleDeleteMeal(meal)}
                  >
                    {busyAction === `del-${meal.id}` ? 'Removing…' : 'Remove'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <MealFormModal
        open={formState.open}
        onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
        initialMeal={formState.meal}
        defaultDay={formState.day}
        defaultType={formState.type}
        onSaved={handleMealSaved}
      />

      <Dialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear entire meal plan?"
        subtitle="This will permanently remove all meals from your weekly schedule. You can always restore sample meals later."
        size="sm"
      >
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmClear(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busyAction === 'clear'}
            onClick={handleClearAll}
          >
            {busyAction === 'clear' ? 'Clearing…' : 'Yes, clear all meals'}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
