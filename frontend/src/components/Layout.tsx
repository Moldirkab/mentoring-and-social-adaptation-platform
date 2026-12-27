import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useMentorApi } from '../api/mentorApi';
import { useI18n } from '../i18n/I18nProvider';
import { Star } from './Illustrations';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Starfield } from './Starfield';

/** Shared shell: header with the brand and language menu, page content and footer. */
export function Layout() {
  const { t } = useI18n();
  const api = useMentorApi();
  const { session } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const signOut = () => {
    navigate('/login');
    api.signOut();
  };

  return (
    <div className="app">
      <Starfield />
      <a href="#main" className="skip-link">{t('a11y.skipToContent')}</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden="true"><Star size={20} /></span>
            <span className="brand-name">{t('app.name')}</span>
          </Link>
          {session?.role === 'SYSTEM_ADMIN' && !session.mustChangePassword && (
            <nav className="nav" aria-label={t('nav.label')}>
              <NavLink to="/admin/organisations">{t('admin.organisations')}</NavLink>
              <NavLink to="/admin/coordinators">{t('admin.coordinators')}</NavLink>
              <NavLink to="/admin/staff">{t('admin.staffNav')}</NavLink>
            </nav>
          )}
          <div className="topbar-tools">
            <LanguageSwitcher />
            {session && <button type="button" className="lang-button" onClick={signOut}>{t('auth.signOut')}</button>}
            {!session && pathname !== '/login' && <Link to="/login" className="lang-button topbar-link">{t('auth.signIn')}</Link>}
          </div>
        </div>
      </header>

      <div className="test-banner" role="note">
        <strong>{t('app.testBadge')}</strong> {t('app.testBanner')}
      </div>

      <main id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="footer">
        <p>{t('footer.text')}</p>
      </footer>
    </div>
  );
}
