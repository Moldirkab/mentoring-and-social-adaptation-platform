import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useApi, useLoad, useSession } from '../state/AppState';
import { LESSONS_PER_TRACK, TRACKS, type User } from '../api/types';
import { Badge, Button, EmptyState, ErrorState, Loading, ProgressBar } from '../components/ui';
import { PrinceOnPlanet } from '../components/Illustrations';
import { ReportProblemDialog } from '../components/ReportProblemDialog';

export function HomePage() {
  const { user } = useSession();
  if (!user) return null;
  return user.role === 'coordinator' ? <CoordinatorHome user={user} /> : <ParticipantHome user={user} />;
}

function Greeting({ user, subtitleKey }: { user: User; subtitleKey: MessageKey }) {
  const { t } = useI18n();
  return (
    <section className="hero">
      <div>
        <h1 tabIndex={-1} id="page-title">{t('home.greeting', { name: user.name.split(' ')[0] })}</h1>
        <p className="page-subtitle">{t(subtitleKey)}</p>
      </div>
      <PrinceOnPlanet className="hero-illustration float" />
    </section>
  );
}

function ParticipantHome({ user }: { user: User }) {
  const { t, formatDateTime, formatNumber } = useI18n();
  const api = useApi();
  const [reportOpen, setReportOpen] = useState(false);
  const data = useLoad(async () => {
    const ctx = await api.getPairForUser(user.id);
    if (!ctx) return { ctx, meetings: [], goals: [], progress: {} };
    const [meetings, goals, progress] = await Promise.all([
      api.listMeetings(ctx.pair.id),
      api.listGoals(ctx.menteeId),
      api.getTrackProgress(ctx.menteeId),
    ]);
    return { ctx, meetings, goals, progress };
  }, [user.id]);

  return (
    <>
      <Greeting user={user} subtitleKey={user.role === 'mentee' ? 'home.menteeSubtitle' : 'home.mentorSubtitle'} />
      {data.status === 'loading' && <Loading />}
      {data.status === 'error' && <ErrorState error={data.error} onRetry={data.reload} />}
      {data.status === 'ready' && !data.data.ctx && (
        <EmptyState title={t('home.noPairTitle')} text={t(user.role === 'mentee' ? 'home.noPairMentee' : 'home.noPairMentor')} />
      )}
      {data.status === 'ready' && data.data.ctx && (() => {
        const { ctx, meetings, goals, progress } = data.data;
        const upcoming = meetings.filter((m) => ['proposed', 'confirmed'].includes(m.status) && new Date(m.startsAt) > new Date());
        const next = upcoming[0];
        const waitingForMe = meetings.filter((m) => m.status === 'proposed' && m.proposedBy !== user.id).length;
        const needNotes = user.role === 'mentor' ? meetings.filter((m) => m.status === 'confirmed' && new Date(m.startsAt) < new Date()).length : 0;
        const goalsDone = goals.filter((g) => g.done).length;
        const lessonsDone = TRACKS.reduce((n, tr) => n + (progress[tr]?.length ?? 0), 0);
        const lessonsTotal = TRACKS.length * LESSONS_PER_TRACK;
        return (
          <div className="grid-cards">
            <article className="card">
              <h2 className="card-title">{t(user.role === 'mentee' ? 'home.yourMentor' : 'home.yourMentee')}</h2>
              <p className="big-name">{ctx.partner.name}</p>
              {ctx.pair.status !== 'active' && <Badge tone="lavender">{t(`pairStatus.${ctx.pair.status}` as MessageKey)}</Badge>}
              <div className="card-actions">
                <Link to="/chat" className="btn btn--primary">{t('home.openChat')}</Link>
                <Button variant="ghost" onClick={() => setReportOpen(true)}>{t('report.button')}</Button>
              </div>
            </article>

            <article className="card">
              <h2 className="card-title">{t('home.nextMeeting')}</h2>
              {next ? (
                <>
                  <p className="big-name">{formatDateTime(next.startsAt)}</p>
                  <Badge tone={next.status === 'confirmed' ? 'teal' : 'gold'}>{t(`meetingStatus.${next.status}` as MessageKey)}</Badge>
                </>
              ) : (
                <p className="muted">{t('home.noUpcoming')}</p>
              )}
              {waitingForMe > 0 && <p className="attention">{t('home.waitingForYou', { count: waitingForMe })}</p>}
              {needNotes > 0 && <p className="attention">{t('home.needNotes', { count: needNotes })}</p>}
              <div className="card-actions">
                <Link to="/meetings" className="btn btn--secondary">{t('home.toMeetings')}</Link>
              </div>
            </article>

            <article className="card">
              <h2 className="card-title">{t('home.progress')}</h2>
              <p>{t('home.goalsDone', { done: formatNumber(goalsDone), total: formatNumber(goals.length) })}</p>
              <ProgressBar value={goals.length ? goalsDone / goals.length : 0} label={t('nav.goals')} />
              <p>{t('home.lessonsDone', { done: formatNumber(lessonsDone), total: formatNumber(lessonsTotal) })}</p>
              <ProgressBar value={lessonsDone / lessonsTotal} label={t('goals.tracksTitle')} />
              <div className="card-actions">
                <Link to="/goals" className="btn btn--secondary">{t('home.toGoals')}</Link>
              </div>
            </article>
          </div>
        );
      })()}
      <ReportProblemDialog open={reportOpen} onClose={() => setReportOpen(false)} pairId={data.data?.ctx?.pair.id ?? null} />
    </>
  );
}

