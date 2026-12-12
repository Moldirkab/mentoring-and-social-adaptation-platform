import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useLabels } from '../i18n/labels';
import { useAction, useApi, useLoad } from '../state/AppState';
import { DEFAULT_WEIGHTS } from '../api/matching';
import { CITIES, FORMATS, INTERESTS, type MatchResult, type MatchWeights, type MenteeProfile } from '../api/types';
import {
  Badge, Button, ConfirmDialog, EmptyState, ErrorState, IntegrationNote, Loading, PageHeader, ProgressBar, SelectField, Tabs, TextField,
} from '../components/ui';

const CRITERIA = ['interests', 'city', 'availability', 'preferences'] as const;

export function MatchingPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<'recommend' | 'catalogue'>('recommend');
  return (
    <>
      <PageHeader title={t('matching.title')} subtitle={t('matching.subtitle')} />
      <Tabs
        label={t('matching.title')}
        value={tab}
        onChange={setTab}
        tabs={[{ id: 'recommend', label: t('matching.tabRecommend') }, { id: 'catalogue', label: t('matching.tabCatalogue') }]}
      />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'recommend' ? <Recommendations /> : <Catalogue />}
      </div>
    </>
  );
}

function Recommendations() {
  const { t, formatNumber, formatDate } = useI18n();
  const labels = useLabels();
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const mentees = useLoad(() => api.listMenteesWithoutPair(), []);
  const savedWeights = useLoad(() => api.getWeights(), []);
  const [weights, setWeights] = useState<MatchWeights>(DEFAULT_WEIGHTS);
  const [chosen, setChosen] = useState<MatchResult | null>(null);
  const [created, setCreated] = useState<{ mentor: string; mentee: string } | null>(null);
  const { run, busy } = useAction();
  const menteeId = params.get('mentee') ?? '';

  useEffect(() => {
    if (savedWeights.status === 'ready') setWeights(savedWeights.data);
  }, [savedWeights.status, savedWeights.data]);

  // Recalculate shortly after the sliders stop moving, not on every step.
  const [applied, setApplied] = useState(weights);
  useEffect(() => {
    const id = setTimeout(() => setApplied(weights), 250);
    return () => clearTimeout(id);
  }, [weights]);

  const mentee: (MenteeProfile & { age: number }) | undefined = mentees.data?.find((m) => m.userId === menteeId);
  const results = useLoad(
    () => (mentee ? api.recommend(mentee.userId, applied) : Promise.resolve([])),
    [mentee?.userId, applied.interests, applied.city, applied.availability, applied.preferences],
  );

  if (mentees.status === 'loading') return <Loading />;
  if (mentees.status === 'error') return <ErrorState error={mentees.error} onRetry={mentees.reload} />;

  return (
    <div className="split split--wide-right">
      <section className="card">
        <SelectField
          label={t('matching.chooseMentee')}
          value={menteeId}
          onChange={(e) => {
            setCreated(null);
            setParams(e.target.value ? { mentee: e.target.value } : {});
          }}
        >
          <option value="">{t('fields.select')}</option>
          {mentees.data.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
        </SelectField>
        {mentees.data.length === 0 && <p className="muted">{t('home.noWaiting')}</p>}
        {mentee && (
          <dl className="details details--compact">
            <dt>{t('matching.age')}</dt><dd>{t('common.age', { count: mentee.age })} ({formatDate(mentee.birthDate)})</dd>
            <dt>{t('fields.city')}</dt><dd>{labels.city(mentee.city)}</dd>
            <dt>{t('fields.interests')}</dt><dd>{mentee.interests.map(labels.interest).join(', ')}</dd>
            <dt>{t('fields.availability')}</dt><dd>{mentee.availability.map(labels.slot).join('; ')}</dd>
            <dt>{t('matching.prefFormat')}</dt><dd>{mentee.preferredFormat === 'any' ? t('common.any') : labels.format(mentee.preferredFormat)}</dd>
            <dt>{t('matching.prefGender')}</dt><dd>{mentee.preferredMentorGender === 'any' ? t('common.any') : t(`gender.${mentee.preferredMentorGender}` as MessageKey)}</dd>
            {mentee.age < 18 && <><dt>{t('matching.consent')}</dt><dd>{mentee.guardianConsent ? t('common.yes') : t('common.no')}</dd></>}
          </dl>
        )}

        <h3 className="subhead">{t('matching.weights')}</h3>
        <p className="muted">{t('matching.weightsHint')}</p>
        {CRITERIA.map((c) => (
          <div className="range" key={c}>
            <label htmlFor={`w-${c}`}>{t(`criterion.${c}` as MessageKey)}</label>
            <input id={`w-${c}`} type="range" min={0} max={100} step={5} value={weights[c]} onChange={(e) => setWeights({ ...weights, [c]: Number(e.target.value) })} />
            <output htmlFor={`w-${c}`}>{formatNumber(weights[c])}</output>
          </div>
        ))}
        <div className="card-actions">
          <Button small variant="secondary" busy={busy} onClick={() => run(() => api.saveWeights(weights), 'matching.weightsSaved')}>{t('matching.saveWeights')}</Button>
          <Button small variant="ghost" onClick={() => setWeights(DEFAULT_WEIGHTS)}>{t('matching.resetWeights')}</Button>
        </div>
      </section>

      <section aria-live="polite">
        {created && (
          <div className="card success" role="status">
            <p><strong>{t('matching.pairCreatedTitle')}</strong></p>
            <p>{t('matching.pairCreatedText', { mentor: created.mentor, mentee: created.mentee })}</p>
            <Link className="btn btn--secondary" to="/pairs">{t('matching.toPairs')}</Link>
          </div>
        )}
        {!mentee && !created && <EmptyState title={t('matching.pickMentee')} text={t('matching.pickMenteeText')} />}
        {mentee && results.status === 'loading' && <Loading label={t('matching.calculating')} />}
        {mentee && results.status === 'error' && <ErrorState error={results.error} onRetry={results.reload} />}
        {mentee && results.status === 'ready' && (results.data.length === 0 ? (
          <EmptyState title={t('matching.noCandidates')} text={t('matching.noCandidatesText')} />
        ) : (
          <ol className="stack">
            {results.data.map((r, i) => (
              <li key={r.mentor.userId} className="card match">
                <div className="match-head">
                  <span className="match-rank" aria-label={t('matching.rank', { rank: i + 1 })}>{formatNumber(i + 1)}</span>
                  <div>
                    <p className="big-name">{r.mentor.name}</p>
                    <p className="muted">{labels.city(r.mentor.city)} · {r.mentor.formats.map(labels.format).join(', ')} · {t('matching.load', { active: formatNumber(r.activePairs), limit: formatNumber(r.mentor.pairLimit) })}</p>
                  </div>
                  <span className="match-total">{formatNumber(r.total, { style: 'percent' })}</span>
                </div>
                <ul className="criteria">
                  {CRITERIA.map((c) => (
                    <li key={c}>
                      <span>{t(`criterion.${c}` as MessageKey)}</span>
                      <ProgressBar value={r.criteria[c]} label={t(`criterion.${c}` as MessageKey)} />
                      <span className="muted">{formatNumber(r.criteria[c], { style: 'percent' })}</span>
                    </li>
                  ))}
                </ul>
                {r.sharedInterests.length > 0 && (
                  <p className="tags">{t('matching.shared')}: {r.sharedInterests.map((s) => <Badge key={s} tone="teal">{labels.interest(s)}</Badge>)}</p>
                )}
                <div className="card-actions">
                  <Button onClick={() => setChosen(r)}>{t('matching.createPair')}</Button>
                </div>
              </li>
            ))}
          </ol>
        ))}
        <IntegrationNote textKey="matching.aiNote" />
      </section>

      <ConfirmDialog
        open={!!chosen}
        title={t('matching.confirmTitle')}
        text={chosen && mentee ? t('matching.confirmText', { mentor: chosen.mentor.name, mentee: mentee.name }) : ''}
        confirmLabel={t('matching.createPair')}
        busy={busy}
        onCancel={() => setChosen(null)}
        onConfirm={async () => {
          if (!chosen || !mentee) return;
          const pair = await run(() => api.createPair(mentee.userId, chosen.mentor.userId), 'matching.pairCreatedToast');
          if (pair) {
            setCreated({ mentor: chosen.mentor.name, mentee: mentee.name });
            mentees.setData((list) => list.filter((m) => m.userId !== mentee.userId));
            setParams({});
          }
          setChosen(null);
        }}
      />
    </div>
  );
}

function Catalogue() {
  const { t, formatNumber, intlLocale } = useI18n();
  const labels = useLabels();
  const api = useApi();
  const mentors = useLoad(() => api.listMentors(), []);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [format, setFormat] = useState('');
  const [interest, setInterest] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [sort, setSort] = useState<'name' | 'free'>('name');

  const visible = useMemo(() => {
    if (mentors.status !== 'ready') return [];
    const q = query.trim().toLocaleLowerCase(intlLocale);
    return mentors.data
      .filter((m) => !q || m.name.toLocaleLowerCase(intlLocale).includes(q))
      .filter((m) => !city || m.city === city)
      .filter((m) => !format || m.formats.includes(format as (typeof FORMATS)[number]))
      .filter((m) => !interest || m.interests.includes(interest as (typeof INTERESTS)[number]))
      .filter((m) => !freeOnly || m.activePairs < m.pairLimit)
      .sort((a, b) => (sort === 'free' ? (b.pairLimit - b.activePairs) - (a.pairLimit - a.activePairs) : a.name.localeCompare(b.name, intlLocale)));
  }, [mentors, query, city, format, interest, freeOnly, sort, intlLocale]);

  const reset = () => {
    setQuery(''); setCity(''); setFormat(''); setInterest(''); setFreeOnly(false);
  };

  return (
    <>
      <div className="card filters">
        <TextField label={t('common.search')} type="search" placeholder={t('matching.searchMentor')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <SelectField label={t('fields.city')} value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">{t('common.all')}</option>
          {CITIES.map((c) => <option key={c} value={c}>{labels.city(c)}</option>)}
        </SelectField>
        <SelectField label={t('fields.format')} value={format} onChange={(e) => setFormat(e.target.value)}>
          <option value="">{t('common.all')}</option>
          {FORMATS.map((f) => <option key={f} value={f}>{labels.format(f)}</option>)}
        </SelectField>
        <SelectField label={t('fields.interest')} value={interest} onChange={(e) => setInterest(e.target.value)}>
          <option value="">{t('common.all')}</option>
          {INTERESTS.map((i) => <option key={i} value={i}>{labels.interest(i)}</option>)}
        </SelectField>
        <SelectField label={t('common.sortBy')} value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'free')}>
          <option value="name">{t('common.byName')}</option>
          <option value="free">{t('matching.byCapacity')}</option>
        </SelectField>
        <label className="check">
          <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} />
          <span>{t('matching.freeOnly')}</span>
        </label>
        <Button small variant="ghost" onClick={reset}>{t('common.resetFilters')}</Button>
      </div>
      {mentors.status === 'loading' && <Loading />}
      {mentors.status === 'error' && <ErrorState error={mentors.error} onRetry={mentors.reload} />}
      {mentors.status === 'ready' && (
        <>
          <p className="muted" role="status">{t('common.found', { count: visible.length })}</p>
          {visible.length === 0 ? (
            <EmptyState title={t('common.noResults')} text={t('common.noResultsText')} action={<Button variant="secondary" onClick={reset}>{t('common.resetFilters')}</Button>} />
          ) : (
            <ul className="grid-cards">
              {visible.map((m) => (
                <li key={m.userId} className="card">
                  <p className="big-name">{m.name}</p>
                  <p className="muted">{labels.city(m.city)} · {m.formats.map(labels.format).join(', ')}</p>
                  <p className="tags">{m.interests.map((i) => <Badge key={i}>{labels.interest(i)}</Badge>)}</p>
                  <p className="muted">{m.availability.map(labels.slot).join('; ')}</p>
                  <Badge tone={m.activePairs < m.pairLimit ? 'teal' : 'neutral'}>{t('matching.load', { active: formatNumber(m.activePairs), limit: formatNumber(m.pairLimit) })}</Badge>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
