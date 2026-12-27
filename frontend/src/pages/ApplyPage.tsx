import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, errorCode } from '../api/client';
import { mentorErrorKey, useMentorApi } from '../api/mentorApi';
import type { MentorMe } from '../api/mentorTypes';
import { ApplicantSignIn } from '../components/apply/ApplicantSignIn';
import { ApplicationView } from '../components/apply/ApplicationView';
import { DocumentsCount, DocumentsSection } from '../components/apply/DocumentsSection';
import { AccountStep, MentoringStep, PersonalStep, ReviewStep } from '../components/apply/FormSteps';
import {
  EMPTY_FORM, firstStepWithError, fromBackendFields, fromMe, toAnswers, toRegistration, validateStep, type FormErrors, type MentorForm,
} from '../components/apply/form';
import { CheckEmail } from '../components/CheckEmail';
import { Fox } from '../components/Illustrations';
import { Button, ConfirmDialog } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

const STEPS = [
  ['apply.step1', 'apply.step1Title'], ['apply.step2', 'apply.step2Title'], ['apply.step3', 'apply.step3Title'],
  ['apply.step4', 'apply.step4Title'], ['apply.step5', 'apply.step5Title'],
] as const;
const [ACCOUNT_STEP, MENTORING_STEP, DOCUMENTS_STEP, REVIEW_STEP] = [1, 2, 3, 4];

/**
 * Public mentor registration (FR-03) connected to the Identity & Vetting service.
 * "Next" on step 3 creates the account with a DRAFT application. The applicant confirms the email and
 * signs in, because documents can be uploaded only by a signed-in user. The last step submits the draft.
 */
