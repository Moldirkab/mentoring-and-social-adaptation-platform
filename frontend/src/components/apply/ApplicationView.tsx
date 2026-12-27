import { useState } from 'react';
import { errorCode } from '../../api/client';
import { mentorErrorKey, useMentorApi } from '../../api/mentorApi';
import type { MentorMe, MentorStatus } from '../../api/mentorTypes';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { useLabels } from '../../i18n/labels';
import { INTERESTS, type Interest } from '../../api/types';
import { Fox } from '../Illustrations';
import { Badge, Button } from '../ui';
import { DocumentsCount, DocumentsSection } from './DocumentsSection';
import { textToAvailability, textToCity } from './form';

export const STATUS_TONES: Record<MentorStatus, 'neutral' | 'gold' | 'teal' | 'danger'> = { DRAFT: 'neutral', PENDING: 'gold', APPROVED: 'teal', REJECTED: 'danger', SUSPENDED: 'danger' };

/** Confirmation, status, documents and answers of a submitted application. Read-only. */
export function ApplicationView({ me, justSubmitted, onChange, onSignOut, onStale }: {
  me: MentorMe; justSubmitted: boolean; onChange: (update: (me: MentorMe) => MentorMe) => void; onSignOut: () => void; onStale: (error: unknown) => void;
}) {
  const { t, formatDate, formatDateTime } = useI18n();
  const labels = useLabels();
  const api = useMentorApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const pending = me.status === 'PENDING';

  const refresh = async () => {
    setBusy(true);
    setError(null);
    try {
      const fresh = await api.getMe();
      onChange(() => fresh);
    } catch (e) {
      if (errorCode(e) === 'session_expired') onStale(e);
      else setError(mentorErrorKey(e));
    } finally {
      setBusy(false);
    }
  };

  const city = me.city && textToCity(me.city);
  const slots = textToAvailability(me.availability);
  const rows: [MessageKey, string][] = [
    ['fields.fullName', [me.last_name, me.first_name, me.patronymic].filter(Boolean).join(' ')],
    ['fields.email', me.email],
    ['fields.birthDate', me.birth_date ? formatDate(me.birth_date) : ''],
    ['fields.phone', me.phone ?? ''],
    ['fields.city', city ? labels.city(city) : me.city ?? ''],
    ['fields.maritalStatus', me.marital_status ? t(`maritalStatus.${me.marital_status}` as MessageKey) : ''],
    ['fields.interests', me.interests.map((i) => ((INTERESTS as readonly string[]).includes(i) ? labels.interest(i as Interest) : i)).join(', ')],
    ['fields.formats', t(`meetingFormat.${me.meeting_format}` as MessageKey)],
    ['fields.availability', slots ? slots.map(labels.slot).join('; ') : me.availability],
    ['fields.motivation', me.motivation],
    ['fields.experience', me.experience ?? ''],
    ['fields.education', me.education_and_skills ?? ''],
  ];

  return (
    <>
      {justSubmitted && (
        <section className="card center">
          <Fox className="hero-illustration float" />
          <h2 tabIndex={-1} id="application-submitted">{t('apply.submittedTitle')}</h2>
          <p>{t('apply.submittedText', { name: me.first_name })}</p>
        </section>
      )}
      <section className={`card${justSubmitted ? ' subhead' : ''}`}>
        <div className="section-head">
          <h2 tabIndex={-1} id="application-status">{t('apply.statusTitle')}</h2>
          <Badge tone={STATUS_TONES[me.status]}>{t(`mentorStatus.${me.status}` as MessageKey)}</Badge>
        </div>
        <p>{t(`mentorStatusText.${me.status}` as MessageKey)}</p>
        {me.submitted_at && <p className="muted">{t('apply.submittedAt', { date: formatDateTime(me.submitted_at) })}</p>}
        {pending && <p className="muted">{t('apply.reviewNotAvailable')}</p>}
        {error && <p className="form-error" role="alert">{t(error)}</p>}
        <div className="card-actions">
          <Button variant="secondary" small busy={busy} onClick={() => void refresh()}>{t('apply.refresh')}</Button>
          <Button variant="ghost" small onClick={onSignOut}>{t('auth.signOut')}</Button>
        </div>
      </section>

      <section className="card subhead">
        <div className="section-head">
          <h2>{t('documents.title')}</h2>
          <DocumentsCount me={me} />
        </div>
        <p className="muted">{t('documents.closed')}</p>
        <DocumentsSection me={me} onChange={onChange} onBusy={() => {}} onStale={onStale} />
      </section>

      <details className="card subhead">
        <summary>{t('apply.answers')}</summary>
        <div className="review">
          <dl>
            {rows.map(([key, value]) => <div key={key} className="review-row"><dt>{t(key)}</dt><dd>{value || t('apply.notProvided')}</dd></div>)}
          </dl>
        </div>
      </details>
    </>
  );
}
