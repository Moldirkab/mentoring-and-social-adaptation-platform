import { useState, type FormEvent } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useLabels } from '../i18n/labels';
import { useAction, useApi, useLoad, useSession } from '../state/AppState';
import { FORMATS, type Meeting, type MeetingFormat } from '../api/types';
import type { PairContext } from '../api/mockApi';
import {
  Badge, Button, ConfirmDialog, EmptyState, ErrorState, IntegrationNote, Loading, Modal, PageHeader, SelectField, Tabs, TextArea, TextField,
} from '../components/ui';

const STATUS_TONE = { proposed: 'gold', confirmed: 'teal', held: 'lavender', cancelled: 'neutral', missed: 'danger' } as const;

/** Meetings of the user's pair (FR-09, FR-29, FR-30, FR-31). */
export function MeetingsPage() {
  const { t } = useI18n();
  const api = useApi();
  const { user } = useSession();
  const ctx = useLoad(() => api.getPairForUser(user!.id), [user!.id]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [version, setVersion] = useState(0);

  return (
    <>
      <PageHeader
        title={t('meetings.title')}
        subtitle={ctx.data ? t('meetings.with', { name: ctx.data.partner.name }) : undefined}
        actions={ctx.data?.pair.status === 'active' && <Button onClick={() => setScheduleOpen(true)}>{t('meetings.schedule')}</Button>}
      />
      {ctx.status === 'loading' && <Loading />}
      {ctx.status === 'error' && <ErrorState error={ctx.error} onRetry={ctx.reload} />}
      {ctx.status === 'ready' && !ctx.data && <EmptyState title={t('chat.noPairTitle')} text={t('chat.noPairText')} />}
      {ctx.status === 'ready' && ctx.data && (
        <>
          <MeetingList ctx={ctx.data} version={version} onSchedule={() => setScheduleOpen(true)} />
          <ScheduleDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} pairId={ctx.data.pair.id} onCreated={() => setVersion((v) => v + 1)} />
        </>
      )}
    </>
  );
}

