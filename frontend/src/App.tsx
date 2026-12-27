import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useI18n, type MessageKey } from './i18n/I18nProvider';
import { ApplyRoute, HomeRedirect, Protected } from './components/routes';
import { CoordinatorsPage } from './pages/admin/CoordinatorsPage';
import { OrganisationsPage } from './pages/admin/OrganisationsPage';
import { ChildrenPage } from './pages/ChildrenPage';
import { GraduatePage } from './pages/GraduatePage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SetPasswordPage } from './pages/SetPasswordPage';

const TITLES: Record<string, MessageKey> = {
  '/apply': 'apply.title', '/graduates': 'graduate.title', '/login': 'auth.title', '/set-password': 'auth.setPasswordTitle', '/home': 'home.title',
  '/admin/organisations': 'admin.organisations', '/admin/coordinators': 'admin.coordinators',
  '/children': 'children.title',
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

export function App() {
  return (
    <>
      <RouteEffects />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/set-password" element={<SetPasswordPage />} />
          <Route path="/apply" element={<ApplyRoute />} />
          <Route path="/graduates" element={<GraduatePage />} />
          <Route path="/home" element={<Protected><HomePage /></Protected>} />
          <Route path="/admin/organisations" element={<Protected roles={['SYSTEM_ADMIN']}><OrganisationsPage /></Protected>} />
          <Route path="/admin/coordinators" element={<Protected roles={['SYSTEM_ADMIN']}><CoordinatorsPage /></Protected>} />
          <Route path="/children" element={<Protected roles={['ORPHANAGE_STAFF']}><ChildrenPage /></Protected>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
