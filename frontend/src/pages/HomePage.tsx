import { useAuth } from '../api/mentorApi';
import { Fox } from '../components/Illustrations';
import { Badge } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

/** Shown to roles that do not have their own pages yet. */
export function HomePage() {
  const { t } = useI18n();
  const { session } = useAuth();
  return (
    <section className="card center narrow">
      <Fox className="header-illustration" />
      <h1 tabIndex={-1} id="page-title">{t('home.title')}</h1>
      {session?.role && <p><Badge tone="lavender">{t(`role.${session.role}`)}</Badge></p>}
      <p>{t('home.text')}</p>
    </section>
  );
}
