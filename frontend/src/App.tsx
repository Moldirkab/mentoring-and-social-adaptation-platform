import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useI18n, type MessageKey } from './i18n/I18nProvider';
import { GRADUATE_ROLES, HomeRedirect, MENTOR_ROLES, Protected, RegistrationRoute } from './components/routes';
import { ApplyPage } from './pages/ApplyPage';
import { ApplicationPage } from './pages/coordinator/ApplicationPage';
import { ApplicationsPage } from './pages/coordinator/ApplicationsPage';
import { AccountsPage } from './pages/admin/AccountsPage';
import { OrganisationsPage } from './pages/admin/OrganisationsPage';
import { ChildrenPage } from './pages/ChildrenPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { GraduatePage } from './pages/GraduatePage';
import { HomePage } from './pages/HomePage';
import { InvitationPage } from './pages/InvitationPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SetPasswordPage } from './pages/SetPasswordPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

const TITLES: Record<string, MessageKey> = {
  '/apply': 'apply.title', '/graduates': 'graduate.title', '/login': 'auth.title', '/set-password': 'auth.setPasswordTitle', '/invitation': 'invitation.title',
  '/verify-email': 'verify.title', '/forgot-password': 'auth.forgot', '/reset-password': 'reset.title', '/home': 'home.title',
  '/admin/organisations': 'admin.organisations', '/admin/coordinators': 'admin.coordinators', '/admin/staff': 'admin.staff',
  '/children': 'children.title', '/applications': 'review.title',
};

/** Updates the document title and moves focus to the page heading after navigation. */
function RouteEffects() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  useEffect(() => {
    const key = TITLES[pathname] ?? (pathname.startsWith('/applications/') ? 'review.application' : undefined);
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
          <Route path="/apply" element={<RegistrationRoute roles={MENTOR_ROLES}><ApplyPage /></RegistrationRoute>} />
          <Route path="/graduates" element={<RegistrationRoute roles={GRADUATE_ROLES}><GraduatePage /></RegistrationRoute>} />
          <Route path="/invitation" element={<InvitationPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/home" element={<Protected><HomePage /></Protected>} />
          <Route path="/admin/organisations" element={<Protected roles={['SYSTEM_ADMIN']}><OrganisationsPage /></Protected>} />
          <Route path="/admin/coordinators" element={<Protected roles={['SYSTEM_ADMIN']}><AccountsPage key="coordinators" kind="coordinators" /></Protected>} />
          <Route path="/admin/staff" element={<Protected roles={['SYSTEM_ADMIN']}><AccountsPage key="staff" kind="staff" /></Protected>} />
          <Route path="/applications" element={<Protected roles={['NGO_COORDINATOR']}><ApplicationsPage /></Protected>} />
          <Route path="/applications/:kind/:id" element={<Protected roles={['NGO_COORDINATOR']}><ApplicationPage /></Protected>} />
          <Route path="/children" element={<Protected roles={['ORPHANAGE_STAFF']}><ChildrenPage /></Protected>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
