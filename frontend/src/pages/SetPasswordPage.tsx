import { useRef, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { ApiError, errorCode } from '../api/client';
import { mentorErrorKey, useAuth, useMentorApi } from '../api/mentorApi';
import { AuthLayout } from '../components/AuthLayout';
import { checkPassword } from '../components/apply/form';
import { homePath } from '../components/routes';
import { Button, PasswordField } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

const ADMIN_PASSWORD_MIN = 12; // the service asks for longer passwords of administrators

/** The only page available after signing in with a temporary password. */
export function SetPasswordPage() {
  const { t } = useI18n();
  const api = useMentorApi();
  const { session } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<{ current?: MessageKey; next?: MessageKey; repeat?: MessageKey; form?: MessageKey }>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  if (!session) return <Navigate to="/login" replace />;
  if (!session.mustChangePassword) return <Navigate to={homePath(session)} replace />;

  const isAdmin = session.role === 'SYSTEM_ADMIN';
  const weakPassword: MessageKey = isAdmin ? 'validation.adminPassword' : 'validation.mentorPassword';

  const check = () => {
    const found: typeof errors = {};
    if (!current) found.current = 'validation.required';
    const problem = checkPassword(next);
    if (problem === 'validation.required') found.next = problem;
    else if (problem || (isAdmin && next.trim().length < ADMIN_PASSWORD_MIN)) found.next = weakPassword;
    else if (next.trim() === current.trim()) found.next = 'validation.samePassword';
    if (next !== repeat) found.repeat = 'validation.passwordMatch';
    return found;
  };

  const show = (found: typeof errors) => {
    setErrors(found);
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('.field--error input')?.focus());
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found = check();
    show(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.changePassword(current, next);
    } catch (error) {
      if (error instanceof ApiError && error.fields.includes('current_password')) show({ current: 'validation.wrongPassword' });
      else if (error instanceof ApiError && error.fields.includes('new_password')) show({ next: weakPassword });
      else setErrors({ form: errorCode(error) === 'unavailable' ? 'errors.unavailable' : mentorErrorKey(error) });
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      hero={
        <>
          <p className="auth-name">{t('app.name')}</p>
          <p className="auth-tagline">{t('app.tagline')}</p>
        </>
      }
    >
      <h1 tabIndex={-1} id="page-title">{t('auth.setPasswordTitle')}</h1>
      <p className="muted">{t('auth.setPasswordSubtitle')}</p>
      <form ref={formRef} className="form" onSubmit={submit} noValidate>
        {errors.form && <p className="form-error" role="alert">{t(errors.form)}</p>}
        <PasswordField label={t('fields.temporaryPassword')} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.current && t(errors.current)} required />
        <PasswordField label={t('fields.newPassword')} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={errors.next && t(errors.next)} hint={t(isAdmin ? 'fields.adminPasswordHint' : 'fields.passwordHint')} required />
        <PasswordField label={t('fields.newPasswordRepeat')} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} error={errors.repeat && t(errors.repeat)} required />
        <Button type="submit" className="btn--block" busy={busy}>{t('auth.savePassword')}</Button>
      </form>
    </AuthLayout>
  );
}
