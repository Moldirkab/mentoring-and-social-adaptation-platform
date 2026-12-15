import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useApi, useSession, useToast } from '../state/AppState';
import type { Role } from '../api/types';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Starfield } from './Starfield';
import { Star } from './Illustrations';
import { ConfirmDialog, Toasts } from './ui';

export interface NavItem { to: string; key: MessageKey; roles: Role[] }

export const NAV: NavItem[] = [
  { to: '/', key: 'nav.home', roles: ['mentee', 'mentor', 'coordinator'] },
  { to: '/chat', key: 'nav.chat', roles: ['mentee', 'mentor'] },
  { to: '/meetings', key: 'nav.meetings', roles: ['mentee', 'mentor'] },
  { to: '/goals', key: 'nav.goals', roles: ['mentee', 'mentor'] },
  { to: '/applications', key: 'nav.applications', roles: ['coordinator'] },
  { to: '/matching', key: 'nav.matching', roles: ['coordinator'] },
  { to: '/pairs', key: 'nav.pairs', roles: ['coordinator'] },
  { to: '/complaints', key: 'nav.complaints', roles: ['coordinator'] },
];

function Brand() {
  const { t } = useI18n();
  return (
    <NavLink to="/" className="brand">
      <span className="brand-mark" aria-hidden="true"><Star size={20} /></span>
      <span className="brand-name">{t('app.name')}</span>
    </NavLink>
  );
}

/** Shared shell: header with navigation, language menu, notifications and account menu. */
export function Layout() {
  const { t } = useI18n();
  const { user, signOut, unread } = useSession();
  const { toast } = useToast();
  const api = useApi();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenuOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!accountRef.current?.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setAccountOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  const items = user ? NAV.filter((n) => n.roles.includes(user.role)) : [];

  return (
    <div className="app">
      <Starfield />
      <a href="#main" className="skip-link">{t('a11y.skipToContent')}</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          {user && (
            <button
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="main-nav"
              onClick={() => setMenuOpen((o) => !o)}
            >
              <span aria-hidden="true">☰</span>
              <span className="visually-hidden">{t('a11y.menu')}</span>
            </button>
          )}
          {user && (
            <nav id="main-nav" className={`nav${menuOpen ? ' nav--open' : ''}`} aria-label={t('a11y.mainNav')}>
              {items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} className="nav-link">
                  {t(item.key)}
                </NavLink>
              ))}
            </nav>
          )}
          <div className="topbar-tools">
            {user && (
              <NavLink to="/notifications" className="icon-button" aria-label={t('notifications.bell', { count: unread })}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 002.4-2h-4.8a2.5 2.5 0 002.4 2zm7-6V11a7 7 0 00-5.5-6.8V3a1.5 1.5 0 00-3 0v1.2A7 7 0 005 11v5l-2 2v1h18v-1z" /></svg>
                {unread > 0 && <span className="icon-badge" aria-hidden="true">{unread}</span>}
              </NavLink>
            )}
            <LanguageSwitcher />
            {user && (
              <div className="account" ref={accountRef}>
                <button type="button" className="account-button" aria-haspopup="menu" aria-expanded={accountOpen} onClick={() => setAccountOpen((o) => !o)}>
                  <span className="avatar" aria-hidden="true">{user.name.slice(0, 1)}</span>
                  <span className="account-name">{user.name}</span>
                </button>
                {accountOpen && (
                  <div className="account-menu" role="menu">
                    <p className="account-role">{t(`role.${user.role}` as MessageKey)}</p>
                    <button type="button" role="menuitem" onClick={() => navigate('/profile')}>{t('nav.profile')}</button>
                    <button type="button" role="menuitem" onClick={() => { setAccountOpen(false); setConfirmSignOut(true); }}>{t('auth.signOut')}</button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="prototype-banner" role="note">
        <strong>{t('prototype.badge')}</strong> {t('prototype.banner')}
        {api.simulateErrors && <span className="prototype-banner-warn"> {t('prototype.errorsOn')}</span>}
      </div>

      <main id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="footer">
        <p>{t('footer.text')}</p>
      </footer>

      <Toasts />
      <ConfirmDialog
        open={confirmSignOut}
        title={t('auth.signOutTitle')}
        text={t('auth.signOutText')}
        confirmLabel={t('auth.signOut')}
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false);
          signOut();
          toast('info', t('auth.signedOut'));
          navigate('/signin');
        }}
      />
    </div>
  );
}
