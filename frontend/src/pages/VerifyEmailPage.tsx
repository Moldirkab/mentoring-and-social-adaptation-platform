import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { errorCode } from '../api/client';
import { useMentorApi } from '../api/mentorApi';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

type State = 'ready' | 'busy' | 'failed' | 'done' | 'invalid';
const TEXTS: Record<State, [title: MessageKey, text: MessageKey]> = {
  ready: ['verify.title', 'verify.text'],
  busy: ['verify.title', 'verify.text'],
  failed: ['verify.title', 'verify.text'],
  done: ['verify.doneTitle', 'verify.doneText'],
  invalid: ['invitation.invalidTitle', 'verify.invalidText'],
};

/**
 * Opened from the link in an email: `/verify-email#<token>`.
 * The button is needed because some mail programs open links by themselves, and the link works once.
 */
export function VerifyEmailPage() {
  const { t } = useI18n();
  const api = useMentorApi();
  const token = useLocation().hash.slice(1);
  const [state, setState] = useState<State>(token ? 'ready' : 'invalid');

  const confirm = async () => {
    setState('busy');
    try {
      await api.verifyEmail(token);
      api.signOut(); // another user may still be signed in here
      setState('done');
    } catch (error) {
      setState(['not_found', 'validation'].includes(errorCode(error)) ? 'invalid' : 'failed');
    }
  };

  const [title, text] = TEXTS[state];
  return (
    <AuthLayout>
      <h1 tabIndex={-1} id="page-title">{t(title)}</h1>
      <p role="status">{t(text)}</p>
      {state === 'failed' && <p className="form-error" role="alert">{t('errors.unavailable')}</p>}
      {state === 'done' || state === 'invalid'
        ? <Link to="/login" className="btn btn--primary btn--block">{t('auth.signIn')}</Link>
        : <Button className="btn--block" busy={state === 'busy'} onClick={() => void confirm()}>{t('verify.confirm')}</Button>}
    </AuthLayout>
  );
}
