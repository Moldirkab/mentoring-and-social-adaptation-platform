import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { adminErrorKey, fullName } from '../../api/adminApi';
import { errorCode } from '../../api/client';
import { APPLICANT_KINDS, useReviewApi, type ApplicantKind, type Application, type Decision } from '../../api/reviewApi';
import { DirectoryStatus } from '../../components/admin/DirectoryStatus';
import { MentorAnswersList, STATUS_TONES } from '../../components/apply/ApplicationView';
import { DecisionDialog } from '../../components/coordinator/DecisionDialog';
import { ReviewDocuments } from '../../components/coordinator/ReviewDocuments';
import { GraduateAnswersList } from '../../components/graduate/GraduateSteps';
import { Badge, Button } from '../../components/ui';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { NotFoundPage } from '../NotFoundPage';

export function ApplicationPage() {
  const { kind, id } = useParams();
  const known = APPLICANT_KINDS.find((k) => k === kind);
  return known && id ? <Review key={`${known}/${id}`} kind={known} id={id} /> : <NotFoundPage />;
}

/** One submitted application with its documents, and the decision (FR-04). */
function Review({ kind, id }: { kind: ApplicantKind; id: string }) {
  const { t, formatDateTime } = useI18n();
  const api = useReviewApi();
  const list = (useLocation().state as { list?: string } | null)?.list ?? `?type=${kind}`;
  const [application, setApplication] = useState<Application | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | MessageKey>('loading');
  const [attempt, setAttempt] = useState(0);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);

  useEffect(() => {
    let left = false;
    setState('loading');
    api.get(kind, id).then(
      (found) => {
        if (left) return;
        setApplication(found);
        setState('ready');
      },
      (error) => { if (!left) setState(adminErrorKey(error)); },
    );
    return () => { left = true; };
  }, [api, kind, id, attempt]);

  /** Another coordinator was faster. An approved graduate of another NGO is not visible any more. */
  const showOtherDecision = async () => {
    setDeciding(null);
    try {
      setApplication(await api.get(kind, id));
      setNotice('review.alreadyDecided');
    } catch (error) {
      setState(errorCode(error) === 'not_found' ? 'review.alreadyDecided' : adminErrorKey(error));
    }
  };

  const back = <p className="back-link"><Link to={`/applications${list}`}>← {t('review.back')}</Link></p>;
  if (state !== 'ready' || !application) {
    return (
      <div className="narrow">
        {back}
        <h1 tabIndex={-1} id="page-title" className="visually-hidden">{t('review.application')}</h1>
        <DirectoryStatus status={state === 'ready' ? 'loading' : state} onRetry={() => setAttempt((n) => n + 1)} />
      </div>
    );
  }

  const pending = application.status === 'PENDING';
  const missing = 'missing_documents' in application ? application.missing_documents : [];
  return (
    <div className="narrow">
      {back}
      <header className="page-header">
        <div>
          <h1 tabIndex={-1} id="page-title">{fullName(application)}</h1>
          <p className="page-subtitle">{t(kind === 'mentors' ? 'apply.title' : 'review.graduateApplication')}</p>
        </div>
      </header>

      {notice && <div className="notice"><p role="status">{t(notice)}</p></div>}

      <section className="card">
        <div className="section-head">
          <h2>{t('apply.statusTitle')}</h2>
          <Badge tone={STATUS_TONES[application.status]}>{t(`mentorStatus.${application.status}`)}</Badge>
        </div>
        {application.submitted_at && <p className="muted">{t('apply.submittedAt', { date: formatDateTime(application.submitted_at) })}</p>}
        {application.reviewed_at && <p className="muted">{t(pending ? 'review.previousDecision' : 'review.decidedAt', { date: formatDateTime(application.reviewed_at) })}</p>}
        {application.review_comment && <p className="warning"><strong>{t('graduate.comment')}</strong> {application.review_comment}</p>}
        {pending && (
          <>
            {missing.length > 0 && <p className="form-error">{t('review.missing')}</p>}
            <div className="card-actions">
              <Button disabled={missing.length > 0} onClick={() => setDeciding('APPROVED')}>{t('review.approve')}</Button>
              <Button variant="danger" onClick={() => setDeciding('REJECTED')}>{t('review.reject')}</Button>
            </div>
          </>
        )}
      </section>

      <section className="card subhead">
        <h2>{t('documents.title')}</h2>
        <ReviewDocuments
          documents={application.documents}
          missing={missing}
          getLink={(documentId, disposition) => api.getDocumentLink(kind, id, documentId, disposition)}
        />
      </section>

      <section className="card subhead">
        <h2>{t('review.answers')}</h2>
        <div className="review">
          {'missing_documents' in application ? <MentorAnswersList me={application} /> : <GraduateAnswersList application={application} />}
        </div>
      </section>

      {deciding && (
        <DecisionDialog
          kind={kind}
          decision={deciding}
          name={fullName(application)}
          onDecide={(comment) => api.decide(kind, id, deciding, comment)}
          onDecided={(updated) => {
            setApplication(updated);
            setDeciding(null);
            setNotice(updated.status === 'APPROVED' ? 'review.approved' : 'review.rejected');
          }}
          onAlreadyDecided={() => void showOtherDecision()}
          onClose={() => setDeciding(null)}
        />
      )}
    </div>
  );
}
