import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { errorCode } from '../api/client';
import { mentorErrorKey, useAuth, useMentorApi } from '../api/mentorApi';
import { AuthLayout } from '../components/AuthLayout';
import { ResendVerification } from '../components/CheckEmail';
import { homePath } from '../components/routes';
import { Button, PasswordField, Tabs, TextField } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

/** Sign-in for every role, and the way to register. */
export function LoginPage() {
  const { t } = useI18n();
  const { session } = useAuth();
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  if (session) return <Navigate to={homePath(session)} replace />;

  return (
    <AuthLayout
      hero={
        <>
          <h1 tabIndex={-1} id="page-title">{t('app.name')}</h1>
          <p className="auth-tagline">{t('app.tagline')}</p>
          <div className="auth-actions">
            <Link to="/apply" className="btn btn--secondary">{t('auth.becomeMentor')}</Link>
            <Link to="/graduates" className="btn btn--secondary">{t('auth.graduate')}</Link>
          </div>
        </>
      }
    >
      <Tabs label={t('auth.title')} value={tab} onChange={setTab} tabs={[{ id: 'signin', label: t('auth.signIn') }, { id: 'register', label: t('auth.register') }]} />
      <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
        {tab === 'signin' ? <SignInForm /> : <RegisterChoice />}
      </div>
    </AuthLayout>
  );
}

function RegisterChoice() {
  const { t } = useI18n();
  return (
    <>
      <h2>{t('auth.registerMentorTitle')}</h2>
      <p>{t('auth.registerMentorText')}</p>
      <Link to="/apply" className="btn btn--primary btn--block">{t('auth.registerMentorLink')}</Link>
      <h2 className="auth-option">{t('auth.graduate')}</h2>
      <p>{t('auth.registerGraduateText')}</p>
      <Link to="/graduates" className="btn btn--primary btn--block">{t('auth.registerGraduateLink')}</Link>
      <p className="muted auth-note">{t('auth.registerOthers')}</p>
    </>
  );
}

function SignInForm() {
  const { t } = useI18n();
  const api = useMentorApi();
  const { expired } = useAuth();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ login?: MessageKey; password?: MessageKey; form?: MessageKey }>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found: typeof errors = {};
    if (!login.trim()) found.login = 'validation.required';
    if (!password) found.password = 'validation.required';
    setErrors(found);
    if (found.login || found.password) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('.field--error input')?.focus());
      return;
    }
    setBusy(true);
    try {
      await api.signIn(login, password); // the page above then opens the page of the role
    } catch (error) {
      setErrors({ form: errorCode(error) === 'unavailable' ? 'errors.unavailable' : mentorErrorKey(error) });
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} className="form" onSubmit={submit} noValidate>
      {expired && !errors.form && <p className="warning" role="status">{t('apply.sessionExpired')}</p>}
      {errors.form && <p className="form-error" role="alert">{t(errors.form)}</p>}
      {errors.form === 'errors.emailNotVerified' && <ResendVerification key={login} email={login} />}
      <TextField label={t('fields.login')} autoComplete="username" autoCapitalize="none" spellCheck={false} inputMode="email" value={login} onChange={(e) => setLogin(e.target.value)} error={errors.login && t(errors.login)} required />
      <PasswordField label={t('fields.password')} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password && t(errors.password)} required />
      <Button type="submit" className="btn--block" busy={busy}>{t('auth.signIn')}</Button>
      <p><Link to="/forgot-password">{t('auth.forgot')}</Link></p>
    </form>
  );
}
