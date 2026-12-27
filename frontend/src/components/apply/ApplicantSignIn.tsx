import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMentorApi } from '../../api/mentorApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { ResendVerification } from '../CheckEmail';
import { Button, TextField } from '../ui';

/** Sign-in of a registered applicant, to upload documents and see the status. */
export function ApplicantSignIn<T>({ email: initialEmail, notice, load, errorKey, onSignedIn, onBack }: {
  email: string;
  notice: MessageKey | null;
  /** Loads the application after the sign-in. It fails for users of other roles. */
  load: () => Promise<T>;
  errorKey: (error: unknown) => MessageKey;
  onSignedIn: (application: T) => void;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const api = useMentorApi();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: MessageKey; password?: MessageKey; form?: MessageKey }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (!email.trim()) found.email = 'validation.required';
    if (!password) found.password = 'validation.required';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.signIn(email, password);
      onSignedIn(await load());
    } catch (error) {
      api.signOut();
      setErrors({ form: errorKey(error) });
      setBusy(false);
    }
  };

  return (
    <form className="card form" onSubmit={submit} noValidate>
      <h2>{t('apply.signInTitle')}</h2>
      <p className="muted">{t('apply.signInText')}</p>
      {notice && <p className="warning" role="status">{t(notice)}</p>}
      {errors.form && <p className="form-error" role="alert">{t(errors.form)}</p>}
      {errors.form === 'errors.emailNotVerified' && <ResendVerification key={email} email={email} />}
      <TextField label={t('fields.email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email && t(errors.email)} required />
      <TextField label={t('fields.password')} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password && t(errors.password)} required />
      <p><Link to="/forgot-password">{t('auth.forgot')}</Link></p>
      <div className="form-actions">
        <Button variant="ghost" onClick={onBack}>{t('apply.toForm')}</Button>
        <Button type="submit" busy={busy}>{t('auth.signIn')}</Button>
      </div>
    </form>
  );
}