function MeetingList({ ctx, version, onSchedule }: { ctx: PairContext; version: number; onSchedule: () => void }) {
  const { t, formatDateTime, formatNumber } = useI18n();
  const labels = useLabels();
  const api = useApi();
  const { user } = useSession();
  const meetings = useLoad(() => api.listMeetings(ctx.pair.id), [ctx.pair.id, version]);
  const { run, busy } = useAction();
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [confirm, setConfirm] = useState<{ meeting: Meeting; action: 'decline' | 'cancel' } | null>(null);
  const [outcomeFor, setOutcomeFor] = useState<Meeting | null>(null);
  const [feedbackFor, setFeedbackFor] = useState<Meeting | null>(null);

  if (meetings.status === 'loading') return <Loading />;
  if (meetings.status === 'error') return <ErrorState error={meetings.error} onRetry={meetings.reload} />;

  const now = Date.now();
  const isOpen = (m: Meeting) => m.status === 'proposed' || m.status === 'confirmed';
  const upcoming = meetings.data.filter((m) => isOpen(m) && (new Date(m.startsAt).getTime() > now || m.status === 'confirmed'));
  const past = meetings.data.filter((m) => !upcoming.includes(m)).reverse();
  const list = tab === 'upcoming' ? upcoming : past;

  const replace = (updated?: Meeting) => updated && meetings.setData((all) => all.map((m) => (m.id === updated.id ? updated : m)));

  return (
    <>
      <Tabs
        label={t('meetings.title')}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'upcoming', label: t('meetings.upcoming'), count: upcoming.length },
          { id: 'past', label: t('meetings.past'), count: past.length },
        ]}
      />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {list.length === 0 ? (
          <EmptyState
            title={t(tab === 'upcoming' ? 'meetings.emptyUpcoming' : 'meetings.emptyPast')}
            action={tab === 'upcoming' && ctx.pair.status === 'active' ? <Button onClick={onSchedule}>{t('meetings.schedule')}</Button> : undefined}
          />
        ) : (
          <ul className="stack">
            {list.map((m) => {
              const mine = m.proposedBy === user!.id;
              const overdue = m.status === 'confirmed' && new Date(m.startsAt).getTime() < now;
              const showNote = m.note && (user!.role === 'mentor' || m.note.shared);
              return (
                <li key={m.id} className="card meeting">
                  <div className="meeting-head">
                    <div>
                      <p className="meeting-date">{formatDateTime(m.startsAt)}</p>
                      <p className="muted">
                        {t('meetings.duration', { count: m.durationMin })} · {labels.format(m.format)} ·{' '}
                        {m.format === 'online' ? <a href={m.location} target="_blank" rel="noreferrer">{t('meetings.link')}</a> : m.location}
                      </p>
                      <p className="muted">{mine ? t('meetings.proposedByYou') : t('meetings.proposedBy', { name: ctx.partner.name })}</p>
                    </div>
                    <Badge tone={STATUS_TONE[m.status]}>{t(`meetingStatus.${m.status}` as MessageKey)}</Badge>
                  </div>
                  {overdue && user!.role === 'mentor' && <p className="attention">{t('meetings.needOutcome')}</p>}
                  {showNote && (
                    <div className="note">
                      <p><strong>{t('meetings.noteTopic')}:</strong> {m.note!.topic}</p>
                      <p><strong>{t('meetings.noteOutcome')}:</strong> {m.note!.outcome}</p>
                      {user!.role === 'mentor' && m.note!.concern && <p className="attention"><strong>{t('meetings.noteConcern')}:</strong> {m.note!.concern}</p>}
                    </div>
                  )}
                  {m.feedback && user!.role === 'mentee' && (
                    <p className="muted">{t('meetings.yourRating', { rating: formatNumber(m.feedback.rating) })}</p>
                  )}
                  <div className="card-actions">
                    {m.status === 'proposed' && !mine && (
                      <>
                        <Button small busy={busy} onClick={async () => replace(await run(() => api.respondToMeeting(m.id, true, user!.id), 'meetings.confirmed'))}>{t('meetings.confirm')}</Button>
                        <Button small variant="ghost" onClick={() => setConfirm({ meeting: m, action: 'decline' })}>{t('meetings.decline')}</Button>
                      </>
                    )}
                    {m.status === 'proposed' && mine && <span className="muted">{t('meetings.waitingPartner')}</span>}
                    {overdue && user!.role === 'mentor' && <Button small onClick={() => setOutcomeFor(m)}>{t('meetings.recordOutcome')}</Button>}
                    {isOpen(m) && !overdue && <Button small variant="ghost" onClick={() => setConfirm({ meeting: m, action: 'cancel' })}>{t('meetings.cancel')}</Button>}
                    {m.status === 'held' && user!.role === 'mentee' && !m.feedback && <Button small variant="secondary" onClick={() => setFeedbackFor(m)}>{t('meetings.leaveFeedback')}</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <IntegrationNote textKey="meetings.integration" />
      </div>

      <ConfirmDialog
        open={!!confirm}
        title={t(confirm?.action === 'decline' ? 'meetings.declineTitle' : 'meetings.cancelTitle')}
        text={confirm ? t('meetings.cancelText', { date: formatDateTime(confirm.meeting.startsAt), name: ctx.partner.name }) : ''}
        confirmLabel={t(confirm?.action === 'decline' ? 'meetings.decline' : 'meetings.cancel')}
        danger
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          if (!confirm) return;
          const updated = confirm.action === 'decline'
            ? await run(() => api.respondToMeeting(confirm.meeting.id, false, user!.id), 'meetings.declined')
            : await run(() => api.cancelMeeting(confirm.meeting.id, user!.id), 'meetings.cancelled');
          replace(updated);
          setConfirm(null);
        }}
      />
      <OutcomeDialog meeting={outcomeFor} onClose={() => setOutcomeFor(null)} onSaved={replace} />
      <FeedbackDialog meeting={feedbackFor} onClose={() => setFeedbackFor(null)} onSaved={replace} />
    </>
  );
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function ScheduleDialog({ open, onClose, pairId, onCreated }: { open: boolean; onClose: () => void; pairId: string; onCreated: () => void }) {
  const { t } = useI18n();
  const labels = useLabels();
  const api = useApi();
  const { user } = useSession();
  const { run, busy } = useAction();
  const tomorrow = new Date(Date.now() + 86_400_000);
  const today = new Date();
  const initial = { date: `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`, time: '18:00', duration: '60', format: 'offline' as MeetingFormat, location: '' };
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, MessageKey>>>({});

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    const start = new Date(`${form.date}T${form.time}`);
    if (!form.date) next.date = 'validation.required';
    if (!form.time) next.time = 'validation.required';
    if (form.date && form.time && (Number.isNaN(start.getTime()) || start.getTime() < Date.now() + 3600_000)) next.date = 'validation.meetingFuture';
    if (form.format === 'online') {
      try {
        const url = new URL(form.location);
        if (url.protocol !== 'https:') next.location = 'validation.url';
      } catch {
        next.location = 'validation.url';
      }
    } else if (form.location.trim().length < 3) next.location = 'validation.place';
    setErrors(next);
    if (Object.keys(next).length) return;
    const created = await run(
      () => api.proposeMeeting({ pairId, startsAt: start.toISOString(), durationMin: Number(form.duration), format: form.format, location: form.location.trim() }, user!.id),
      'meetings.proposed',
    );
    if (created) {
      onCreated();
      onClose();
      setForm(initial);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('meetings.schedule')}>
      <form onSubmit={submit} noValidate className="form">
        <div className="grid-2">
          <TextField label={t('fields.date')} type="date" min={`${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`} value={form.date} onChange={(e) => set('date', e.target.value)} error={errors.date && t(errors.date)} required />
          <TextField label={t('fields.time')} type="time" value={form.time} onChange={(e) => set('time', e.target.value)} error={errors.time && t(errors.time)} required />
        </div>
        <SelectField label={t('fields.duration')} value={form.duration} onChange={(e) => set('duration', e.target.value)}>
          {[30, 45, 60, 90, 120].map((d) => <option key={d} value={d}>{t('meetings.duration', { count: d })}</option>)}
        </SelectField>
        <fieldset className="field">
          <legend className="field-label">{t('fields.format')}</legend>
          <div className="chip-row">
            {FORMATS.map((f) => (
              <label key={f} className={`chip${form.format === f ? ' chip--on' : ''}`}>
                <input type="radio" name="format" value={f} checked={form.format === f} onChange={() => set('format', f)} />
                {labels.format(f)}
              </label>
            ))}
          </div>
        </fieldset>
        <TextField
          label={t(form.format === 'online' ? 'fields.videoLink' : 'fields.place')}
          placeholder={form.format === 'online' ? 'https://' : ''}
          value={form.location}
          onChange={(e) => set('location', e.target.value)}
          error={errors.location && t(errors.location)}
          hint={form.format === 'online' ? t('meetings.linkHint') : t('meetings.placeHint')}
          required
        />
        <div className="form-actions">
          <Button variant="ghost" onClick={onClose}>{t('actions.cancel')}</Button>
          <Button type="submit" busy={busy}>{t('meetings.propose')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function OutcomeDialog({ meeting, onClose, onSaved }: { meeting: Meeting | null; onClose: () => void; onSaved: (m?: Meeting) => void }) {
  const { t } = useI18n();
  const api = useApi();
  const { run, busy } = useAction();
  const [held, setHeld] = useState(true);
  const [note, setNote] = useState({ topic: '', outcome: '', concern: '', shared: false });
  const [errors, setErrors] = useState<{ topic?: MessageKey; outcome?: MessageKey }>({});

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!meeting) return;
    const next: typeof errors = {};
    if (held && note.topic.trim().length < 3) next.topic = 'validation.required';
    if (held && note.outcome.trim().length < 3) next.outcome = 'validation.required';
    setErrors(next);
    if (Object.keys(next).length) return;
    const saved = await run(() => api.recordMeetingOutcome(meeting.id, held, held ? { ...note, topic: note.topic.trim(), outcome: note.outcome.trim(), concern: note.concern.trim() } : null), 'meetings.outcomeSaved');
    if (saved) {
      onSaved(saved);
      onClose();
      setNote({ topic: '', outcome: '', concern: '', shared: false });
    }
  };

  return (
    <Modal open={!!meeting} onClose={onClose} title={t('meetings.recordOutcome')}>
      <form onSubmit={submit} noValidate className="form">
        <fieldset className="field">
          <legend className="field-label">{t('meetings.didItHappen')}</legend>
          <div className="chip-row">
            <label className={`chip${held ? ' chip--on' : ''}`}><input type="radio" name="held" checked={held} onChange={() => setHeld(true)} />{t('meetingStatus.held')}</label>
            <label className={`chip${!held ? ' chip--on' : ''}`}><input type="radio" name="held" checked={!held} onChange={() => setHeld(false)} />{t('meetingStatus.missed')}</label>
          </div>
        </fieldset>
        {held && (
          <>
            <TextField label={t('meetings.noteTopic')} value={note.topic} onChange={(e) => setNote({ ...note, topic: e.target.value })} error={errors.topic && t(errors.topic)} required />
            <TextArea label={t('meetings.noteOutcome')} value={note.outcome} onChange={(e) => setNote({ ...note, outcome: e.target.value })} error={errors.outcome && t(errors.outcome)} required />
            <TextArea label={t('meetings.noteConcern')} hint={t('meetings.concernHint')} value={note.concern} onChange={(e) => setNote({ ...note, concern: e.target.value })} rows={2} />
            <label className="check">
              <input type="checkbox" checked={note.shared} onChange={(e) => setNote({ ...note, shared: e.target.checked })} />
              <span>{t('meetings.shareNote')}</span>
            </label>
          </>
        )}
        <div className="form-actions">
          <Button variant="ghost" onClick={onClose}>{t('actions.cancel')}</Button>
          <Button type="submit" busy={busy}>{t('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function FeedbackDialog({ meeting, onClose, onSaved }: { meeting: Meeting | null; onClose: () => void; onSaved: (m?: Meeting) => void }) {
  const { t, formatNumber } = useI18n();
  const api = useApi();
  const { run, busy } = useAction();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!meeting) return;
    if (!rating) return setError(true);
    const saved = await run(() => api.leaveFeedback(meeting.id, rating, comment.trim()), 'meetings.feedbackSaved');
    if (saved) {
      onSaved(saved);
      onClose();
      setRating(0);
      setComment('');
    }
  };

  return (
    <Modal open={!!meeting} onClose={onClose} title={t('meetings.leaveFeedback')}>
      <form onSubmit={submit} noValidate className="form">
        <p className="muted">{t('meetings.feedbackPrivate')}</p>
        <fieldset className={`field${error ? ' field--error' : ''}`}>
          <legend className="field-label">{t('meetings.rating')}</legend>
          <div className="rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={`rating-star${n <= rating ? ' is-on' : ''}`}>
                <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => { setRating(n); setError(false); }} />
                <span aria-hidden="true">★</span>
                <span className="visually-hidden">{t('meetings.ratingValue', { rating: formatNumber(n) })}</span>
              </label>
            ))}
          </div>
          {error && <p className="field-error" role="alert">{t('validation.rating')}</p>}
        </fieldset>
        <TextArea label={t('meetings.comment')} value={comment} onChange={(e) => setComment(e.target.value)} rows={3} />
        <div className="form-actions">
          <Button variant="ghost" onClick={onClose}>{t('actions.cancel')}</Button>
          <Button type="submit" busy={busy}>{t('actions.send')}</Button>
        </div>
      </form>
    </Modal>
  );
}
