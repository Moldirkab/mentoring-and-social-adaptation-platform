import { useCallback, useRef, useState, type FormEvent } from 'react';
import { ApiError, errorCode } from '../api/client';
import { mentorErrorKey } from '../api/mentorApi';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { checkPassword } from './apply/form';
import { Button, PasswordField } from './ui';

/** Chooses a password with a link from an email. */
export function NewPasswordForm({ email, submitLabel, refused, onSave, onInvalid }: {
  /** Lets password managers save the password for the right account. */
  email?: string;
  submitLabel: MessageKey;
  /** Shown when the service does not accept a password that passed the check here. */
  refused: MessageKey;
  onSave: (password: string) => Promise<void>;
  /** The link has expired or was used while the page was open. */
  onInvalid: () => void;
}) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<{ password?: MessageKey; repeat?: MessageKey; form?: MessageKey }>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const show = useCallback((found: typeof errors) => {
    setErrors(found);
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('.field--error input')?.focus());
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const problem = checkPassword(password);
    const found: typeof errors = {};
    if (problem) found.password = problem;
    if (password !== repeat) found.repeat = 'validation.passwordMatch';
    show(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await onSave(password);
    } catch (error) {
      if (errorCode(error) === 'not_found') return onInvalid();
      if (error instanceof ApiError && error.fields.includes('password')) show({ password: refused });
      else setErrors({ form: errorCode(error) === 'unavailable' ? 'errors.unavailable' : mentorErrorKey(error) });
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} className="form" onSubmit={submit} noValidate>
      {errors.form && <p className="form-error" role="alert">{t(errors.form)}</p>}
      {email && <input type="email" autoComplete="username" value={email} readOnly hidden />}
      <PasswordField label={t('fields.newPassword')} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password && t(errors.password)} hint={t('fields.passwordHint')} required />
      <PasswordField label={t('fields.newPasswordRepeat')} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} error={errors.repeat && t(errors.repeat)} required />
      <Button type="submit" className="btn--block" busy={busy}>{t(submitLabel)}</Button>
    </form>
  );
}
