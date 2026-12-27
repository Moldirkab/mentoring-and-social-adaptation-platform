import type { MessageKey } from '../../i18n/I18nProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { Button } from '../ui';

/** Shown instead of a list while it loads, or when it could not be loaded. */
export function DirectoryStatus({ status, onRetry }: { status: 'loading' | MessageKey; onRetry: () => void }) {
  const { t } = useI18n();
  if (status === 'loading') return <p className="card" role="status">{t('common.loading')}</p>;
  return (
    <div className="card">
      <p className="form-error" role="alert">{t(status as MessageKey)}</p>
      <Button onClick={onRetry}>{t('actions.retry')}</Button>
    </div>
  );
}
