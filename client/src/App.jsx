import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api.js';
import { useTheme } from './hooks/useTheme.js';
import { Header } from './components/Header.jsx';
import { AuthView } from './components/AuthView.jsx';
import { PlanWorkspace } from './components/plan/PlanWorkspace.jsx';
import { IdeasWorkspace } from './components/ideas/IdeasWorkspace.jsx';
import { AdminWorkspace } from './components/admin/AdminWorkspace.jsx';
import { Spinner, StateBanner } from './components/ui/Primitives.jsx';

export default function App() {
  const { mode: themeMode, cycleTheme } = useTheme();

  const [bootState, setBootState] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [bootError, setBootError] = useState('');
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('plan');
  const [ideasInitialStatus, setIdeasInitialStatus] = useState('all');
  const [pendingCount, setPendingCount] = useState(0);

  const [toast, setToast] = useState(null);
  const [authNotice, setAuthNotice] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const toastTimer = useRef(null);

  const notify = useCallback((tone, message) => {
    window.clearTimeout(toastTimer.current);
    setToast({ tone, message });
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const refreshPendingCount = useCallback(async (currentUser) => {
    if (!currentUser || currentUser.role !== 'admin') {
      setPendingCount(0);
      return;
    }
    try {
      const res = await api.listIdeas({ status: 'pending', limit: 1 });
      setPendingCount(res.total || 0);
    } catch {
      // non-critical badge update
    }
  }, []);

  const boot = useCallback(async () => {
    setBootState('loading');
    setBootError('');
    try {
      const data = await api.me();
      setUser(data.user);
      setBootState('ready');
      refreshPendingCount(data.user);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setBootState('ready');
      } else {
        setBootError(err.message || 'Unable to connect to the server.');
        setBootState('error');
      }
    }
  }, [refreshPendingCount]);

  useEffect(() => {
    boot();
    return () => window.clearTimeout(toastTimer.current);
  }, [boot]);

  const handleAuthenticated = (authedUser) => {
    setUser(authedUser);
    setAuthNotice(null);
    setActiveTab('plan');
    notify('success', `Welcome back, ${authedUser.displayName}!`);
    refreshPendingCount(authedUser);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await api.logout();
    } catch {
      // even if network glitches, clear local session state
    } finally {
      setLoggingOut(false);
      setUser(null);
      setPendingCount(0);
      setActiveTab('plan');
      setToast(null);
      setAuthNotice({ tone: 'success', message: 'You have been signed out safely.' });
    }
  };

  const handleSessionExpired = useCallback(() => {
    setUser(null);
    setPendingCount(0);
    setActiveTab('plan');
    setAuthNotice({
      tone: 'error',
      message: 'Your session expired. Please sign in again to continue.',
    });
  }, []);

  const handleSelectTab = (tab) => {
    if (tab !== 'ideas') setIdeasInitialStatus('all');
    setActiveTab(tab);
  };

  const handleJumpToPending = () => {
    setIdeasInitialStatus('pending');
    setActiveTab('ideas');
  };

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <Header
        user={user}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        pendingCount={pendingCount}
        themeMode={themeMode}
        onCycleTheme={cycleTheme}
        onLogout={handleLogout}
        loggingOut={loggingOut}
      />

      <main id="main-content" className="container main-content">
        {toast && (
          <div className="toast-region no-print">
            <StateBanner
              tone={toast.tone}
              message={toast.message}
              onDismiss={() => setToast(null)}
            />
          </div>
        )}

        {bootState === 'loading' ? (
          <div className="boot-card">
            <Spinner label="Connecting to the server…" />
          </div>
        ) : bootState === 'error' ? (
          <div className="boot-card">
            <StateBanner
              tone="error"
              title="Cannot reach the planner server"
              message={bootError}
              actionLabel="Try again"
              onAction={boot}
            />
          </div>
        ) : !user ? (
          <AuthView
            notice={authNotice}
            onDismissNotice={() => setAuthNotice(null)}
            onAuthenticated={handleAuthenticated}
          />
        ) : activeTab === 'ideas' ? (
          <IdeasWorkspace
            user={user}
            initialStatusFilter={ideasInitialStatus}
            onNotify={notify}
            onSessionExpired={handleSessionExpired}
            onPendingChanged={() => refreshPendingCount(user)}
          />
        ) : activeTab === 'admin' && user.role === 'admin' ? (
          <AdminWorkspace
            user={user}
            onNotify={notify}
            onSessionExpired={handleSessionExpired}
            onJumpToPending={handleJumpToPending}
          />
        ) : (
          <PlanWorkspace
            user={user}
            onUserUpdated={setUser}
            onNotify={notify}
            onSessionExpired={handleSessionExpired}
          />
        )}
      </main>
    </div>
  );
}
