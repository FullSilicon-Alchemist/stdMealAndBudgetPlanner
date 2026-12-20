import { getInitials, StatusBadge } from './ui/Primitives.jsx';

const THEME_LABELS = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
};

export function Header({ user, activeTab, onSelectTab, pendingCount, themeMode, onCycleTheme, onLogout, loggingOut }) {
  return (
    <header className="topbar no-print">
      <div className="container topbar-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 13h16a8 8 0 0 1-16 0Z" />
              <path d="M12 4v4" />
              <path d="M8.5 6.5 10 8.5" />
              <path d="M15.5 6.5 14 8.5" />
            </svg>
          </div>
          <h1 className="brand-title">Student Meal &amp; Budget Planner</h1>
        </div>

        {user && (
          <nav className="nav-pills" aria-label="Primary workspace navigation">
            <button
              type="button"
              className={activeTab === 'plan' ? 'nav-pill active' : 'nav-pill'}
              aria-current={activeTab === 'plan' ? 'page' : undefined}
              onClick={() => onSelectTab('plan')}
            >
              My Plan
            </button>
            <button
              type="button"
              className={activeTab === 'ideas' ? 'nav-pill active' : 'nav-pill'}
              aria-current={activeTab === 'ideas' ? 'page' : undefined}
              onClick={() => onSelectTab('ideas')}
            >
              Meal Ideas
              {user.role === 'admin' && pendingCount > 0 && (
                <span className="pill-count" aria-label={`${pendingCount} pending review`}>
                  {pendingCount}
                </span>
              )}
            </button>
            {user.role === 'admin' && (
              <button
                type="button"
                className={activeTab === 'admin' ? 'nav-pill active' : 'nav-pill'}
                aria-current={activeTab === 'admin' ? 'page' : undefined}
                onClick={() => onSelectTab('admin')}
              >
                Admin
              </button>
            )}
          </nav>
        )}

        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onCycleTheme}
            title="Switch color theme (Auto / Light / Dark)"
          >
            <span aria-hidden="true">{themeMode === 'dark' ? '☾' : themeMode === 'light' ? '☀' : '◐'}</span>
            <span>{THEME_LABELS[themeMode]}</span>
          </button>

          {user && (
            <>
              <div className="user-chip" title={user.email}>
                <span className="avatar" aria-hidden="true">
                  {getInitials(user.displayName)}
                </span>
                <div className="user-chip-meta">
                  <span className="user-chip-name">{user.displayName}</span>
                  <StatusBadge status={user.role} />
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onLogout}
                disabled={loggingOut}
              >
                {loggingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
