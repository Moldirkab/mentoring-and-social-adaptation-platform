import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMentorApi } from '../api/mentorApi';
import { AuthLayout } from '../components/AuthLayout';
import { NewPasswordForm } from '../components/NewPasswordForm';
import { useI18n } from '../i18n/I18nProvider';

/** Opened from the link in an email: `/reset-password#<token>`. */
export function ResetPasswordPage() {
  const { t } = useI18n();
  const api = useMentorApi();
  const token = useLocation().hash.slice(1);
  const [state, setState] = useState<'form' | 'done' | 'invalid'>(token ? 'form' : 'invalid');

  const save = async (password: string) => {
    await api.resetPassword(token, password);
    api.signOut(); // another user may still be signed in here
    setState('done');
  };

  return (
    <AuthLayout>
      <h1 tabIndex={-1} id="page-title">{t(state === 'form' ? 'reset.title' : state === 'done' ? 'reset.doneTitle' : 'invitation.invalidTitle')}</h1>
      {state === 'form' && <NewPasswordForm submitLabel="auth.savePassword" refused="validation.adminPassword" onSave={save} onInvalid={() => setState('invalid')} />}
      {state === 'done' && (
        <>
          <p role="status">{t('reset.doneText')}</p>
          <Link to="/login" className="btn btn--primary btn--block">{t('auth.signIn')}</Link>
        </>
      )}
      {state === 'invalid' && (
        <>
          <p role="status">{t('reset.invalidText')}</p>
          <Link to="/forgot-password" className="btn btn--primary btn--block">{t('reset.again')}</Link>
        </>
      )}
    </AuthLayout>
  );
}