function CoordinatorHome({ user }: { user: User }) {
  const { t, formatNumber } = useI18n();
  const api = useApi();
  const data = useLoad(async () => {
    const [pairs, applications, complaints, mentees] = await Promise.all([
      api.listPairSummaries(), api.listApplications(), api.listComplaints(), api.listMenteesWithoutPair(),
    ]);
    return { pairs, applications, complaints, mentees };
  }, []);

  return (
    <>
      <Greeting user={user} subtitleKey="home.coordinatorSubtitle" />
      {data.status === 'loading' && <Loading />}
      {data.status === 'error' && <ErrorState error={data.error} onRetry={data.reload} />}
      {data.status === 'ready' && (() => {
        const { pairs, applications, complaints, mentees } = data.data;
        const active = pairs.filter((p) => p.pair.status === 'active');
        const inactive = active.filter((p) => api.isInactive(p.inactiveDays));
        const pending = applications.filter((a) => a.status === 'submitted');
        const open = complaints.filter((c) => c.status !== 'resolved');
        const kpis: { label: MessageKey; value: number; to: string; tone?: 'danger' }[] = [
          { label: 'kpi.activePairs', value: active.length, to: '/pairs' },
          { label: 'kpi.inactivePairs', value: inactive.length, to: '/pairs', tone: inactive.length ? 'danger' : undefined },
          { label: 'kpi.pendingApplications', value: pending.length, to: '/applications' },
          { label: 'kpi.openComplaints', value: open.length, to: '/complaints', tone: open.length ? 'danger' : undefined },
          { label: 'kpi.waitingMentees', value: mentees.length, to: '/matching' },
        ];
        return (
          <>
            <ul className="kpis">
              {kpis.map((k) => (
                <li key={k.label}>
                  <Link to={k.to} className={`kpi${k.tone ? ' kpi--danger' : ''}`}>
                    <span className="kpi-value">{formatNumber(k.value)}</span>
                    <span className="kpi-label">{t(k.label)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="grid-cards">
              <article className="card">
                <h2 className="card-title">{t('home.attention')}</h2>
                {inactive.length === 0 && open.length === 0 && pending.length === 0 ? (
                  <p className="muted">{t('home.allCalm')}</p>
                ) : (
                  <ul className="list">
                    {inactive.map((p) => (
                      <li key={p.pair.id}>
                        <Link to="/pairs">{p.mentorName} — {p.menteeName}</Link>
                        <Badge tone="danger">{t('pairs.inactiveFor', { count: p.inactiveDays ?? 0 })}</Badge>
                      </li>
                    ))}
                    {open.map((c) => (
                      <li key={c.id}>
                        <Link to="/complaints">{t(`complaintCategory.${c.category}` as MessageKey)} · {c.authorName}</Link>
                        <Badge tone="danger">{t(`complaintStatus.${c.status}` as MessageKey)}</Badge>
                      </li>
                    ))}
                    {pending.map((a) => (
                      <li key={a.id}>
                        <Link to="/applications">{a.name}</Link>
                        <Badge tone="gold">{t('applicationStatus.submitted')}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
              <article className="card">
                <h2 className="card-title">{t('home.waitingTitle')}</h2>
                {mentees.length === 0 ? (
                  <p className="muted">{t('home.noWaiting')}</p>
                ) : (
                  <ul className="list">
                    {mentees.map((m) => (
                      <li key={m.userId}>
                        <Link to={`/matching?mentee=${m.userId}`}>{m.name}</Link>
                        <span className="muted">{t('common.age', { count: m.age })}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </div>
          </>
        );
      })()}
    </>
  );
}
