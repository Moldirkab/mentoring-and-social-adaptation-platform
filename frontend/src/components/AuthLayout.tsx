import type { ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { PrinceOnPlanet } from './Illustrations';

/** Two columns: the illustration with a text (by default the name of the platform) on the left, a card with the form on the right. */
export function AuthLayout({ hero, children }: { hero?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="auth">
      <section className="auth-hero">
        <PrinceOnPlanet className="auth-illustration float" />
        {hero ?? (
          <>
            <p className="auth-name">{t('app.name')}</p>
            <p className="auth-tagline">{t('app.tagline')}</p>
          </>
        )}
      </section>
      <section className="card auth-card">{children}</section>
    </div>
  );
}
