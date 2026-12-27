import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, errorCode, type Invitation } from '../api/client';
import { mentorErrorKey, useMentorApi } from '../api/mentorApi';
import { AuthLayout } from '../components/AuthLayout';
import { checkPassword } from '../components/apply/form';
import { Button, PasswordField } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

type State = { status: 'loading' | 'invalid' | 'failed' } | { status: 'ready'; invitation: Invitation };

/** Opened from the link in an email: `/invitation#<token>`. The user chooses a password and is signed in. */
export function InvitationPage() {
  const { t } = useI18n();
  const api = useMentorApi();
  const navigate = useNavigate();
  const token = useLocation().hash.slice(1);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    if (!token) {
      setState({ status: 'invalid' });
      return;
    }
    setState({ status: 'loading' });
    api.readInvitation(token).then(
      (invitation) => { if (!left) setState({ status: 'ready', invitation }); },
      (error) => { if (!left) setState({ status: ['not_found', 'validation'].includes(errorCode(error)) ? 'invalid' : 'failed' }); },
    );
    return () => { left = true; };
  }, [api, token, attempt]);

  const accept = async (email: string, password: string) => {
    await api.acceptInvitation(token, password);
    try {
      await api.signIn(email, password);
      navigate('/', { replace: true });
    } catch {
      api.signOut(); // another user may still be signed in here
      navigate('/login', { replace: true }); // the password is saved, so the user can sign in there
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
      <h1 tabIndex={-1} id="page-title">{t(state.status === 'invalid' ? 'invitation.invalidTitle' : 'invitation.title')}</h1>
      {state.status === 'loading' && <p className="muted" role="status">{t('common.loading')}</p>}
      {state.status === 'invalid' && (
        <>
          <p>{t('invitation.invalidText')}</p>
          <Link to="/login" className="btn btn--primary btn--block">{t('auth.signIn')}</Link>
        </>
      )}
      {state.status === 'failed' && (
        <>
          <p className="form-error" role="alert">{t('errors.unavailable')}</p>
          <Button className="btn--block" onClick={() => setAttempt((n) => n + 1)}>{t('actions.retry')}</Button>
        </>
      )}
      {state.status === 'ready' && <PasswordForm invitation={state.invitation} onAccept={accept} onInvalid={() => setState({ status: 'invalid' })} />}
    </AuthLayout>
  );
}

function PasswordForm({ invitation, onAccept, onInvalid }: { invitation: Invitation; onAccept: (email: string, password: string) => Promise<void>; onInvalid: () => void }) {
  const { t, formatDateTime } = useI18n();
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
      await onAccept(invitation.email, password);
    } catch (error) {
      if (errorCode(error) === 'not_found') return onInvalid();
      if (error instanceof ApiError && error.fields.includes('password')) show({ password: 'validation.mentorPassword' });
      else setErrors({ form: errorCode(error) === 'unavailable' ? 'errors.unavailable' : mentorErrorKey(error) });
      setBusy(false);
    }
  };

  return (
    <>
      <p className="muted">{t('invitation.text', { name: invitation.first_name })}</p>
      <dl className="details">
        <dt>{t('fields.email')}</dt>
        <dd>{invitation.email}</dd>
        <dt>{t('invitation.role')}</dt>
        <dd>{t(`role.${invitation.role}`)}</dd>
        <dt>{t('invitation.organisation')}</dt>
        <dd>{invitation.organisation_name}</dd>
      </dl>
      <form ref={formRef} className="form" onSubmit={submit} noValidate>
        {errors.form && <p className="form-error" role="alert">{t(errors.form)}</p>}
        {/* Lets password managers save the password for the right account. */}
        <input type="email" autoComplete="username" value={invitation.email} readOnly hidden />
        <PasswordField label={t('fields.newPassword')} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password && t(errors.password)} hint={t('fields.passwordHint')} required />
        <PasswordField label={t('fields.newPasswordRepeat')} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} error={errors.repeat && t(errors.repeat)} required />
        <Button type="submit" className="btn--block" busy={busy}>{t('invitation.accept')}</Button>
      </form>
      <p className="field-hint">{t('admin.invitationValid', { date: formatDateTime(invitation.expires_at) })}</p>
    </>
  );
}
