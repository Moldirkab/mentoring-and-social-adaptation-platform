import { Link, Outlet } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';
import { Star } from './Illustrations';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Starfield } from './Starfield';

/** Shared shell: header with the brand and language menu, page content and footer. */
export function Layout() {
  const { t } = useI18n();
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
          <div className="topbar-tools">
            <LanguageSwitcher />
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
