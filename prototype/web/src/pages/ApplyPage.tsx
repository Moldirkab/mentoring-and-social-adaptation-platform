import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useLabels } from '../i18n/labels';
import { useApi, errorKey } from '../state/AppState';
import { CITIES, FORMATS, INTERESTS, type City, type Gender, type Interest, type MeetingFormat, type MentorApplication, type Slot } from '../api/types';
import { Button, ChipGroup, FieldShell, IntegrationNote, SelectField, TextArea, TextField, Badge } from '../components/ui';
import { SlotPicker } from '../components/SlotPicker';
import { Fox } from '../components/Illustrations';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[\d\s\-()]{10,18}$/;
const MAX_FILE = 10 * 1024 * 1024;
const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MOTIVATION_MIN = 50;

interface Form {
  name: string; email: string; phone: string; city: City | ''; gender: Gender | '';
  formats: MeetingFormat[]; interests: Interest[]; availability: Slot[]; experience: string; motivation: string;
  file: File | null; consentCheck: boolean; consentData: boolean;
}
type Errors = Partial<Record<keyof Form, MessageKey>>;

const STEPS = ['apply.step1', 'apply.step2', 'apply.step3'] as const;

function validateStep(step: number, f: Form): Errors {
  const e: Errors = {};
  if (step === 0) {
    if (f.name.trim().length < 2) e.name = 'validation.name';
    if (!EMAIL_RE.test(f.email.trim())) e.email = 'validation.email';
    if (!PHONE_RE.test(f.phone.trim())) e.phone = 'validation.phone';
    if (!f.city) e.city = 'validation.choose';
    if (!f.gender) e.gender = 'validation.choose';
  }
  if (step === 1) {
    if (!f.formats.length) e.formats = 'validation.chooseOne';
    if (!f.interests.length) e.interests = 'validation.chooseOne';
    if (!f.availability.length) e.availability = 'validation.chooseSlot';
    if (f.experience.trim().length < 10) e.experience = 'validation.experience';
    if (f.motivation.trim().length < MOTIVATION_MIN) e.motivation = 'validation.motivation';
  }
  if (step === 2) {
    if (!f.file) e.file = 'validation.fileRequired';
    else if (!FILE_TYPES.includes(f.file.type)) e.file = 'validation.fileType';
    else if (f.file.size > MAX_FILE) e.file = 'validation.fileSize';
    if (!f.consentCheck) e.consentCheck = 'validation.consent';
    if (!f.consentData) e.consentData = 'validation.consent';
  }
  return e;
}

