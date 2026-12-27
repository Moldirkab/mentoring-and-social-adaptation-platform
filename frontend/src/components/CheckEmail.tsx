import { useState } from 'react';
import { errorCode } from '../api/client';
import { useMentorApi } from '../api/mentorApi';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './ui';

/** Sends the link for confirming an email again. The service does not say whether the address needs one. */
export function ResendVerification({ email }: { email: string }) {
  const { t } = useI18n();
  const api = useMentorApi();
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle');

  const send = async () => {
    setState('busy');
    try {
      await api.requestVerification(email);
      setState('sent');
    } catch (error) {
      setState(errorCode(error) === 'validation' ? 'idle' : 'failed');
    }
  };

  return (
    <div className="resend">
      {state === 'sent' && <p role="status">{t('checkEmail.resent')}</p>}
      {state === 'failed' && <p className="form-error" role="alert">{t('errors.unavailable')}</p>}
      <Button variant="secondary" small busy={state === 'busy'} onClick={() => void send()}>{t('checkEmail.resend')}</Button>
    </div>
  );
}

/** Shown after registration: the account can be used only after the email is confirmed (FR-14). */
export function CheckEmail({ email, sent, onSignIn, onWrongEmail }: {
  email: string;
  /** False if the mail server did not accept the email. */
  sent: boolean;
  onSignIn: () => void;
  onWrongEmail: () => void;
}) {
  const { t } = useI18n();
  return (
    <section className="card form" aria-labelledby="check-email">
      <h2 id="check-email" tabIndex={-1}>{t('checkEmail.title')}</h2>
      {sent ? <p>{t('checkEmail.text', { email })}</p> : <p className="warning" role="alert">{t('checkEmail.failed', { email })}</p>}
      <p className="muted">{t('checkEmail.next')}</p>
      <ResendVerification email={email} />
      <div className="form-actions">
        <Button variant="ghost" onClick={onWrongEmail}>{t('checkEmail.wrong')}</Button>
        <Button onClick={onSignIn}>{t('checkEmail.signIn')}</Button>
      </div>
    </section>
  );
}
