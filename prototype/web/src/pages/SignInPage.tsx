import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useApi, useSession, useToast, errorKey } from '../state/AppState';
import { DEMO_PASSWORD } from '../api/seed';
import { ageOn } from '../api/matching';
import { Button, IntegrationNote, Tabs, TextField } from '../components/ui';
import { PrinceOnPlanet } from '../components/Illustrations';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DEMO_ACCOUNTS = [
  { email: 'erlan@demo.kz', role: 'mentee', name: 'Ерлан Сапаров' },
  { email: 'daniyar@demo.kz', role: 'mentor', name: 'Данияр Ахметов' },
  { email: 'aigerim@demo.kz', role: 'coordinator', name: 'Айгерим Сейткали' },
] as const;

export function SignInPage() {
  const { t } = useI18n();
  const { user } = useSession();
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  if (user) return <Navigate to="/" replace />;

  return (
    <div className="auth">
      <section className="auth-hero">
        <PrinceOnPlanet className="auth-illustration float" />
        <h1 tabIndex={-1} id="page-title">{t('app.name')}</h1>
        <p className="auth-tagline">{t('app.tagline')}</p>
        <Link to="/apply" className="btn btn--secondary">{t('auth.becomeMentor')}</Link>
      </section>
      <section className="card auth-card">
        <Tabs
          label={t('auth.title')}
          value={tab}
          onChange={setTab}
          tabs={[{ id: 'signin', label: t('auth.signIn') }, { id: 'register', label: t('auth.register') }]}
        />
        <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'signin' ? <SignInForm /> : <RegisterForm onUseDemo={() => setTab('signin')} />}
        </div>
      </section>
    </div>
  );
}

function SignInForm() {
  const { t } = useI18n();
  const api = useApi();
  const { signIn } = useSession();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: MessageKey; password?: MessageKey; form?: MessageKey }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!email.trim()) next.email = 'validation.required';
    else if (!EMAIL_RE.test(email.trim())) next.email = 'validation.email';
    if (!password) next.password = 'validation.required';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const u = await api.signIn(email, password);
      signIn(u);
      toast('success', t('auth.welcome', { name: u.name }));
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/signin' ? from : '/', { replace: true });
    } catch (error) {
      setErrors({ form: errorKey(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="form">
      {errors.form && <p className="form-error" role="alert">{t(errors.form)}</p>}
      <TextField label={t('fields.email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email && t(errors.email)} required />
      <TextField label={t('fields.password')} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password && t(errors.password)} required />
      <Button type="submit" busy={busy} className="btn--block">{t('auth.signIn')}</Button>

      <div className="demo-accounts">
        <h2 className="demo-title">{t('auth.demoTitle')}</h2>
        <p className="muted">{t('auth.demoText', { password: DEMO_PASSWORD })}</p>
        <ul>
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.email}>
              <span>
                <strong>{t(`role.${a.role}` as MessageKey)}</strong> · {a.name}
              </span>
              <Button variant="ghost" small onClick={() => { setEmail(a.email); setPassword(DEMO_PASSWORD); setErrors({}); }}>
                {t('auth.useAccount')}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </form>
  );
}

/** Self-registration for mentees 18+ (FR-01, FR-02). Real account creation needs email verification (FR-14). */
function RegisterForm({ onUseDemo }: { onUseDemo: () => void }) {
  const { t } = useI18n();
  const [form, setForm] = useState({ name: '', email: '', birthDate: '', password: '', password2: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, MessageKey>>>({});
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (form.name.trim().length < 2) next.name = 'validation.name';
    if (!EMAIL_RE.test(form.email.trim())) next.email = 'validation.email';
    if (!form.birthDate) next.birthDate = 'validation.required';
    else if (new Date(form.birthDate) > new Date()) next.birthDate = 'validation.dateFuture';
    else if (ageOn(form.birthDate) < 18) next.birthDate = 'auth.minorRejected';
    if (form.password.length < 8 || !/\d/.test(form.password) || !/[a-zа-яәғқңөұүһі]/i.test(form.password)) next.password = 'validation.password';
    if (form.password2 !== form.password) next.password2 = 'validation.passwordMatch';
    setErrors(next);
    if (!Object.keys(next).length) setDone(true);
  };

  if (done) {
    return (
      <div className="form">
        <h2>{t('auth.registerCheckTitle')}</h2>
        <p>{t('auth.registerCheckText', { email: form.email })}</p>
        <IntegrationNote textKey="auth.registerIntegration" />
        <Button onClick={onUseDemo}>{t('auth.useDemoInstead')}</Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="form">
      <p className="muted">{t('auth.registerIntro')}</p>
      <TextField label={t('fields.fullName')} autoComplete="name" value={form.name} onChange={set('name')} error={errors.name && t(errors.name)} required />
      <TextField label={t('fields.email')} type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email && t(errors.email)} required />
      <TextField label={t('fields.birthDate')} type="date" value={form.birthDate} onChange={set('birthDate')} error={errors.birthDate && t(errors.birthDate)} required />
      <TextField label={t('fields.password')} type="password" autoComplete="new-password" hint={t('validation.passwordHint')} value={form.password} onChange={set('password')} error={errors.password && t(errors.password)} required />
      <TextField label={t('fields.passwordRepeat')} type="password" autoComplete="new-password" value={form.password2} onChange={set('password2')} error={errors.password2 && t(errors.password2)} required />
      <Button type="submit" className="btn--block">{t('auth.registerSubmit')}</Button>
    </form>
  );
}
