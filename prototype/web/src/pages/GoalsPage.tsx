import { useState, type FormEvent } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useAction, useApi, useLoad, useSession } from '../state/AppState';
import { LESSONS_PER_TRACK, TRACKS, type Goal, type TrackId } from '../api/types';
import {
  Badge, Button, ConfirmDialog, EmptyState, ErrorState, Loading, Modal, PageHeader, ProgressBar, SelectField, Tabs, TextField,
} from '../components/ui';

/** Personal goals and life-skills tracks (FR-10). Mentees edit; mentors see their mentee's progress. */
export function GoalsPage() {
  const { t } = useI18n();
  const api = useApi();
  const { user } = useSession();
  const ctx = useLoad(async () => {
    if (user!.role === 'mentee') return { menteeId: user!.id, menteeName: user!.name };
    const pair = await api.getPairForUser(user!.id);
    return pair ? { menteeId: pair.menteeId, menteeName: pair.partner.name } : null;
  }, [user!.id]);
  const editable = user!.role === 'mentee';

  return (
    <>
      <PageHeader
        title={t('goals.title')}
        subtitle={editable ? t('goals.subtitleMentee') : ctx.data ? t('goals.subtitleMentor', { name: ctx.data.menteeName }) : undefined}
      />
      {ctx.status === 'loading' && <Loading />}
      {ctx.status === 'error' && <ErrorState error={ctx.error} onRetry={ctx.reload} />}
      {ctx.status === 'ready' && !ctx.data && <EmptyState title={t('chat.noPairTitle')} text={t('chat.noPairText')} />}
      {ctx.status === 'ready' && ctx.data && (
        <div className="split">
          <GoalList menteeId={ctx.data.menteeId} editable={editable} />
          <Tracks menteeId={ctx.data.menteeId} editable={editable} />
        </div>
      )}
    </>
  );
}

type GoalFilter = 'active' | 'done' | 'all';
type GoalSort = 'due' | 'created' | 'title';

