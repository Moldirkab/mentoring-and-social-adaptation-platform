import { Link } from 'react-router-dom';
import { Fox } from '../components/Illustrations';
import { useI18n } from '../i18n/I18nProvider';

/** Placeholder until the registration form for graduates is built (MSAP-22). */
export function GraduatePage() {
  const { t } = useI18n();
  return (
    <section className="card center narrow">
      <Fox className="header-illustration" />
      <h1 tabIndex={-1} id="page-title">{t('graduate.title')}</h1>
      <p>{t('auth.registerGraduateText')}</p>
      <p>{t('graduate.soon')}</p>
      <Link to="/login" className="btn btn--primary">{t('actions.back')}</Link>
    </section>
  );
}
