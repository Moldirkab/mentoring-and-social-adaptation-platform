import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, errorCode } from '../api/client';
import { graduateErrorKey, useGraduateApi, type GraduateApplication } from '../api/graduateApi';
import { useMentorApi } from '../api/mentorApi';
import { ApplicantSignIn } from '../components/apply/ApplicantSignIn';
import { AccountStep } from '../components/apply/FormSteps';
import { AboutStep, GraduateDocuments, GraduateReview } from '../components/graduate/GraduateSteps';
import { GraduateStatus } from '../components/graduate/GraduateStatus';
import {
  EMPTY_FORM, fromApplication, fromBackendFields, stepOf, toAnswers, toRegistration, validateStep, type GraduateErrors, type GraduateForm,
} from '../components/graduate/form';
import { CheckEmail } from '../components/CheckEmail';
import { Fox } from '../components/Illustrations';
import { Button } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

const STEPS: MessageKey[] = ['graduate.step1', 'apply.step2', 'documents.title', 'apply.step5'];
const [ABOUT_STEP, ACCOUNT_STEP, DOCUMENTS_STEP, REVIEW_STEP] = [0, 1, 2, 3];

/**
 * Public registration of graduates aged 18-23 (FR-02).
 * Step 2 creates the account with a DRAFT application. The graduate confirms the email and signs in,
 * because documents can be uploaded only after sign-in. The last step submits it. A rejected application can be corrected and submitted again.
 */