export function ApplyPage() {
  const { t, formatNumber } = useI18n();
  const api = useMentorApi();
  const [view, setView] = useState<'loading' | 'form' | 'checkEmail' | 'signIn' | 'submitted'>(() => (api.getState().session ? 'loading' : 'form'));
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<MentorForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  /** The application on the server. Null until the draft has been created. */
  const [me, setMe] = useState<MentorMe | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmError, setConfirmError] = useState(false);
  const [emailSent, setEmailSent] = useState(true);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [editing, setEditing] = useState(false); // opened from the review, returns to it
  const [uploads, setUploads] = useState(0); // files being uploaded or removed now
  const [askSpouse, setAskSpouse] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** Set when the session ended, so that unsaved answers survive signing in again. */
  const interrupted = useRef(false);

  const set = <K extends keyof MentorForm>(key: K, value: MentorForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const focusHeading = (id?: string) => requestAnimationFrame(() => {
    (id ? document.getElementById(id) : headingRef.current)?.focus({ preventScroll: true });
    window.scrollTo?.({ top: 0 });
  });

  const goTo = (next: number, fromReview = false) => {
    setStep(next);
    setEditing(fromReview);
    setErrors({});
    setFormError(null);
    setConfirmed(false);
    setConfirmError(false);
    focusHeading();
  };

  const showErrors = (found: FormErrors, at = step) => {
    setStep(at);
    setErrors(found);
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('.field--error :is(input, select, textarea)')?.focus());
  };

  const openSignIn = (reason: MessageKey | null) => {
    interrupted.current = reason === 'apply.sessionExpired';
    setNotice(reason);
    setView('signIn');
  };

  /** Continues a draft, or shows the status of a submitted application. */
  const openApplication = (application: MentorMe, submittedNow = false) => {
    const keepAnswers = interrupted.current && me?.user_id === application.user_id && me.status === application.status;
    interrupted.current = false;
    setMe(application);
    setNotice(null);
    setJustSubmitted(submittedNow);
    // A rejected application is shown as a form only while it is being corrected.
    if (keepAnswers && (application.status === 'DRAFT' || application.status === 'REJECTED') && form.email) {
      setView('form');
      return;
    }
    if (application.status !== 'DRAFT') {
      setForm(EMPTY_FORM);
      setView('submitted');
      focusHeading(submittedNow ? 'application-submitted' : 'application-status');
      return;
    }
    setView('form');
    setForm(fromMe(application));
    goTo(application.missing_documents.length ? DOCUMENTS_STEP : REVIEW_STEP);
  };

  /** The session ended, or the application was submitted elsewhere, for example in another tab. */
  const handleStale = async (error: unknown) => {
    if (errorCode(error) !== 'session_expired') {
      try {
        openApplication(await api.getMe());
        return;
      } catch (e) {
        if (errorCode(e) !== 'session_expired') {
          setFormError(mentorErrorKey(e));
          return;
        }
      }
    }
    openSignIn('apply.sessionExpired');
  };

  // An applicant who signed in on the general sign-in page continues without signing in again.
  useEffect(() => {
    if (view !== 'loading') return;
    let left = false;
    api.getMe().then(
      (application) => { if (!left) openApplication(application); },
      (error) => { if (!left) openSignIn(mentorErrorKey(error)); },
    );
    return () => { left = true; };
  }, []); // only when the page opens

  const showServerError = async (error: unknown) => {
    const code = errorCode(error);
    if (me && (code === 'session_expired' || code === 'conflict')) {
      await handleStale(error);
      return;
    }
    if (code === 'conflict') {
      showErrors({ email: 'apply.duplicate' }, ACCOUNT_STEP);
      return;
    }
    const found = error instanceof ApiError ? fromBackendFields(error.fields) : {};
    if (Object.keys(found).length) showErrors(found, firstStepWithError(found));
    setFormError(mentorErrorKey(error));
  };

  const createDraft = async () => {
    setBusy(true);
    setFormError(null);
    try {
      setEmailSent((await api.register(toRegistration(form))).email_sent);
      // The other answers stay, in case the address was wrong and the form is sent again.
      setForm({ ...form, email: form.email.trim(), password: '', passwordRepeat: '' });
      setView('checkEmail');
      focusHeading('check-email');
    } catch (error) {
      await showServerError(error);
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = async () => {
    setAskSpouse(false);
    setBusy(true);
    setFormError(null);
    try {
      const saved = await api.updateAnswers(toAnswers(form));
      setMe(saved);
      setForm(fromMe(saved));
      goTo(editing ? (saved.missing_documents.length ? DOCUMENTS_STEP : REVIEW_STEP) : DOCUMENTS_STEP);
    } catch (error) {
      await showServerError(error);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setFormError(null);
    try {
      openApplication(await api.submit(), true);
    } catch (error) {
      if (errorCode(error) === 'validation') {
        // The server knows better which documents are missing: show its list.
        try {
          setMe(await api.getMe());
          setFormError('validation.documentsRequired');
        } catch (e) {
          await showServerError(e);
        }
      } else {
        await showServerError(error);
      }
    } finally {
      setBusy(false);
    }
  };

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (busy || uploads) return;
    if (step === REVIEW_STEP) {
      if (!confirmed) setConfirmError(true);
      else void submit();
      return;
    }
    if (step === DOCUMENTS_STEP) {
      if (me!.missing_documents.length) setFormError('validation.documentsRequired');
      else goTo(REVIEW_STEP);
      return;
    }
    if (!(step === ACCOUNT_STEP && me)) {
      const found = validateStep(step, form);
      if (Object.keys(found).length) {
        showErrors(found);
        return;
      }
    }
    if (step < MENTORING_STEP && !editing) goTo(step + 1);
    else if (!me) void createDraft();
    else if (form.maritalStatus !== 'MARRIED' && me.documents.some((d) => d.owner === 'SPOUSE')) setAskSpouse(true);
    else void saveDraft();
  };

  const signOut = () => {
    api.signOut();
    setMe(null);
    setForm(EMPTY_FORM);
    openSignIn(null);
  };

  const correct = () => {
    setForm(fromMe(me!));
    setView('form');
    goTo(0);
  };

  const startNew = () => {
    api.signOut();
    interrupted.current = false;
    setMe(null);
    setForm(me ? EMPTY_FORM : form);
    setStep(0);
    setErrors({});
    setView('form');
  };

  const update = (change: (prev: MentorMe) => MentorMe) => {
    setMe((prev) => prev && change(prev));
    setFormError(null);
  };
  const stepProps = { form, errors, set };
  const submitLabel = step === REVIEW_STEP ? 'apply.submit' : editing ? 'apply.saveAndReview' : 'actions.next';

  return (
    <div className="narrow">
      {view === 'submitted' ? (
        // The instructions are no longer needed; screen readers still get the page title.
        <h1 tabIndex={-1} id="page-title" className="visually-hidden">{t('apply.title')}</h1>
      ) : (
        <header className="page-header page-header--center">
          <Fox className="header-illustration float" />
          <div>
            <h1 tabIndex={-1} id="page-title">{t('apply.title')}</h1>
            <p className="page-subtitle">{t('apply.subtitle')}</p>
          </div>
        </header>
      )}

      {view === 'loading' && <p role="status">{t('common.loading')}</p>}

      {view === 'checkEmail' && <CheckEmail email={form.email} sent={emailSent} onSignIn={() => openSignIn(null)} onWrongEmail={() => { setView('form'); goTo(ACCOUNT_STEP); }} />}

      {view === 'signIn' && <ApplicantSignIn email={form.email} notice={notice} load={() => api.getMe()} errorKey={mentorErrorKey} onSignedIn={(application) => openApplication(application)} onBack={startNew} />}

      {view === 'submitted' && me && (
        <ApplicationView me={me} justSubmitted={justSubmitted} onChange={update} onCorrect={correct} onSignOut={signOut} onStale={(e) => void handleStale(e)} />
      )}

      {view === 'form' && (
        <>
          <ol className="stepper stepper--line" aria-label={t('apply.progress')}>
            {STEPS.map(([label], i) => (
              <li key={label} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
                <span className="stepper-num">{formatNumber(i + 1)}</span>
                <span className="stepper-label">{t(label)}</span>
              </li>
            ))}
          </ol>

          <form ref={formRef} className="card form" onSubmit={next} noValidate>
            <div className="section-head">
              <h2 ref={headingRef} tabIndex={-1}>{t('apply.stepOf', { current: step + 1, total: STEPS.length })}: {t(STEPS[step][1])}</h2>
              {step === DOCUMENTS_STEP && me && <DocumentsCount me={me} />}
            </div>
            <p className="muted">{t(step === DOCUMENTS_STEP ? 'documents.intro' : 'apply.requiredHint')}</p>

            {step === 0 && <PersonalStep {...stepProps} />}
            {step === ACCOUNT_STEP && <AccountStep {...stepProps} consentGivenAt={me ? me.consent_given_at : undefined} />}
            {step === MENTORING_STEP && <MentoringStep {...stepProps} />}
            {step === DOCUMENTS_STEP && me && <DocumentsSection me={me} editable onChange={update} onBusy={(on) => setUploads((n) => n + (on ? 1 : -1))} onStale={(e) => void handleStale(e)} />}
            {step === REVIEW_STEP && me && (
              <ReviewStep
                form={form}
                me={me}
                confirmed={confirmed}
                confirmError={confirmError}
                onConfirm={(value) => { setConfirmed(value); setConfirmError(false); }}
                onEdit={(target) => goTo(target, target < DOCUMENTS_STEP)}
              />
            )}

            {uploads > 0 && <p className="muted">{t('documents.wait')}</p>}
            {formError && <p className="form-error" role="alert">{t(formError)}</p>}
            <div className="form-actions">
              {step > 0 && <Button variant="ghost" disabled={busy || uploads > 0} onClick={() => goTo(step - 1)}>{t('actions.back')}</Button>}
              <Button type="submit" busy={busy} disabled={uploads > 0 || (step === REVIEW_STEP && !!me?.missing_documents.length)}>{t(submitLabel)}</Button>
            </div>
          </form>

          <p className="apply-return">
            {t(me ? 'apply.draftSaved' : 'apply.alreadyApplied')}{' '}
            <button type="button" className="link-button" disabled={busy || uploads > 0} onClick={me ? signOut : () => openSignIn(null)}>{t(me ? 'auth.signOut' : 'apply.alreadyAppliedLink')}</button>
          </p>
        </>
      )}

      <ConfirmDialog
        open={askSpouse}
        title={t('apply.spouseTitle')}
        text={t('apply.spouseText')}
        confirmLabel={t('apply.spouseConfirm')}
        danger
        onCancel={() => setAskSpouse(false)}
        onConfirm={() => void saveDraft()}
      />
    </div>
  );
}
