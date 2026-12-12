import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useAction, useApi, useLoad } from '../state/AppState';
import type { PairStatus, PairSummary } from '../api/types';
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Loading, Modal, PageHeader, SelectField, TextArea, TextField } from '../components/ui';

type Sort = 'inactive' | 'recent' | 'name';
const TONE = { active: 'teal', paused: 'lavender', ended: 'neutral' } as const;

/** Coordinator pair dashboard (FR-06, FR-11, FR-26). */
export function PairsPage() {
  const { t, formatDate, intlLocale } = useI18n();
  const api = useApi();
  const pairs = useLoad(() => api.listPairSummaries(), []);
  const { run, busy } = useAction();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<PairStatus | 'all' | 'inactive'>('all');
  const [sort, setSort] = useState<Sort>('inactive');
  const [action, setAction] = useState<{ pair: PairSummary; to: PairStatus } | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);
  const [chatFor, setChatFor] = useState<PairSummary | null>(null);

  const visible = useMemo(() => {
    if (pairs.status !== 'ready') return [];
    const q = query.trim().toLocaleLowerCase(intlLocale);
    return pairs.data
      .filter((p) => !q || `${p.mentorName} ${p.menteeName}`.toLocaleLowerCase(intlLocale).includes(q))
      .filter((p) => status === 'all' || (status === 'inactive' ? p.pair.status === 'active' && api.isInactive(p.inactiveDays) : p.pair.status === status))
      .sort((a, b) => {
        if (sort === 'name') return a.mentorName.localeCompare(b.mentorName, intlLocale);
        const da = a.inactiveDays ?? Infinity;
        const db = b.inactiveDays ?? Infinity;
        return sort === 'inactive' ? db - da : da - db;
      });
  }, [pairs, query, status, sort, intlLocale, api]);

  const applyStatus = async () => {
    if (!action) return;
    if (action.to === 'ended' && reason.trim().length < 5) return setReasonError(true);
    const toastKey: MessageKey = action.to === 'paused' ? 'pairs.pausedToast' : action.to === 'ended' ? 'pairs.endedToast' : 'pairs.resumedToast';
    const updated = await run(() => api.setPairStatus(action.pair.pair.id, action.to, reason.trim()), toastKey);
    if (updated) pairs.setData((list) => list.map((p) => (p.pair.id === updated.id ? { ...p, pair: updated } : p)));
    setAction(null);
    setReason('');
  };

  return (
    <>
      <PageHeader title={t('pairs.title')} subtitle={t('pairs.subtitle')} actions={<Link to="/matching" className="btn btn--primary">{t('pairs.newPair')}</Link>} />
      <div className="card toolbar">
        <TextField label={t('common.search')} type="search" placeholder={t('pairs.searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <SelectField label={t('pairs.status')} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">{t('common.all')}</option>
          <option value="inactive">{t('pairs.onlyInactive')}</option>
          <option value="active">{t('pairStatus.active')}</option>
          <option value="paused">{t('pairStatus.paused')}</option>
          <option value="ended">{t('pairStatus.ended')}</option>
        </SelectField>
        <SelectField label={t('common.sortBy')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="inactive">{t('pairs.sortInactive')}</option>
          <option value="recent">{t('pairs.sortRecent')}</option>
          <option value="name">{t('common.byName')}</option>
        </SelectField>
      </div>
      {pairs.status === 'loading' && <Loading />}
      {pairs.status === 'error' && <ErrorState error={pairs.error} onRetry={pairs.reload} />}
      {pairs.status === 'ready' && (visible.length === 0 ? (
        <EmptyState title={t('common.noResults')} text={t('common.noResultsText')} />
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <caption className="visually-hidden">{t('pairs.title')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('role.mentor')}</th>
                <th scope="col">{t('role.mentee')}</th>
                <th scope="col">{t('pairs.status')}</th>
                <th scope="col">{t('pairs.lastContact')}</th>
                <th scope="col"><span className="visually-hidden">{t('common.actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const inactive = p.pair.status === 'active' && api.isInactive(p.inactiveDays);
                return (
                  <tr key={p.pair.id} className={inactive ? 'is-inactive' : ''}>
                    <td data-label={t('role.mentor')}>{p.mentorName}</td>
                    <td data-label={t('role.mentee')}>{p.menteeName}</td>
                    <td data-label={t('pairs.status')}>
                      <Badge tone={TONE[p.pair.status]}>{t(`pairStatus.${p.pair.status}` as MessageKey)}</Badge>
                      {p.openComplaints > 0 && <> <Badge tone="danger">{t('pairs.complaints', { count: p.openComplaints })}</Badge></>}
                    </td>
                    <td data-label={t('pairs.lastContact')}>
                      {p.lastContact ? formatDate(p.lastContact, { day: 'numeric', month: 'short' }) : '—'}
                      {inactive && <> <Badge tone="danger">{t('pairs.inactiveFor', { count: p.inactiveDays ?? 0 })}</Badge></>}
                    </td>
                    <td className="table-actions">
                      <Button small variant="ghost" onClick={() => setChatFor(p)}>{t('pairs.viewChat')}</Button>
                      {p.pair.status === 'active' && <Button small variant="secondary" onClick={() => setAction({ pair: p, to: 'paused' })}>{t('pairs.pause')}</Button>}
                      {p.pair.status === 'paused' && <Button small variant="secondary" onClick={() => setAction({ pair: p, to: 'active' })}>{t('pairs.resume')}</Button>}
                      {p.pair.status !== 'ended' && <Button small variant="ghost" onClick={() => setAction({ pair: p, to: 'ended' })}>{t('pairs.end')}</Button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}

      <ConfirmDialog
        open={!!action}
        title={action ? t(`pairs.confirm.${action.to}` as MessageKey) : ''}
        text={action ? t('pairs.confirmText', { mentor: action.pair.mentorName, mentee: action.pair.menteeName }) : ''}
        confirmLabel={action ? t(action.to === 'paused' ? 'pairs.pause' : action.to === 'ended' ? 'pairs.end' : 'pairs.resume') : ''}
        danger={action?.to === 'ended'}
        busy={busy}
        onCancel={() => { setAction(null); setReason(''); setReasonError(false); }}
        onConfirm={applyStatus}
      >
        {action?.to === 'ended' && (
          <TextArea label={t('pairs.endReason')} value={reason} onChange={(e) => { setReason(e.target.value); setReasonError(false); }} error={reasonError ? t('validation.comment') : undefined} required rows={3} />
        )}
        {action && action.to !== 'active' && <p className="muted">{t('pairs.participantsNotified')}</p>}
      </ConfirmDialog>
      <PairChatDialog pair={chatFor} onClose={() => setChatFor(null)} />
    </>
  );
}

/** Coordinator's read-only view of a pair chat, with hiding of messages (FR-07, FR-26). */
function PairChatDialog({ pair, onClose }: { pair: PairSummary | null; onClose: () => void }) {
  const { t, formatDateTime } = useI18n();
  const api = useApi();
  const messages = useLoad(() => (pair ? api.listMessages(pair.pair.id) : Promise.resolve([])), [pair?.pair.id]);
  const names = useLoad(() => api.userNames(), []);
  const { run, busy } = useAction();

  return (
    <Modal open={!!pair} onClose={onClose} title={pair ? t('pairs.chatTitle', { mentor: pair.mentorName, mentee: pair.menteeName }) : ''} wide>
      {messages.status === 'loading' && <Loading />}
      {messages.status === 'error' && <ErrorState error={messages.error} onRetry={messages.reload} />}
      {messages.status === 'ready' && (messages.data.length === 0 ? <p className="muted">{t('chat.emptyTitle')}</p> : (
        <ol className="chat-list chat-list--moderation">
          {messages.data.map((m) => (
            <li key={m.id} className={`bubble${m.hidden ? ' bubble--hidden' : ''}`}>
              <p className="bubble-author">{names.data?.[m.senderId] ?? ''}</p>
              <p>{m.text}</p>
              <time dateTime={m.sentAt}>{formatDateTime(m.sentAt)}</time>
              {m.hidden && <Badge tone="danger">{t('pairs.hidden')}</Badge>}
              <Button
                small
                variant="ghost"
                disabled={busy}
                onClick={async () => {
                  const updated = await run(() => api.setMessageHidden(m.id, !m.hidden), m.hidden ? 'pairs.unhiddenToast' : 'pairs.hiddenToast');
                  if (updated) messages.setData((list) => list.map((x) => (x.id === updated.id ? updated : x)));
                }}
              >
                {m.hidden ? t('pairs.unhide') : t('pairs.hide')}
              </Button>
            </li>
          ))}
        </ol>
      ))}
    </Modal>
  );
}