export function GraduatePage() {
  const { t, formatNumber } = useI18n();
  const client = useMentorApi();
  const api = useGraduateApi();
  const [view, setView] = useState<'loading' | 'form' | 'checkEmail' | 'signIn' | 'status'>(() => (client.getState().session ? 'loading' : 'form'));
  const [step, setStep] = useState(ABOUT_STEP);
  const [form, setForm] = useState<GraduateForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<GraduateErrors>({});
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  /** The application on the server. Null until the account has been created. */
  const [application, setApplication] = useState<GraduateApplication | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmError, setConfirmError] = useState(false);
  const [emailSent, setEmailSent] = useState(true);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [editing, setEditing] = useState(false); // opened from the review, returns to it
  const [uploads, setUploads] = useState(0); // files being uploaded or removed now
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** Set when the session ended, so that unsaved answers survive signing in again. */
  const interrupted = useRef(false);

  const set = <K extends keyof GraduateForm>(key: K, value: GraduateForm[K]) => {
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

  const showErrors = (found: GraduateErrors) => {
    setStep(Math.min(...Object.keys(found).map((f) => stepOf(f as keyof GraduateForm))));
    setErrors(found);
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('.field--error :is(input, select)')?.focus());
  };

  const openSignIn = (reason: MessageKey | null) => {
    interrupted.current = reason === 'apply.sessionExpired';
    setNotice(reason);
    setView('signIn');
  };

  /** Continues a draft, or shows the status of a submitted application. */
  const openApplication = (saved: GraduateApplication, submittedNow = false) => {
    const continues = interrupted.current && application?.application_id === saved.application_id && application.status === saved.status;
    interrupted.current = false;
    setApplication(saved);
    setNotice(null);
    setJustSubmitted(submittedNow);
    // A rejected application is shown as a form only while it is being corrected.
    if (continues && (saved.status === 'DRAFT' || saved.status === 'REJECTED') && form.email) {
      setView('form');
      return;
    }
    if (saved.status !== 'DRAFT') {
      setForm(EMPTY_FORM);
      setView('status');
      focusHeading(submittedNow ? 'application-submitted' : 'application-status');
      return;
    }
    setForm(fromApplication(saved));
    setView('form');
    goTo(saved.documents.length ? REVIEW_STEP : DOCUMENTS_STEP);
  };

  /** The session ended, or the application was changed elsewhere, for example in another tab. */
  const handleStale = async (error: unknown) => {
    if (errorCode(error) !== 'session_expired') {
      try {
        openApplication(await api.getMe());
        return;
      } catch (e) {
        if (errorCode(e) !== 'session_expired') {
          setFormError(graduateErrorKey(e));
          return;
        }
      }
    }
    openSignIn('apply.sessionExpired');
  };

  // A graduate who signed in on the general sign-in page continues without signing in again.
  useEffect(() => {
    if (view !== 'loading') return;
    let left = false;
    api.getMe().then(
      (saved) => { if (!left) openApplication(saved); },
      (error) => { if (!left) openSignIn(graduateErrorKey(error)); },
    );
    return () => { left = true; };
  }, []); // only when the page opens

  const showServerError = async (error: unknown) => {
    const code = errorCode(error);
    if (application && (code === 'session_expired' || code === 'conflict')) {
      await handleStale(error);
      return;
    }
    if (code === 'conflict') {
      showErrors({ email: 'apply.duplicate' });
      return;
    }
    const found = error instanceof ApiError ? fromBackendFields(error.fields) : {};
    if (Object.keys(found).length) showErrors(found);
    setFormError(graduateErrorKey(error));
  };

  /** Runs one request at a time and shows its error. */
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFormError(null);
    try {
      await action();
    } catch (error) {
      await showServerError(error);
    }
    setBusy(false);
  };

  const createAccount = () => run(async () => {
    setEmailSent((await api.register(toRegistration(form))).email_sent);
    // The other answers stay, in case the address was wrong and the form is sent again.
    setForm({ ...form, email: form.email.trim(), password: '', passwordRepeat: '' });
    setView('checkEmail');
    focusHeading('check-email');
  });

  const saveAnswers = () => run(async () => {
    const saved = await api.updateAnswers(toAnswers(form));
    setApplication(saved);
    setForm(fromApplication(saved));
    goTo(editing ? (saved.documents.length ? REVIEW_STEP : DOCUMENTS_STEP) : ACCOUNT_STEP);
  });

  const submit = () => run(async () => {
    try {
      openApplication(await api.submit(), true);
    } catch (error) {
      if (errorCode(error) !== 'validation') throw error;
      setApplication(await api.getMe()); // the documents were removed elsewhere
      goTo(DOCUMENTS_STEP);
      setFormError('graduate.documentRequired');
    }
  });

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (busy || uploads) return;
    if (step === REVIEW_STEP) {
      if (confirmed) void submit();
      else setConfirmError(true);
      return;
    }
    if (step === DOCUMENTS_STEP) {
      if (application!.documents.length) goTo(REVIEW_STEP);
      else setFormError('graduate.documentRequired');
      return;
    }
    if (step === ACCOUNT_STEP && application) {
      goTo(DOCUMENTS_STEP);
      return;
    }
    const found = validateStep(step, form);
    if (Object.keys(found).length) showErrors(found);
    else if (application) void saveAnswers();
    else if (step === ABOUT_STEP) goTo(ACCOUNT_STEP);
    else void createAccount();
  };

  const signOut = () => {
    client.signOut();
    setApplication(null);
    setForm(EMPTY_FORM);
    openSignIn(null);
  };

  const startNew = () => {
    client.signOut();
    interrupted.current = false;
    if (application) setForm(EMPTY_FORM);
    setApplication(null);
    setView('form');
    goTo(ABOUT_STEP);
  };

  const correct = () => {
    setForm(fromApplication(application!));
    setView('form');
    goTo(ABOUT_STEP);
  };

  const update = (change: (prev: GraduateApplication) => GraduateApplication) => {
    setApplication((prev) => prev && change(prev));
    setFormError(null);
  };
  const stepProps = { form, errors, set };
  const submitLabel: MessageKey = step === REVIEW_STEP ? 'apply.submit' : step === ACCOUNT_STEP && !application ? 'admin.createAccount' : editing ? 'apply.saveAndReview' : 'actions.next';

  return (
    <div className="narrow">
      {view === 'status' ? (
        <h1 tabIndex={-1} id="page-title" className="visually-hidden">{t('graduate.title')}</h1>
      ) : (
        <header className="page-header page-header--center">
          <Fox className="header-illustration float" />
          <div>
            <h1 tabIndex={-1} id="page-title">{t('graduate.title')}</h1>
            <p className="page-subtitle">{t('graduate.subtitle')}</p>
          </div>
        </header>
      )}

      {view === 'loading' && <p role="status">{t('common.loading')}</p>}

      {view === 'checkEmail' && <CheckEmail email={form.email} sent={emailSent} onSignIn={() => openSignIn(null)} onWrongEmail={() => { setView('form'); goTo(ACCOUNT_STEP); }} />}

      {view === 'signIn' && (
        <ApplicantSignIn email={form.email} notice={notice} load={() => api.getMe()} errorKey={graduateErrorKey} onSignedIn={(saved) => openApplication(saved)} onBack={startNew} />
      )}

      {view === 'status' && application && (
        <GraduateStatus application={application} justSubmitted={justSubmitted} onChange={update} onCorrect={correct} onSignOut={signOut} onStale={(e) => void handleStale(e)} />
      )}

      {view === 'form' && (
        <>
          <ol className="stepper stepper--line" aria-label={t('apply.progress')}>
            {STEPS.map((label, i) => (
              <li key={label} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
                <span className="stepper-num">{formatNumber(i + 1)}</span>
                <span className="stepper-label">{t(label)}</span>
              </li>
            ))}
          </ol>

          <form ref={formRef} className="card form" onSubmit={next} noValidate>
            <h2 ref={headingRef} tabIndex={-1}>{t('apply.stepOf', { current: step + 1, total: STEPS.length })}: {t(STEPS[step])}</h2>
            <p className="muted">{t(step === DOCUMENTS_STEP ? 'graduate.documentsIntro' : 'apply.requiredHint')}</p>

            {step === ABOUT_STEP && <AboutStep {...stepProps} />}
            {step === ACCOUNT_STEP && <AccountStep {...stepProps} consentText="graduate.consentText" consentGivenAt={application?.consent_given_at} />}
            {step === DOCUMENTS_STEP && application && (
              <GraduateDocuments application={application} editable onChange={update} onBusy={(on) => setUploads((n) => n + (on ? 1 : -1))} onStale={(e) => void handleStale(e)} />
            )}
            {step === REVIEW_STEP && application && (
              <GraduateReview
                application={application}
                confirmed={confirmed}
                confirmError={confirmError}
                onConfirm={(value) => { setConfirmed(value); setConfirmError(false); }}
                onEdit={(target) => goTo(target, target === ABOUT_STEP)}
              />
            )}

            {uploads > 0 && <p className="muted">{t('documents.wait')}</p>}
            {formError && <p className="form-error" role="alert">{t(formError)}</p>}
            <div className="form-actions">
              {step > 0 && <Button variant="ghost" disabled={busy || uploads > 0} onClick={() => goTo(step - 1)}>{t('actions.back')}</Button>}
              <Button type="submit" busy={busy} disabled={uploads > 0}>{t(submitLabel)}</Button>
            </div>
          </form>

          <p className="apply-return">
            {t(application ? 'apply.draftSaved' : 'apply.alreadyApplied')}{' '}
            <button type="button" className="link-button" disabled={busy || uploads > 0} onClick={application ? signOut : () => openSignIn(null)}>{t(application ? 'auth.signOut' : 'apply.alreadyAppliedLink')}</button>
          </p>
        </>
      )}
    </div>
  );
}
