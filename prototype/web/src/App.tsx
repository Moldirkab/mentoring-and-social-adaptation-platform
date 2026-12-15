import { useEffect, type ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Loading } from './components/ui';
import { useI18n, type MessageKey } from './i18n/I18nProvider';
import { useSession } from './state/AppState';
import type { Role } from './api/types';
import { SignInPage } from './pages/SignInPage';
import { ApplyPage } from './pages/ApplyPage';
import { HomePage } from './pages/HomePage';
import { ChatPage } from './pages/ChatPage';
import { MeetingsPage } from './pages/MeetingsPage';
import { GoalsPage } from './pages/GoalsPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { MatchingPage } from './pages/MatchingPage';
import { PairsPage } from './pages/PairsPage';
import { ComplaintsPage } from './pages/ComplaintsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotFoundPage } from './pages/NotFoundPage';

const TITLES: Record<string, MessageKey> = {
  '/': 'nav.home', '/signin': 'auth.title', '/apply': 'apply.title', '/chat': 'nav.chat', '/meetings': 'nav.meetings',
  '/goals': 'nav.goals', '/applications': 'nav.applications', '/matching': 'nav.matching', '/pairs': 'nav.pairs',
  '/complaints': 'nav.complaints', '/notifications': 'nav.notifications', '/profile': 'nav.profile',
};

/** Updates the document title and moves focus to the page heading after navigation. */
function RouteEffects() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  useEffect(() => {
    const key = TITLES[pathname];
    document.title = key ? `${t(key)} · ${t('app.name')}` : t('app.name');
  }, [pathname, t]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      // Do not steal focus from a field the user has already started typing in.
      if (document.activeElement?.closest('input, textarea, select')) return;
      document.getElementById('page-title')?.focus({ preventScroll: true });
    });
    window.scrollTo?.({ top: 0 });
    return () => cancelAnimationFrame(id);
  }, [pathname]);
  return null;
}

function RequireRole({ roles, children }: { roles?: Role[]; children: ReactElement }) {
  const { user, restoring } = useSession();
  const location = useLocation();
  if (restoring) return <Loading />;
  if (!user) return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <NotFoundPage forbidden />;
  return children;
}

export function App() {
  return (
    <>
      <RouteEffects />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/apply" element={<ApplyPage />} />
          <Route path="/" element={<RequireRole><HomePage /></RequireRole>} />
          <Route path="/chat" element={<RequireRole roles={['mentee', 'mentor']}><ChatPage /></RequireRole>} />
          <Route path="/meetings" element={<RequireRole roles={['mentee', 'mentor']}><MeetingsPage /></RequireRole>} />
          <Route path="/goals" element={<RequireRole roles={['mentee', 'mentor']}><GoalsPage /></RequireRole>} />
          <Route path="/applications" element={<RequireRole roles={['coordinator']}><ApplicationsPage /></RequireRole>} />
          <Route path="/matching" element={<RequireRole roles={['coordinator']}><MatchingPage /></RequireRole>} />
          <Route path="/pairs" element={<RequireRole roles={['coordinator']}><PairsPage /></RequireRole>} />
          <Route path="/complaints" element={<RequireRole roles={['coordinator']}><ComplaintsPage /></RequireRole>} />
          <Route path="/notifications" element={<RequireRole><NotificationsPage /></RequireRole>} />
          <Route path="/profile" element={<RequireRole><ProfilePage /></RequireRole>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
