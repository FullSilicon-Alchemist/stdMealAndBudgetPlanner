import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../../api.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import {
  EmptyState,
  formatRs,
  getInitials,
  Spinner,
  StateBanner,
  StatusBadge,
} from '../ui/Primitives.jsx';

export function AdminWorkspace({ user, onNotify, onSessionExpired, onJumpToPending }) {
  const [q, setQ] = useState('');
  const [overOnly, setOverOnly] = useState(false);
  const debouncedQ = useDebounce(q, 240);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyUserId, setBusyUserId] = useState('');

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

  const loadOverview = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const res = await api.adminOverview(
          {
            q: debouncedQ.trim() || undefined,
            over: overOnly ? 'true' : undefined,
          },
          signal
        );
        setData(res);
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (!handleAuthErr(err)) setError(err.message || 'Could not load admin overview.');
      } finally {
        setLoading(false);
      }
    },
    [debouncedQ, overOnly, handleAuthErr]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadOverview(controller.signal);
    return () => controller.abort();
  }, [loadOverview]);

  const handleRoleToggle = async (target) => {
    const nextRole = target.role === 'admin' ? 'student' : 'admin';
    setBusyUserId(target.id);
    try {
      await api.setUserRole(target.id, nextRole);
      onNotify('success', `${target.displayName} is now a ${nextRole}.`);
      await loadOverview();
    } catch (err) {
      if (!handleAuthErr(err)) {
        onNotify('error', err.message || 'Could not update role.');
      }
    } finally {
      setBusyUserId('');
    }
  };

  if (loading && !data) {
    return (
      <section className="bento-card summary-loading">
        <Spinner label="Loading admin oversight dashboard…" />
      </section>
    );
  }

  if (error && !data) {
    return (
      <section className="bento-card">
        <StateBanner
          tone="error"
          title="Could not load admin dashboard"
          message={error}
          actionLabel="Try again"
          onAction={() => loadOverview()}
        />
      </section>
    );
  }

  const totals = data?.totals || { users: 0, meals: 0, ideas: { pending: 0, approved: 0, rejected: 0 }, overBudgetUsers: 0 };
  const rows = data?.users || [];

  return (
    <div className="workspace-stack">
      {/* Admin Platform KPIs */}
      <section className="kpi-grid kpi-grid-4" aria-label="Platform statistics">
        <div className="kpi-tile">
          <span className="kpi-label">Registered Accounts</span>
          <strong className="kpi-value">{totals.users}</strong>
          <span className="kpi-sub">Students &amp; administrators</span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">Planned Meals</span>
          <strong className="kpi-value">{totals.meals}</strong>
          <span className="kpi-sub">Active across all schedules</span>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">Pending Ideas</span>
          <strong className={`kpi-value ${totals.ideas.pending > 0 ? 'text-warn' : ''}`}>
            {totals.ideas.pending}
          </strong>
          <div className="kpi-action-row">
            <span className="kpi-sub">{totals.ideas.approved} approved</span>
            {totals.ideas.pending > 0 && (
              <button type="button" className="link-reset" onClick={onJumpToPending}>
                Review queue →
              </button>
            )}
          </div>
        </div>

        <div className="kpi-tile">
          <span className="kpi-label">Over-Budget Accounts</span>
          <strong className={`kpi-value ${totals.overBudgetUsers > 0 ? 'text-danger' : 'text-ok'}`}>
            {totals.overBudgetUsers}
          </strong>
          <span className="kpi-sub">Listed first below</span>
        </div>
      </section>

      {/* User Directory & Role Controls */}
      <section className="bento-card" aria-labelledby="admin-users-heading">
        <div className="section-toolbar">
          <div>
            <h2 id="admin-users-heading" className="section-title">
              Student Budget Health &amp; Roles
            </h2>
            <p className="section-subtitle">
              Role updates take effect immediately on the user&apos;s active session.
            </p>
          </div>
        </div>

        <div className="filter-panel">
          <div className="filter-row">
            <div className="filter-field filter-grow">
              <label htmlFor="admin-q" className="visually-hidden">
                Search accounts
              </label>
              <input
                id="admin-q"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search accounts by name or email…"
                maxLength={60}
              />
            </div>

            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={overOnly}
                onChange={(e) => setOverOnly(e.target.checked)}
              />
              <span>Over-budget only</span>
            </label>
          </div>
        </div>

        {error && <StateBanner tone="error" message={error} actionLabel="Retry" onAction={() => loadOverview()} />}

        {rows.length === 0 ? (
          <EmptyState
            title="No matching accounts"
            description="Adjust your search text or turn off the over-budget filter."
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setQ('');
                setOverOnly(false);
              }}
            >
              Reset filters
            </button>
          </EmptyState>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  <th scope="col">Role</th>
                  <th scope="col">Meals</th>
                  <th scope="col">Planned / Budget</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="col-right">
                    Access Control
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isSelf = row.id === user.id;
                  return (
                    <tr key={row.id}>
                      <td>
                        <div className="table-user">
                          <span className="avatar avatar-sm" aria-hidden="true">
                            {getInitials(row.displayName)}
                          </span>
                          <div>
                            <div className="table-user-name">
                              {row.displayName} {isSelf && <span className="you-tag">You</span>}
                            </div>
                            <div className="table-user-email">{row.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={row.role} />
                      </td>
                      <td>{row.meals}</td>
                      <td>
                        <div className="mini-meter-cell">
                          <span>
                            <strong>{formatRs(row.planned)}</strong> / {formatRs(row.weeklyBudget)} ({row.pctUsed}%)
                          </span>
                          <div className="mini-meter-track">
                            <div
                              className={`mini-meter-fill ${row.overBudget ? 'meter-over-budget' : 'meter-on-track'}`}
                              style={{ width: `${Math.min(100, row.pctUsed)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={row.overBudget ? 'over-budget' : 'on-track'} />
                      </td>
                      <td className="col-right">
                        {isSelf ? (
                          <span className="muted-label">Current admin</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busyUserId === row.id}
                            onClick={() => handleRoleToggle(row)}
                          >
                            {busyUserId === row.id
                              ? 'Updating…'
                              : row.role === 'admin'
                                ? 'Make student'
                                : 'Promote to admin'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
