import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../../api.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { Dialog } from '../ui/Dialog.jsx';
import {
  DAYS,
  EmptyState,
  FieldError,
  formatRs,
  SkeletonCards,
  StateBanner,
  StatusBadge,
  TypeBadge,
  TYPES,
} from '../ui/Primitives.jsx';

const DEFAULT_FILTERS = {
  q: '',
  type: 'all',
  tag: '',
  max: '',
  status: 'all',
  sort: 'popular',
  page: 1,
};

export function IdeasWorkspace({ user, initialStatusFilter = 'all', onNotify, onSessionExpired, onPendingChanged }) {
  const isAdmin = user.role === 'admin';
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, status: initialStatusFilter });
  const debouncedQ = useDebounce(filters.q, 240);
  const debouncedMax = useDebounce(filters.max, 240);

  const [ideas, setIdeas] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, pages: 1, tags: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create / edit idea modal
  const [editor, setEditor] = useState({ open: false, idea: null });
  const [form, setForm] = useState({
    name: '',
    type: 'Snack',
    cost: '',
    calories: '',
    prep: '0',
    tags: '',
    notes: '',
  });
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [formFields, setFormFields] = useState({});

  // Add-to-plan modal
  const [planModal, setPlanModal] = useState({ open: false, idea: null, day: 'Monday', replace: false, conflict: null });
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState('');

  // Admin review modal
  const [reviewModal, setReviewModal] = useState({ open: false, idea: null, status: 'approved', note: '' });
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const [deletingId, setDeletingId] = useState('');

  useEffect(() => {
    if (initialStatusFilter && initialStatusFilter !== 'all') {
      setFilters((f) => ({ ...f, status: initialStatusFilter, page: 1 }));
    }
  }, [initialStatusFilter]);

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

  const loadIdeas = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const data = await api.listIdeas(
          {
            q: debouncedQ.trim() || undefined,
            type: filters.type !== 'all' ? filters.type : undefined,
            tag: filters.tag || undefined,
            max: debouncedMax !== '' ? debouncedMax : undefined,
            status: filters.status !== 'all' ? filters.status : undefined,
            sort: filters.sort,
            page: filters.page,
            limit: 9,
          },
          signal
        );
        setIdeas(data.items);
        setMeta({ total: data.total, page: data.page, pages: data.pages, tags: data.tags || [] });
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (!handleAuthErr(err)) setError(err.message || 'Could not load meal ideas.');
      } finally {
        setLoading(false);
      }
    },
    [debouncedQ, debouncedMax, filters.type, filters.tag, filters.status, filters.sort, filters.page, handleAuthErr]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadIdeas(controller.signal);
    return () => controller.abort();
  }, [loadIdeas]);

  const openEditor = (idea = null) => {
    setFormError('');
    setFormFields({});
    if (idea) {
      setForm({
        name: idea.name,
        type: idea.type,
        cost: String(idea.cost),
        calories: String(idea.calories),
        prep: String(idea.prep ?? 0),
        tags: (idea.tags || []).join(', '),
        notes: idea.notes || '',
      });
    } else {
      setForm({ name: '', type: 'Snack', cost: '', calories: '', prep: '5', tags: '', notes: '' });
    }
    setEditor({ open: true, idea });
  };

  const handleSaveIdea = async (e) => {
    e.preventDefault();
    setFormBusy(true);
    setFormError('');
    setFormFields({});

    const payload = {
      name: form.name,
      type: form.type,
      cost: form.cost === '' ? '' : Number(form.cost),
      calories: form.calories === '' ? '' : Number(form.calories),
      prep: form.prep === '' ? 0 : Number(form.prep),
      tags: form.tags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      notes: form.notes,
    };

    try {
      const saved = editor.idea
        ? await api.updateIdea(editor.idea.id, payload)
        : await api.createIdea(payload);
      setEditor({ open: false, idea: null });
      onNotify(
        'success',
        editor.idea
          ? `Updated "${saved.name}".`
          : saved.status === 'approved'
            ? `Published "${saved.name}" to the community library.`
            : `Submitted "${saved.name}" for admin review.`
      );
      onPendingChanged?.();
      await loadIdeas();
    } catch (err) {
      if (!handleAuthErr(err)) {
        if (err instanceof ApiError) {
          setFormError(err.message);
          setFormFields(err.fields || {});
        } else {
          setFormError('Could not save idea.');
        }
      }
    } finally {
      setFormBusy(false);
    }
  };

  const handleDeleteIdea = async (idea) => {
    setDeletingId(idea.id);
    try {
      await api.deleteIdea(idea.id);
      onNotify('success', `Deleted "${idea.name}".`);
      onPendingChanged?.();
      await loadIdeas();
    } catch (err) {
      if (!handleAuthErr(err)) onNotify('error', err.message || 'Could not delete idea.');
    } finally {
      setDeletingId('');
    }
  };

  const handlePlanIdea = async (e) => {
    e.preventDefault();
    setPlanBusy(true);
    setPlanError('');
    try {
      const meal = await api.planIdea(planModal.idea.id, {
        day: planModal.day,
        replace: planModal.replace,
      });
      setPlanModal({ open: false, idea: null, day: 'Monday', replace: false, conflict: null });
      onNotify('success', `Added "${meal.name}" to ${meal.day} ${meal.type} in your plan!`);
      await loadIdeas();
    } catch (err) {
      if (!handleAuthErr(err)) {
        if (err instanceof ApiError && err.status === 409 && err.existing) {
          setPlanModal((prev) => ({ ...prev, conflict: err.existing }));
          setPlanError(err.message);
        } else {
          setPlanError(err.message || 'Could not add idea to your plan.');
        }
      }
    } finally {
      setPlanBusy(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setReviewBusy(true);
    setReviewError('');
    try {
      const updated = await api.reviewIdea(reviewModal.idea.id, {
        status: reviewModal.status,
        note: reviewModal.note,
      });
      setReviewModal({ open: false, idea: null, status: 'approved', note: '' });
      onNotify('success', `"${updated.name}" marked as ${updated.status}.`);
      onPendingChanged?.();
      await loadIdeas();
    } catch (err) {
      if (!handleAuthErr(err)) setReviewError(err.message || 'Could not save review.');
    } finally {
      setReviewBusy(false);
    }
  };

  const hasFilters =
    filters.q !== '' ||
    filters.type !== 'all' ||
    filters.tag !== '' ||
    filters.max !== '' ||
    filters.status !== 'all';

  return (
    <div className="workspace-stack">
      <section className="bento-card">
        <div className="section-toolbar">
          <div>
            <h2 className="section-title">Community Meal Ideas</h2>
            <p className="section-subtitle">
              {isAdmin
                ? 'Curate hostel-friendly recipes, moderate student submissions, and publish approved ideas.'
                : 'Discover affordable meals shared by students and add any approved idea straight to your week.'}
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => openEditor(null)}>
            + {isAdmin ? 'Publish idea' : 'Share an idea'}
          </button>
        </div>

        {/* Filters */}
        <div className="filter-panel" role="search" aria-label="Search meal ideas">
          <div className="filter-row">
            <div className="filter-field filter-grow">
              <label htmlFor="idea-q" className="visually-hidden">
                Search ideas
              </label>
              <input
                id="idea-q"
                type="search"
                value={filters.q}
                onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
                placeholder="Search by meal name, notes, or tag (e.g. exams, high protein)…"
                maxLength={40}
              />
            </div>

            <div className="filter-field">
              <label htmlFor="idea-type" className="visually-hidden">
                Meal type
              </label>
              <select
                id="idea-type"
                value={filters.type}
                onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value, page: 1 }))}
              >
                <option value="all">All types</option>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field filter-narrow">
              <label htmlFor="idea-max" className="visually-hidden">
                Max cost
              </label>
              <input
                id="idea-max"
                type="number"
                min={0}
                max={5000}
                value={filters.max}
                onChange={(e) => setFilters((f) => ({ ...f, max: e.target.value, page: 1 }))}
                placeholder="Max Rs"
              />
            </div>

            <div className="filter-field">
              <label htmlFor="idea-sort" className="visually-hidden">
                Sort ideas
              </label>
              <select
                id="idea-sort"
                value={filters.sort}
                onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value, page: 1 }))}
              >
                <option value="popular">Most planned</option>
                <option value="cost-asc">Lowest cost</option>
                <option value="cost-desc">Highest cost</option>
                <option value="calories-desc">Highest calories</option>
                <option value="newest">Newest first</option>
              </select>
            </div>
          </div>

          <div className="chip-bar">
            {['all', 'approved', 'pending', ...(isAdmin ? ['rejected'] : [])].map((st) => (
              <button
                key={st}
                type="button"
                className={filters.status === st ? 'filter-chip active' : 'filter-chip'}
                onClick={() => setFilters((f) => ({ ...f, status: st, page: 1 }))}
              >
                {st === 'all'
                  ? 'All visible'
                  : st === 'pending'
                    ? isAdmin
                      ? 'Pending review'
                      : 'My pending'
                    : st[0].toUpperCase() + st.slice(1)}
              </button>
            ))}

            {meta.tags.length > 0 && <span className="chip-divider" aria-hidden="true" />}

            {meta.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={filters.tag === tag ? 'tag-chip active' : 'tag-chip'}
                onClick={() =>
                  setFilters((f) => ({ ...f, tag: f.tag === tag ? '' : tag, page: 1 }))
                }
              >
                #{tag}
              </button>
            ))}

            {hasFilters && (
              <button
                type="button"
                className="link-reset"
                onClick={() => setFilters(DEFAULT_FILTERS)}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Content States */}
        {error ? (
          <StateBanner
            tone="error"
            title="Could not load meal ideas"
            message={error}
            actionLabel="Try again"
            onAction={() => loadIdeas()}
          />
        ) : loading && ideas.length === 0 ? (
          <SkeletonCards count={6} />
        ) : ideas.length === 0 ? (
          <EmptyState
            title="No meal ideas found"
            description={
              hasFilters
                ? 'No community ideas match your current filters.'
                : 'Be the first to share a budget-friendly hostel meal idea.'
            }
          >
            {hasFilters ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setFilters(DEFAULT_FILTERS)}
              >
                Clear filters
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => openEditor(null)}>
                + Share an idea
              </button>
            )}
          </EmptyState>
        ) : (
          <>
            <div className="idea-cards-grid">
              {ideas.map((idea) => (
                <article key={idea.id} className="idea-card">
                  <div className="meal-card-top">
                    <div className="meal-card-badges">
                      <TypeBadge type={idea.type} />
                      <StatusBadge status={idea.status} />
                    </div>
                    <span className="cost-pill">{formatRs(idea.cost)}</span>
                  </div>

                  <h3 className="meal-card-name">{idea.name}</h3>
                  {idea.notes && <p className="idea-notes">{idea.notes}</p>}

                  <div className="meal-card-meta">
                    <span>{idea.calories} kcal</span>
                    <span>·</span>
                    <span>{idea.prep > 0 ? `${idea.prep} min` : 'No cook'}</span>
                    <span>·</span>
                    <span>Planned {idea.timesPlanned}×</span>
                  </div>

                  {idea.tags?.length > 0 && (
                    <div className="idea-tags">
                      {idea.tags.map((t) => (
                        <span key={t} className="mini-tag">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}

                  {idea.reviewNote && (
                    <p className="review-note">Admin note: {idea.reviewNote}</p>
                  )}

                  <div className="idea-footer">
                    <span className="idea-author">By {idea.author?.displayName || 'Student'}</span>
                    <div className="idea-actions">
                      {idea.can.plan && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setPlanError('');
                            setPlanModal({ open: true, idea, day: 'Monday', replace: false, conflict: null });
                          }}
                        >
                          + Plan
                        </button>
                      )}
                      {idea.can.review && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setReviewError('');
                            setReviewModal({
                              open: true,
                              idea,
                              status: idea.status === 'rejected' ? 'approved' : idea.status === 'pending' ? 'approved' : 'rejected',
                              note: idea.reviewNote || '',
                            });
                          }}
                        >
                          Review
                        </button>
                      )}
                      {idea.can.edit && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => openEditor(idea)}
                        >
                          Edit
                        </button>
                      )}
                      {idea.can.delete && (
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          disabled={deletingId === idea.id}
                          onClick={() => handleDeleteIdea(idea)}
                        >
                          {deletingId === idea.id ? '…' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {meta.pages > 1 && (
              <nav className="pagination" aria-label="Meal ideas pagination">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={meta.page <= 1}
                  onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
                >
                  Previous
                </button>
                <span className="pagination-info">
                  Page {meta.page} of {meta.pages} ({meta.total} ideas)
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={meta.page >= meta.pages}
                  onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </section>

      {/* Submit / Edit Idea Modal */}
      <Dialog
        open={editor.open}
        onClose={() => setEditor({ open: false, idea: null })}
        title={editor.idea ? 'Edit meal idea' : isAdmin ? 'Publish a meal idea' : 'Share a meal idea'}
        subtitle={
          isAdmin
            ? 'Admin submissions are published directly as approved.'
            : 'Student submissions go to the admin review queue before appearing to everyone.'
        }
      >
        {formError && <StateBanner tone="error" message={formError} />}
        <form className="form-stack" onSubmit={handleSaveIdea} noValidate>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="idea-name-in">Meal name</label>
              <input
                id="idea-name-in"
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Peanut butter toast"
                maxLength={40}
                required
              />
              <FieldError id="err-i-name" message={formFields.name} />
            </div>

            <div className="field">
              <label htmlFor="idea-type-in">Meal type</label>
              <select
                id="idea-type-in"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <FieldError id="err-i-type" message={formFields.type} />
            </div>
          </div>

          <div className="form-row-3">
            <div className="field">
              <label htmlFor="idea-cost-in">Cost (Rs)</label>
              <input
                id="idea-cost-in"
                type="number"
                min={0}
                max={5000}
                value={form.cost}
                onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))}
                required
              />
              <FieldError id="err-i-cost" message={formFields.cost} />
            </div>
            <div className="field">
              <label htmlFor="idea-cal-in">Calories</label>
              <input
                id="idea-cal-in"
                type="number"
                min={50}
                max={3000}
                value={form.calories}
                onChange={(e) => setForm((f) => ({ ...f, calories: e.target.value }))}
                required
              />
              <FieldError id="err-i-cal" message={formFields.calories} />
            </div>
            <div className="field">
              <label htmlFor="idea-prep-in">Prep (min)</label>
              <input
                id="idea-prep-in"
                type="number"
                min={0}
                max={240}
                value={form.prep}
                onChange={(e) => setForm((f) => ({ ...f, prep: e.target.value }))}
              />
              <FieldError id="err-i-prep" message={formFields.prep} />
            </div>
          </div>

          <div className="field">
            <label htmlFor="idea-tags-in">Tags (comma-separated, up to 5)</label>
            <input
              id="idea-tags-in"
              type="text"
              value={form.tags}
              onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
              placeholder="budget, quick, high protein"
            />
            <FieldError id="err-i-tags" message={formFields.tags} />
          </div>

          <div className="field">
            <label htmlFor="idea-notes-in">Short note or hostel tip</label>
            <textarea
              id="idea-notes-in"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              maxLength={200}
              placeholder="Why is this great for students on a budget?"
            />
            <FieldError id="err-i-notes" message={formFields.notes} />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setEditor({ open: false, idea: null })}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={formBusy}>
              {formBusy ? 'Saving…' : editor.idea ? 'Save changes' : 'Submit idea'}
            </button>
          </div>
        </form>
      </Dialog>

      {/* Add Approved Idea to Plan Modal */}
      <Dialog
        open={planModal.open}
        onClose={() => setPlanModal({ open: false, idea: null, day: 'Monday', replace: false, conflict: null })}
        title={`Add "${planModal.idea?.name}" to your plan`}
        subtitle={
          planModal.idea
            ? `${planModal.idea.type} · ${formatRs(planModal.idea.cost)} · ${planModal.idea.calories} kcal`
            : ''
        }
        size="sm"
      >
        {planError && <StateBanner tone="error" message={planError} />}
        <form className="form-stack" onSubmit={handlePlanIdea}>
          <div className="field">
            <label htmlFor="plan-day-select">Choose day of the week</label>
            <select
              id="plan-day-select"
              value={planModal.day}
              onChange={(e) =>
                setPlanModal((p) => ({ ...p, day: e.target.value, conflict: null, replace: false }))
              }
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {planModal.conflict && (
            <div className="slot-conflict-box">
              <p>
                That slot currently holds <strong>{planModal.conflict.name}</strong> (
                {formatRs(planModal.conflict.cost)}).
              </p>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={planModal.replace}
                  onChange={(e) => setPlanModal((p) => ({ ...p, replace: e.target.checked }))}
                />
                <span>Replace existing meal</span>
              </label>
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                setPlanModal({ open: false, idea: null, day: 'Monday', replace: false, conflict: null })
              }
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={planBusy}>
              {planBusy ? 'Adding…' : 'Add to plan'}
            </button>
          </div>
        </form>
      </Dialog>

      {/* Admin Review Modal */}
      <Dialog
        open={reviewModal.open}
        onClose={() => setReviewModal({ open: false, idea: null, status: 'approved', note: '' })}
        title={`Review "${reviewModal.idea?.name}"`}
        subtitle="Approved ideas become visible to all students and eligible for Smart Budget Swaps."
        size="sm"
      >
        {reviewError && <StateBanner tone="error" message={reviewError} />}
        <form className="form-stack" onSubmit={handleReviewSubmit}>
          <div className="field">
            <label htmlFor="review-decision">Decision</label>
            <select
              id="review-decision"
              value={reviewModal.status}
              onChange={(e) => setReviewModal((r) => ({ ...r, status: e.target.value }))}
            >
              <option value="approved">Approve and publish</option>
              <option value="rejected">Reject submission</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="review-note">Moderator note (optional)</label>
            <input
              id="review-note"
              type="text"
              maxLength={160}
              value={reviewModal.note}
              onChange={(e) => setReviewModal((r) => ({ ...r, note: e.target.value }))}
              placeholder="e.g. Great affordable protein choice!"
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setReviewModal({ open: false, idea: null, status: 'approved', note: '' })}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={reviewBusy}>
              {reviewBusy ? 'Saving…' : 'Save decision'}
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
