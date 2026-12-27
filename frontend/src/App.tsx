import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useI18n, type MessageKey } from './i18n/I18nProvider';
import { ApplyPage } from './pages/ApplyPage';
import { NotFoundPage } from './pages/NotFoundPage';

const TITLES: Record<string, MessageKey> = { '/apply': 'apply.title' };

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
          {/* Mentor registration is the only page so far. */}
          <Route path="/" element={<Navigate to="/apply" replace />} />
          <Route path="/apply" element={<ApplyPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