/** Public mentor application (FR-03). Multi-step; switching language keeps the entered data. */
export function ApplyPage() {
  const { t, formatNumber, formatDateTime } = useI18n();
  const labels = useLabels();
  const api = useApi();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>({
    name: '', email: '', phone: '', city: '', gender: '', formats: [], interests: [], availability: [],
    experience: '', motivation: '', file: null, consentCheck: false, consentData: false,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  const [result, setResult] = useState<MentorApplication | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const err = (k: keyof Form) => (errors[k] ? t(errors[k]!, { min: MOTIVATION_MIN }) : undefined);

  const goTo = (next: number) => {
    setStep(next);
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const next = (e: FormEvent) => {
    e.preventDefault();
    const found = validateStep(step, form);
    setErrors(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.field--error input, .field--error select, .field--error textarea')?.focus());
      return;
    }
    if (step < STEPS.length - 1) goTo(step + 1);
    else void submit();
  };

  const submit = async () => {
    setBusy(true);
    setSubmitError(null);
    try {
      const app = await api.submitApplication({
        name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), city: form.city as City, gender: form.gender as Gender,
        formats: form.formats, interests: form.interests, availability: form.availability,
        experience: form.experience.trim(), motivation: form.motivation.trim(), certificateFileName: form.file!.name,
      });
      setResult(app);
    } catch (error) {
      setSubmitError(errorKey(error) === 'errors.conflict' ? 'apply.duplicate' : errorKey(error));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="narrow">
        <section className="card center">
          <Fox className="hero-illustration float" />
          <h1 tabIndex={-1} id="page-title">{t('apply.successTitle')}</h1>
          <p>{t('apply.successText', { name: result.name })}</p>
          <p><Badge tone="gold">{t('applicationStatus.submitted')}</Badge> · {formatDateTime(result.submittedAt)}</p>
          <IntegrationNote textKey="apply.successIntegration" />
          <Link to="/signin" className="btn btn--primary">{t('apply.backToSignIn')}</Link>
        </section>
      </div>
    );
  }

  return (
    <div className="narrow">
      <header className="page-header page-header--center">
        <Fox className="header-illustration float" />
        <div>
          <h1 tabIndex={-1} id="page-title">{t('apply.title')}</h1>
          <p className="page-subtitle">{t('apply.subtitle')}</p>
        </div>
      </header>

      <ol className="stepper" aria-label={t('apply.progress')}>
        {STEPS.map((key, i) => (
          <li key={key} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
            <span className="stepper-num">{formatNumber(i + 1)}</span>
            <span>{t(key)}</span>
          </li>
        ))}
      </ol>

      <form className="card form" onSubmit={next} noValidate>
        <h2 ref={headingRef} tabIndex={-1}>{t('apply.stepOf', { current: step + 1, total: STEPS.length })}: {t(STEPS[step])}</h2>
        {submitError && <p className="form-error" role="alert">{t(submitError)}</p>}

        {step === 0 && (
          <>
            <TextField label={t('fields.fullName')} autoComplete="name" value={form.name} onChange={(e) => set('name', e.target.value)} error={err('name')} required />
            <div className="grid-2">
              <TextField label={t('fields.email')} type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} error={err('email')} required />
              <TextField label={t('fields.phone')} type="tel" autoComplete="tel" placeholder="+7 700 000 00 00" value={form.phone} onChange={(e) => set('phone', e.target.value)} error={err('phone')} required />
            </div>
            <div className="grid-2">
              <SelectField label={t('fields.city')} value={form.city} onChange={(e) => set('city', e.target.value as City)} error={err('city')} required>
                <option value="">{t('fields.select')}</option>
                {CITIES.map((c) => <option key={c} value={c}>{labels.city(c)}</option>)}
              </SelectField>
              <SelectField label={t('fields.gender')} value={form.gender} onChange={(e) => set('gender', e.target.value as Gender)} error={err('gender')} required hint={t('fields.genderHint')}>
                <option value="">{t('fields.select')}</option>
                <option value="female">{t('gender.female')}</option>
                <option value="male">{t('gender.male')}</option>
              </SelectField>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <ChipGroup legend={t('fields.formats')} options={FORMATS} value={form.formats} onChange={(v) => set('formats', v)} labelFor={labels.format} error={err('formats')} required />
            <ChipGroup legend={t('fields.interests')} options={INTERESTS} value={form.interests} onChange={(v) => set('interests', v)} labelFor={labels.interest} error={err('interests')} required />
            <SlotPicker legend={t('fields.availability')} value={form.availability} onChange={(v) => set('availability', v)} error={err('availability')} />
            <TextArea label={t('fields.experience')} value={form.experience} onChange={(e) => set('experience', e.target.value)} error={err('experience')} required />
            <TextArea
              label={t('fields.motivation')}
              value={form.motivation}
              onChange={(e) => set('motivation', e.target.value)}
              error={err('motivation')}
              hint={t('fields.charCount', { count: form.motivation.trim().length, min: MOTIVATION_MIN })}
              required
            />
          </>
        )}

        {step === 2 && (
          <>
            <FieldShell label={t('fields.certificate')} hint={t('fields.certificateHint')} error={err('file')} required>
              {({ id, describedBy }) => (
                <input
                  id={id}
                  type="file"
                  className="input input--file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  aria-describedby={describedBy}
                  aria-invalid={!!errors.file || undefined}
                  onChange={(e) => set('file', e.target.files?.[0] ?? null)}
                />
              )}
            </FieldShell>
            {form.file && <p className="muted">{t('apply.fileChosen', { name: form.file.name, size: formatNumber(form.file.size / 1024 / 1024, { maximumFractionDigits: 1 }) })}</p>}
            <IntegrationNote textKey="apply.fileIntegration" />
            <label className={`check${errors.consentCheck ? ' check--error' : ''}`}>
              <input type="checkbox" checked={form.consentCheck} onChange={(e) => set('consentCheck', e.target.checked)} />
              <span>{t('apply.consentCheck')}</span>
            </label>
            <label className={`check${errors.consentData ? ' check--error' : ''}`}>
              <input type="checkbox" checked={form.consentData} onChange={(e) => set('consentData', e.target.checked)} />
              <span>{t('apply.consentData')}</span>
            </label>
            {(errors.consentCheck || errors.consentData) && <p className="field-error" role="alert">{t('validation.consent')}</p>}

            <div className="review">
              <h3>{t('apply.review')}</h3>
              <dl>
                <dt>{t('fields.fullName')}</dt><dd>{form.name}</dd>
                <dt>{t('fields.email')}</dt><dd>{form.email}</dd>
                <dt>{t('fields.city')}</dt><dd>{form.city && labels.city(form.city)}</dd>
                <dt>{t('fields.formats')}</dt><dd>{form.formats.map(labels.format).join(', ')}</dd>
                <dt>{t('fields.interests')}</dt><dd>{form.interests.map(labels.interest).join(', ')}</dd>
                <dt>{t('fields.availability')}</dt><dd>{form.availability.map(labels.slot).join('; ')}</dd>
              </dl>
            </div>
          </>
        )}

        <div className="form-actions">
          {step > 0 ? <Button variant="ghost" onClick={() => goTo(step - 1)}>{t('actions.back')}</Button> : <Link to="/signin" className="btn btn--ghost">{t('actions.cancel')}</Link>}
          <Button type="submit" busy={busy}>{step < STEPS.length - 1 ? t('actions.next') : t('apply.submit')}</Button>
        </div>
      </form>
    </div>
  );
}
