import { useState } from 'react';
import { errorCode } from '../../api/client';
import { graduateErrorKey, useGraduateApi, type GraduateApplication } from '../../api/graduateApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { STATUS_TONES } from '../apply/ApplicationView';
import { Fox } from '../Illustrations';
import { Badge, Button } from '../ui';
import { GraduateAnswersList, GraduateDocuments } from './GraduateSteps';

/** Status, documents and answers of a submitted application. A rejected one can be corrected. */
export function GraduateStatus({ application, justSubmitted, onChange, onCorrect, onSignOut, onStale }: {
  application: GraduateApplication;
  justSubmitted: boolean;
  onChange: (update: (application: GraduateApplication) => GraduateApplication) => void;
  onCorrect: () => void;
  onSignOut: () => void;
  onStale: (error: unknown) => void;
}) {
  const { t, formatDateTime } = useI18n();
  const api = useGraduateApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const { status } = application;

  const refresh = async () => {
    setBusy(true);
    setError(null);
    try {
      const fresh = await api.getMe();
      onChange(() => fresh);
    } catch (e) {
      if (errorCode(e) === 'session_expired') onStale(e);
      else setError(graduateErrorKey(e));
    }
    setBusy(false);
  };

  return (
    <>
      {justSubmitted && status === 'PENDING' && (
        <section className="card center">
          <Fox className="hero-illustration float" />
          <h2 tabIndex={-1} id="application-submitted">{t('apply.submittedTitle')}</h2>
          <p>{t('apply.submittedText', { name: application.first_name })}</p>
        </section>
      )}
      <section className={`card${justSubmitted ? ' subhead' : ''}`}>
        <div className="section-head">
          <h2 tabIndex={-1} id="application-status">{t('apply.statusTitle')}</h2>
          <Badge tone={STATUS_TONES[status]}>{t(`mentorStatus.${status}`)}</Badge>
        </div>
        <p>{t(`graduateStatusText.${status}`)}</p>
        {application.review_comment && status !== 'PENDING' && <p className="warning"><strong>{t('graduate.comment')}</strong> {application.review_comment}</p>}
        {application.submitted_at && <p className="muted">{t('apply.submittedAt', { date: formatDateTime(application.submitted_at) })}</p>}
        {error && <p className="form-error" role="alert">{t(error)}</p>}
        <div className="card-actions">
          {status === 'REJECTED' && <Button small onClick={onCorrect}>{t('graduate.correct')}</Button>}
          <Button variant="secondary" small busy={busy} onClick={() => void refresh()}>{t('apply.refresh')}</Button>
          <Button variant="ghost" small onClick={onSignOut}>{t('auth.signOut')}</Button>
        </div>
      </section>

      {application.documents.length > 0 && (
        <section className="card subhead">
          <h2>{t('documents.title')}</h2>
          <GraduateDocuments application={application} editable={false} onChange={onChange} onStale={onStale} />
        </section>
      )}

      <details className="card subhead">
        <summary>{t('apply.answers')}</summary>
        <div className="review"><GraduateAnswersList application={application} /></div>
      </details>
    </>
  );
}
