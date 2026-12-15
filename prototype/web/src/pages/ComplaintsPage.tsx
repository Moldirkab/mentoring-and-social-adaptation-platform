import { useMemo, useState } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useAction, useApi, useLoad, useSession } from '../state/AppState';
import { COMPLAINT_STATUSES, type ComplaintStatus } from '../api/types';
import { Badge, Button, EmptyState, ErrorState, Loading, Modal, PageHeader, SelectField, Tabs, TextArea } from '../components/ui';

type Complaint = Awaited<ReturnType<ReturnType<typeof useApi>['listComplaints']>>[number];
const TONE = { new: 'danger', in_progress: 'gold', resolved: 'teal' } as const;

/** Complaint handling (FR-08, FR-26). */
export function ComplaintsPage() {
  const { t, formatDateTime } = useI18n();
  const api = useApi();
  const complaints = useLoad(() => api.listComplaints(), []);
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [open, setOpen] = useState<Complaint | null>(null);

  const visible = useMemo(
    () => (complaints.data ?? [])
      .filter((c) => filter === 'all' || (filter === 'resolved' ? c.status === 'resolved' : c.status !== 'resolved'))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [complaints.data, filter],
  );
  const count = (f: typeof filter) => (complaints.data ?? []).filter((c) => f === 'all' || (f === 'resolved' ? c.status === 'resolved' : c.status !== 'resolved')).length;

  return (
    <>
      <PageHeader title={t('complaints.title')} subtitle={t('complaints.subtitle')} />
      <Tabs
        label={t('complaints.title')}
        value={filter}
        onChange={setFilter}
        tabs={[
          { id: 'open', label: t('complaints.open'), count: count('open') },
          { id: 'resolved', label: t('complaintStatus.resolved'), count: count('resolved') },
          { id: 'all', label: t('common.all'), count: count('all') },
        ]}
      />
      <div role="tabpanel" aria-labelledby={`tab-${filter}`}>
        {complaints.status === 'loading' && <Loading />}
        {complaints.status === 'error' && <ErrorState error={complaints.error} onRetry={complaints.reload} />}
        {complaints.status === 'ready' && (visible.length === 0 ? (
          <EmptyState title={t('complaints.empty')} />
        ) : (
          <ul className="stack">
            {visible.map((c) => (
              <li key={c.id} className="card row-card">
                <div>
                  <p className="big-name">{t(`complaintCategory.${c.category}` as MessageKey)}</p>
                  <p className="muted">{t('complaints.from', { name: c.authorName })} · {formatDateTime(c.createdAt)}{c.pairLabel ? ` · ${c.pairLabel}` : ''}</p>
                  {c.text ? <p>{c.text}</p> : <p className="muted">{t('complaints.noText')}</p>}
                </div>
                <div className="row-card-side">
                  {c.status === 'new' && <Badge tone="danger">{t('complaints.urgent')}</Badge>}
                  <Badge tone={TONE[c.status]}>{t(`complaintStatus.${c.status}` as MessageKey)}</Badge>
                  <Button small onClick={() => setOpen(c)}>{t('complaints.handle')}</Button>
                </div>
              </li>
            ))}
          </ul>
        ))}
      </div>
      <HandleDialog complaint={open} onClose={() => setOpen(null)} onSaved={(updated) => {
        complaints.setData((list) => list.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
        setOpen(null);
      }} />
    </>
  );
}

function HandleDialog({ complaint, onClose, onSaved }: { complaint: Complaint | null; onClose: () => void; onSaved: (c: Omit<Complaint, 'authorName' | 'pairLabel'>) => void }) {
  const { t, formatDateTime } = useI18n();
  const api = useApi();
  const { user } = useSession();
  const { run, busy } = useAction();
  const [status, setStatus] = useState<ComplaintStatus>('in_progress');
  const [note, setNote] = useState('');
  const [error, setError] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  if ((complaint?.id ?? null) !== lastId) {
    setLastId(complaint?.id ?? null);
    setStatus(complaint?.status === 'new' ? 'in_progress' : complaint?.status ?? 'in_progress');
    setNote('');
    setError(false);
  }

  const save = async () => {
    if (!complaint) return;
    if (status === 'resolved' && note.trim().length < 5) return setError(true);
    const updated = await run(() => api.updateComplaint(complaint.id, status, note, user!.id), 'complaints.saved');
    if (updated) onSaved(updated);
  };

  return (
    <Modal
      open={!!complaint}
      onClose={onClose}
      title={complaint ? t(`complaintCategory.${complaint.category}` as MessageKey) : ''}
      footer={<><Button variant="ghost" onClick={onClose}>{t('actions.cancel')}</Button><Button busy={busy} onClick={save}>{t('actions.save')}</Button></>}
    >
      {complaint && (
        <>
          <p className="muted">{t('complaints.from', { name: complaint.authorName })} · {formatDateTime(complaint.createdAt)}</p>
          {complaint.text && <blockquote className="quote">{complaint.text}</blockquote>}
          {complaint.notes.length > 0 && (
            <>
              <h3 className="subhead">{t('complaints.history')}</h3>
              <ul className="list">
                {complaint.notes.map((n, i) => <li key={i}><span>{n.text}</span><span className="muted">{n.by}, {formatDateTime(n.at)}</span></li>)}
              </ul>
            </>
          )}
          <SelectField label={t('pairs.status')} value={status} onChange={(e) => { setStatus(e.target.value as ComplaintStatus); setError(false); }}>
            {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{t(`complaintStatus.${s}` as MessageKey)}</option>)}
          </SelectField>
          <TextArea
            label={t('complaints.note')}
            hint={t('complaints.noteHint')}
            value={note}
            onChange={(e) => { setNote(e.target.value); setError(false); }}
            error={error ? t('validation.resolutionNote') : undefined}
            rows={3}
          />
          <p className="muted">{t('complaints.pauseHint')}</p>
        </>
      )}
    </Modal>
  );
}
