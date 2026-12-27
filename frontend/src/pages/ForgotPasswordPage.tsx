import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { errorCode } from '../api/client';
import { useMentorApi } from '../api/mentorApi';
import { AuthLayout } from '../components/AuthLayout';
import { checkEmail } from '../components/apply/form';
import { Button, TextField } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

/** Asks for a link to choose a new password. The answer never says whether the account exists. */
export function ForgotPasswordPage() {
  const { t } = useI18n();
  const api = useMentorApi();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<MessageKey>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const showFieldError = (problem: MessageKey) => {
    setFieldError(problem);
    requestAnimationFrame(() => formRef.current?.querySelector('input')?.focus());
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFailed(false);
    const problem = checkEmail(email);
    if (problem) return showFieldError(problem);
    setFieldError(undefined);
    setBusy(true);
    try {
      await api.requestPasswordReset(email);
      setSent(true);
    } catch (error) {
      if (errorCode(error) === 'validation') showFieldError('validation.email');
      else setFailed(true);
    }
    setBusy(false);
  };

  return (
    <AuthLayout>
      <h1 tabIndex={-1} id="page-title">{t(sent ? 'checkEmail.title' : 'auth.forgot')}</h1>
      {sent ? (
        <p role="status">{t('forgot.sent', { email: email.trim() })}</p>
      ) : (
        <>
          <p className="muted">{t('forgot.text')}</p>
          <form ref={formRef} className="form" onSubmit={submit} noValidate>
            {failed && <p className="form-error" role="alert">{t('errors.unavailable')}</p>}
            <TextField label={t('fields.email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={fieldError && t(fieldError)} required />
            <Button type="submit" className="btn--block" busy={busy}>{t('forgot.send')}</Button>
          </form>
        </>
      )}
      <p className="muted auth-note">{t('auth.help')}</p>
      <p><Link to="/login">{t('forgot.back')}</Link></p>
    </AuthLayout>
  );
}
