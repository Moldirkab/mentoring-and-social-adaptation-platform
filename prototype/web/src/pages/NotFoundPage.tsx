import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';
import { Planet } from '../components/Illustrations';

export function NotFoundPage({ forbidden = false }: { forbidden?: boolean }) {
  const { t } = useI18n();
  return (
    <section className="card center narrow">
      <Planet size={120} className="float" />
      <h1 tabIndex={-1} id="page-title">{t(forbidden ? 'notFound.forbiddenTitle' : 'notFound.title')}</h1>
      <p>{t(forbidden ? 'notFound.forbiddenText' : 'notFound.text')}</p>
      <Link to="/" className="btn btn--primary">{t('notFound.home')}</Link>
    </section>
  );
}
