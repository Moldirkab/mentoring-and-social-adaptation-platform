import { useRef, useState } from 'react';
import type { TemporaryPassword } from '../../api/adminApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { Button, Modal } from '../ui';

/** Shows a temporary password. It closes only with the button, because the password cannot be shown again. */
export function PasswordDialog({ title, login, loginLabel = 'fields.email', password, onClose }: { title: string; login: string; loginLabel?: MessageKey; password: TemporaryPassword; onClose: () => void }) {
  const { t, formatDateTime } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<boolean | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password.temporary_password);
      setCopied(true);
    } catch {
      input.current?.select(); // the browser does not allow copying: the user can press Ctrl/Cmd+C
      setCopied(false);
    }
  };

  return (
    <Modal open dismissible={false} onClose={onClose} title={title} footer={<Button onClick={onClose}>{t('admin.passwordSaved')}</Button>}>
      <dl className="details">
        <dt>{t(loginLabel)}</dt>
        <dd>{login}</dd>
      </dl>
      <label className="field-label" htmlFor="temporary-password">{t('fields.temporaryPassword')}</label>
      <div className="copy-row">
        <input ref={input} id="temporary-password" className="input" readOnly value={password.temporary_password} onFocus={(e) => e.target.select()} />
        <Button variant="secondary" onClick={() => void copy()}>{t('actions.copy')}</Button>
      </div>
      <p className="field-hint" role="status">{copied === null ? '' : t(copied ? 'admin.copied' : 'admin.copyFailed')}</p>
      <p>{t('admin.passwordValid', { date: formatDateTime(password.expires_at) })}</p>
      <p className="warning">{t('admin.passwordOnce')}</p>
    </Modal>
  );
}
