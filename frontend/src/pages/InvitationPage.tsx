import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { errorCode, type Invitation } from '../api/client';
import { useMentorApi } from '../api/mentorApi';
import { AuthLayout } from '../components/AuthLayout';
import { NewPasswordForm } from '../components/NewPasswordForm';
import { Button } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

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
    <AuthLayout>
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
      {state.status === 'ready' && <AccountForm invitation={state.invitation} onAccept={accept} onInvalid={() => setState({ status: 'invalid' })} />}
    </AuthLayout>
  );
}

function AccountForm({ invitation, onAccept, onInvalid }: { invitation: Invitation; onAccept: (email: string, password: string) => Promise<void>; onInvalid: () => void }) {
  const { t, formatDateTime } = useI18n();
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
      <NewPasswordForm email={invitation.email} submitLabel="invitation.accept" refused="validation.mentorPassword" onSave={(password) => onAccept(invitation.email, password)} onInvalid={onInvalid} />
      <p className="field-hint">{t('admin.invitationValid', { date: formatDateTime(invitation.expires_at) })}</p>
    </>
  );
}