function GoalList({ menteeId, editable }: { menteeId: string; editable: boolean }) {
  const { t, formatDate, intlLocale } = useI18n();
  const api = useApi();
  const goals = useLoad(() => api.listGoals(menteeId), [menteeId]);
  const { run, busy } = useAction();
  const [filter, setFilter] = useState<GoalFilter>('active');
  const [sort, setSort] = useState<GoalSort>('due');
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);

  if (goals.status === 'loading') return <section className="card"><Loading /></section>;
  if (goals.status === 'error') return <section className="card"><ErrorState error={goals.error} onRetry={goals.reload} /></section>;

  const all = goals.data;
  const visible = all
    .filter((g) => filter === 'all' || (filter === 'done' ? g.done : !g.done))
    .sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title, intlLocale);
      if (sort === 'created') return b.createdAt.localeCompare(a.createdAt);
      return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
    });
  const today = new Date().toISOString().slice(0, 10);

  return (
    <section className="card">
      <div className="section-head">
        <h2 className="card-title">{t('goals.goalsTitle')}</h2>
        {editable && <Button small onClick={() => setEditing('new')}>{t('goals.add')}</Button>}
      </div>
      <div className="toolbar">
        <Tabs
          label={t('goals.filter')}
          value={filter}
          onChange={setFilter}
          tabs={[
            { id: 'active', label: t('goals.active'), count: all.filter((g) => !g.done).length },
            { id: 'done', label: t('goals.done'), count: all.filter((g) => g.done).length },
            { id: 'all', label: t('goals.all'), count: all.length },
          ]}
        />
        <SelectField label={t('common.sortBy')} value={sort} onChange={(e) => setSort(e.target.value as GoalSort)}>
          <option value="due">{t('goals.sortDue')}</option>
          <option value="created">{t('goals.sortCreated')}</option>
          <option value="title">{t('goals.sortTitle')}</option>
        </SelectField>
      </div>
      <div role="tabpanel" aria-labelledby={`tab-${filter}`}>
        {visible.length === 0 ? (
          <EmptyState title={t('goals.empty')} action={editable && filter !== 'done' ? <Button onClick={() => setEditing('new')}>{t('goals.add')}</Button> : undefined} />
        ) : (
          <ul className="goal-list">
            {visible.map((g) => (
              <li key={g.id} className={`goal${g.done ? ' goal--done' : ''}`}>
                {editable ? (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={g.done}
                      disabled={busy}
                      onChange={async (e) => {
                        const updated = await run(() => api.setGoalDone(g.id, e.target.checked), e.target.checked ? 'goals.completed' : 'goals.reopened');
                        if (updated) goals.setData((list) => list.map((x) => (x.id === g.id ? updated : x)));
                      }}
                    />
                    <span className="goal-title">{g.title}</span>
                  </label>
                ) : (
                  <span className="goal-title">{g.done ? '✓ ' : ''}{g.title}</span>
                )}
                <span className="goal-meta">
                  {g.dueDate && (
                    <Badge tone={!g.done && g.dueDate < today ? 'danger' : 'neutral'}>
                      {t('goals.due', { date: formatDate(g.dueDate, { day: 'numeric', month: 'short', year: 'numeric' }) })}
                    </Badge>
                  )}
                  {editable && (
                    <>
                      <Button small variant="ghost" onClick={() => setEditing(g)} aria-label={t('goals.editNamed', { title: g.title })}>{t('actions.edit')}</Button>
                      <Button small variant="ghost" onClick={() => setDeleting(g)} aria-label={t('goals.deleteNamed', { title: g.title })}>{t('actions.delete')}</Button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editable && (
        <GoalDialog
          goal={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => goals.setData((list) => (list.some((x) => x.id === saved.id) ? list.map((x) => (x.id === saved.id ? saved : x)) : [...list, saved]))}
          menteeId={menteeId}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title={t('goals.deleteTitle')}
        text={t('goals.deleteText', { title: deleting?.title ?? '' })}
        confirmLabel={t('actions.delete')}
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const id = deleting.id;
          const ok = await run(async () => { await api.deleteGoal(id); return true; }, 'goals.deleted');
          if (ok) goals.setData((list) => list.filter((x) => x.id !== id));
          setDeleting(null);
        }}
      />
    </section>
  );
}

function GoalDialog({ goal, onClose, onSaved, menteeId }: { goal: Goal | 'new' | null; onClose: () => void; onSaved: (g: Goal) => void; menteeId: string }) {
  const { t } = useI18n();
  const api = useApi();
  const { run, busy } = useAction();
  const existing = goal && goal !== 'new' ? goal : null;
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [error, setError] = useState<MessageKey | null>(null);
  const [openedFor, setOpenedFor] = useState<Goal | 'new' | null>(null);

  if (goal !== openedFor) {
    setOpenedFor(goal);
    setTitle(existing?.title ?? '');
    setDue(existing?.dueDate ?? '');
    setError(null);
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (value.length < 3) return setError('validation.goalTitle');
    if (value.length > 120) return setError('validation.tooLong');
    const saved = await run(() => api.saveGoal(menteeId, { id: existing?.id, title: value, dueDate: due || null }), existing ? 'goals.updated' : 'goals.created');
    if (saved) {
      onSaved(saved);
      onClose();
    }
  };

  return (
    <Modal open={!!goal} onClose={onClose} title={t(existing ? 'goals.editTitle' : 'goals.addTitle')}>
      <form onSubmit={submit} noValidate className="form">
        <TextField label={t('goals.goalTitle')} placeholder={t('goals.goalPlaceholder')} value={title} onChange={(e) => { setTitle(e.target.value); setError(null); }} error={error ? t(error) : undefined} required maxLength={140} />
        <TextField label={t('goals.dueOptional')} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <div className="form-actions">
          <Button variant="ghost" onClick={onClose}>{t('actions.cancel')}</Button>
          <Button type="submit" busy={busy}>{t('actions.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Tracks({ menteeId, editable }: { menteeId: string; editable: boolean }) {
  const { t, formatNumber } = useI18n();
  const api = useApi();
  const progress = useLoad(() => api.getTrackProgress(menteeId), [menteeId]);
  const { run, busy } = useAction();
  const [openTrack, setOpenTrack] = useState<TrackId | null>(null);

  return (
    <section className="card">
      <h2 className="card-title">{t('goals.tracksTitle')}</h2>
      <p className="muted">{t('goals.tracksIntro')}</p>
      {progress.status === 'loading' && <Loading />}
      {progress.status === 'error' && <ErrorState error={progress.error} onRetry={progress.reload} />}
      {progress.status === 'ready' && (
        <ul className="tracks">
          {TRACKS.map((track) => {
            const done = progress.data[track] ?? [];
            const value = done.length / LESSONS_PER_TRACK;
            const expanded = openTrack === track;
            return (
              <li key={track} className="track">
                <button
                  type="button"
                  className="track-head"
                  aria-expanded={expanded}
                  aria-controls={`track-${track}`}
                  onClick={() => setOpenTrack(expanded ? null : track)}
                >
                  <span className="track-name">{t(`track.${track}` as MessageKey)}</span>
                  <span className="track-pct">{formatNumber(value, { style: 'percent' })}</span>
                  <span aria-hidden="true" className="track-caret">{expanded ? '▴' : '▾'}</span>
                </button>
                <ProgressBar value={value} label={t(`track.${track}` as MessageKey)} />
                {expanded && (
                  <ol id={`track-${track}`} className="lessons">
                    {Array.from({ length: LESSONS_PER_TRACK }, (_, i) => {
                      const isDone = done.includes(i);
                      return (
                        <li key={i} className={isDone ? 'is-done' : ''}>
                          <div>
                            <p className="lesson-title">{t(`lesson.${track}.${i}.title` as MessageKey)}</p>
                            <p className="muted">{t(`lesson.${track}.${i}.text` as MessageKey)}</p>
                          </div>
                          {editable ? (
                            <Button
                              small
                              variant={isDone ? 'ghost' : 'secondary'}
                              disabled={busy}
                              aria-pressed={isDone}
                              onClick={async () => {
                                const next = await run(() => api.setLessonDone(menteeId, track, i, !isDone), isDone ? undefined : 'goals.lessonDone');
                                if (next) progress.setData(() => next);
                              }}
                            >
                              {isDone ? t('goals.lessonUndo') : t('goals.lessonMark')}
                            </Button>
                          ) : (
                            isDone && <Badge tone="teal">{t('goals.done')}</Badge>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
