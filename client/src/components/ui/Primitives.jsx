export const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export function formatRs(amount) {
  const num = Number(amount || 0);
  return `Rs ${num.toLocaleString('en-PK')}`;
}

export function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export function Spinner({ label = 'Loading…', inline = false }) {
  return (
    <span className={inline ? 'spinner-wrap inline' : 'spinner-wrap'} role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div className="skeleton-grid" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skel skel-pill" />
          <div className="skel skel-title" />
          <div className="skel skel-line" />
          <div className="skel skel-footer" />
        </div>
      ))}
    </div>
  );
}

export function StateBanner({ tone = 'info', title, message, actionLabel, onAction, onDismiss }) {
  if (!message && !title) return null;
  const role = tone === 'error' ? 'alert' : 'status';
  return (
    <div className={`state-banner tone-${tone}`} role={role} aria-live="polite">
      <div className="state-banner-body">
        {title && <strong className="state-banner-title">{title}</strong>}
        {message && <p className="state-banner-text">{message}</p>}
      </div>
      <div className="state-banner-actions">
        {actionLabel && onAction && (
          <button type="button" className="btn btn-sm btn-secondary" onClick={onAction}>
            {actionLabel}
          </button>
        )}
        {onDismiss && (
          <button type="button" className="icon-btn icon-btn-sm" onClick={onDismiss} aria-label="Dismiss message">
            ×
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, description, children }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon" aria-hidden="true">
        {icon || (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 11h18M5 11a7 7 0 0 0 14 0" />
            <path d="M8 7c0-1.5 1.5-2.5 4-2.5S16 5.5 16 7" />
          </svg>
        )}
      </div>
      <h3 className="empty-state-title">{title}</h3>
      {description && <p className="empty-state-desc">{description}</p>}
      {children && <div className="empty-state-actions">{children}</div>}
    </div>
  );
}

export function TypeBadge({ type }) {
  const slug = String(type || '').toLowerCase();
  return <span className={`type-badge type-${slug}`}>{type}</span>;
}

export function StatusBadge({ status }) {
  const map = {
    'on-track': { label: 'On track', cls: 'badge-ok' },
    'near-limit': { label: 'Near limit', cls: 'badge-warn' },
    'over-budget': { label: 'Over budget', cls: 'badge-danger' },
    approved: { label: 'Approved', cls: 'badge-ok' },
    pending: { label: 'Pending review', cls: 'badge-warn' },
    rejected: { label: 'Rejected', cls: 'badge-danger' },
    admin: { label: 'Admin', cls: 'badge-indigo' },
    student: { label: 'Student', cls: 'badge-neutral' },
  };
  const info = map[status] || { label: status, cls: 'badge-neutral' };
  return <span className={`status-badge ${info.cls}`}>{info.label}</span>;
}

export function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} className="field-error" role="alert">
      {message}
    </p>
  );
}
