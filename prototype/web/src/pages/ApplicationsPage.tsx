import { useMemo, useState } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useLabels } from '../i18n/labels';
import { useAction, useApi, useLoad, useSession } from '../state/AppState';
import type { ApplicationStatus, MentorApplication } from '../api/types';
import { Badge, Button, EmptyState, ErrorState, IntegrationNote, Loading, Modal, PageHeader, SelectField, Tabs, TextArea, TextField } from '../components/ui';

const TONE = { submitted: 'gold', approved: 'teal', rejected: 'danger' } as const;
type Filter = ApplicationStatus | 'all';
type Sort = 'newest' | 'oldest' | 'name';

/** Mentor applications review (FR-03, FR-04). */
export function ApplicationsPage() {
  const { t, formatDateTime, intlLocale } = useI18n();
  const labels = useLabels();
  const api = useApi();
  const apps = useLoad(() => api.listApplications(), []);
  const [filter, setFilter] = useState<Filter>('submitted');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [open, setOpen] = useState<MentorApplication | null>(null);

  const visible = useMemo(() => {
    if (apps.status !== 'ready') return [];
    const q = query.trim().toLocaleLowerCase(intlLocale);
    return apps.data
      .filter((a) => filter === 'all' || a.status === filter)
      .filter((a) => !q || a.name.toLocaleLowerCase(intlLocale).includes(q) || a.email.toLowerCase().includes(q) || a.interests.some((i) => labels.interest(i).toLocaleLowerCase(intlLocale).includes(q)))
      .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name, intlLocale) : sort === 'oldest' ? a.submittedAt.localeCompare(b.submittedAt) : b.submittedAt.localeCompare(a.submittedAt)));
  }, [apps, filter, query, sort, intlLocale, labels]);

  const count = (s: Filter) => (apps.data ?? []).filter((a) => s === 'all' || a.status === s).length;

  return (
    <>
      <PageHeader title={t('applications.title')} subtitle={t('applications.subtitle')} />
      <div className="toolbar card">
        <TextField label={t('common.search')} type="search" placeholder={t('applications.searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <SelectField label={t('common.sortBy')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="newest">{t('common.newest')}</option>
          <option value="oldest">{t('common.oldest')}</option>
          <option value="name">{t('common.byName')}</option>
        </SelectField>
      </div>
      <Tabs
        label={t('applications.filter')}
        value={filter}
        onChange={setFilter}
        tabs={(['submitted', 'approved', 'rejected', 'all'] as Filter[]).map((s) => ({
          id: s, label: t(s === 'all' ? 'common.all' : (`applicationStatus.${s}` as MessageKey)), count: apps.status === 'ready' ? count(s) : undefined,
        }))}
      />
      <div role="tabpanel" aria-labelledby={`tab-${filter}`}>
        {apps.status === 'loading' && <Loading />}
        {apps.status === 'error' && <ErrorState error={apps.error} onRetry={apps.reload} />}
        {apps.status === 'ready' && (visible.length === 0 ? (
          <EmptyState title={t(query ? 'common.noResults' : 'applications.empty')} text={query ? t('common.noResultsText') : undefined} />
        ) : (
          <ul className="stack">
            {visible.map((a) => (
              <li key={a.id} className="card row-card">
                <div>
                  <p className="big-name">{a.name}</p>
                  <p className="muted">{labels.city(a.city)} · {a.formats.map(labels.format).join(', ')} · {formatDateTime(a.submittedAt)}</p>
                  <p className="tags">{a.interests.map((i) => <Badge key={i}>{labels.interest(i)}</Badge>)}</p>
                </div>
                <div className="row-card-side">
                  <Badge tone={TONE[a.status]}>{t(`applicationStatus.${a.status}` as MessageKey)}</Badge>
                  <Button small variant={a.status === 'submitted' ? 'primary' : 'secondary'} onClick={() => setOpen(a)}>
                    {a.status === 'submitted' ? t('applications.review') : t('actions.view')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ))}
      </div>
      <ReviewDialog
        app={open}
        onClose={() => setOpen(null)}
        onDecided={(updated) => {
          apps.setData((list) => list.map((a) => (a.id === updated.id ? updated : a)));
          setOpen(updated);
        }}
      />
    </>
  );
}

function ReviewDialog({ app, onClose, onDecided }: { app: MentorApplication | null; onClose: () => void; onDecided: (a: MentorApplication) => void }) {
  const { t, formatDateTime } = useI18n();
  const labels = useLabels();
  const api = useApi();
  const { user } = useSession();
  const { run, busy } = useAction();
  const [comment, setComment] = useState('');
  const [error, setError] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  if ((app?.id ?? null) !== lastId) {
    setLastId(app?.id ?? null);
    setComment('');
    setError(false);
  }

  const decide = async (status: 'approved' | 'rejected') => {
    if (!app) return;
    if (comment.trim().length < 5) return setError(true);
    const updated = await run(() => api.decideApplication(app.id, status, comment.trim(), user!.id), status === 'approved' ? 'applications.approvedToast' : 'applications.rejectedToast');
    if (updated) onDecided(updated);
  };

  return (
    <Modal
      open={!!app}
      onClose={onClose}
      title={app ? t('applications.reviewTitle', { name: app.name }) : ''}
      wide
      footer={app?.status === 'submitted' ? (
        <>
          <Button variant="ghost" onClick={onClose}>{t('actions.cancel')}</Button>
          <Button variant="danger" busy={busy} onClick={() => decide('rejected')}>{t('applications.reject')}</Button>
          <Button busy={busy} onClick={() => decide('approved')}>{t('applications.approve')}</Button>
        </>
      ) : <Button onClick={onClose}>{t('actions.close')}</Button>}
    >
      {app && (
        <>
          <dl className="details">
            <dt>{t('fields.email')}</dt><dd>{app.email}</dd>
            <dt>{t('fields.phone')}</dt><dd>{app.phone}</dd>
            <dt>{t('fields.city')}</dt><dd>{labels.city(app.city)}</dd>
            <dt>{t('fields.formats')}</dt><dd>{app.formats.map(labels.format).join(', ')}</dd>
            <dt>{t('fields.interests')}</dt><dd>{app.interests.map(labels.interest).join(', ')}</dd>
            <dt>{t('fields.availability')}</dt><dd>{app.availability.map(labels.slot).join('; ')}</dd>
            <dt>{t('fields.experience')}</dt><dd>{app.experience}</dd>
            <dt>{t('fields.motivation')}</dt><dd>{app.motivation}</dd>
            <dt>{t('fields.certificate')}</dt><dd>{app.certificateFileName}</dd>
          </dl>
          <IntegrationNote textKey="applications.documentIntegration" />
          {app.decision ? (
            <div className="note">
              <p><Badge tone={TONE[app.status]}>{t(`applicationStatus.${app.status}` as MessageKey)}</Badge> {app.decision.by}, {formatDateTime(app.decision.at)}</p>
              <p>{app.decision.comment}</p>
            </div>
          ) : (
            <TextArea
              label={t('applications.comment')}
              hint={t('applications.commentHint')}
              value={comment}
              onChange={(e) => { setComment(e.target.value); setError(false); }}
              error={error ? t('validation.comment') : undefined}
              required
            />
          )}
        </>
      )}
    </Modal>
  );
}
