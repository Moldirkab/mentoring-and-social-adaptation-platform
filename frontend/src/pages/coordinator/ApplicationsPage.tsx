import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminErrorKey } from '../../api/adminApi';
import { APPLICANT_KINDS, useReviewApi, type ApplicantKind, type ApplicationSummary } from '../../api/reviewApi';
import { DirectoryStatus } from '../../components/admin/DirectoryStatus';
import { useCityName } from '../../components/admin/useDirectory';
import { STATUS_TONES } from '../../components/apply/ApplicationView';
import { Badge, SelectField, Tabs } from '../../components/ui';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';

const FILTERS = ['PENDING', 'APPROVED', 'REJECTED'] as const;

/** Submitted applications of mentors and graduates. The tab and the filters are kept in the address. */
export function ApplicationsPage() {
  const { t, formatDate, formatNumber, intlLocale } = useI18n();
  const cityName = useCityName();
  const api = useReviewApi();
  const [params, setParams] = useSearchParams();
  const [lists, setLists] = useState<Record<ApplicantKind, ApplicationSummary[]>>({ mentors: [], graduates: [] });
  const [state, setState] = useState<'loading' | 'ready' | MessageKey>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    setState('loading');
    Promise.all([api.list('mentors'), api.list('graduates')]).then(
      ([mentors, graduates]) => {
        if (left) return;
        setLists({ mentors, graduates });
        setState('ready');
      },
      (error) => { if (!left) setState(adminErrorKey(error)); },
    );
    return () => { left = true; };
  }, [api, attempt]);

  const kind: ApplicantKind = params.get('type') === 'graduates' ? 'graduates' : 'mentors';
  const wanted = params.get('status');
  const status = wanted === 'ALL' || FILTERS.some((s) => s === wanted) ? wanted! : 'PENDING';
  const all = [...lists.mentors, ...lists.graduates];
  const cities = [...new Set(all.flatMap((a) => a.city ?? []))].sort((a, b) => cityName(a).localeCompare(cityName(b), intlLocale));
  const city = cities.find((c) => c === params.get('city')) ?? '';

  const filter = (list: ApplicationSummary[]) => list.filter((a) => (status === 'ALL' || a.status === status) && (!city || a.city === city));
  const shown = filter(lists[kind]);
  const set = (name: string, value: string) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(name, value);
    else next.delete(name);
    return next;
  }, { replace: true });

  return (
    <>
      <header className="page-header">
        <div>
          <h1 tabIndex={-1} id="page-title">{t('review.title')}</h1>
          <p className="page-subtitle">{t('review.text')}</p>
        </div>
      </header>

      {state !== 'ready' ? <DirectoryStatus status={state} onRetry={() => setAttempt((n) => n + 1)} /> : (
        <>
          <Tabs
            label={t('review.title')}
            value={kind}
            onChange={(id) => set('type', id)}
            tabs={APPLICANT_KINDS.map((id) => ({ id, label: `${t(`review.${id}`)} ${formatNumber(filter(lists[id]).length)}` }))}
          />
          <section className="card" role="tabpanel" id="tab-panel" aria-labelledby={`tab-${kind}`}>
            <div className="grid-2">
              <SelectField label={t('admin.status')} value={status} onChange={(e) => set('status', e.target.value)}>
                {FILTERS.map((s) => <option key={s} value={s}>{t(`mentorStatus.${s}`)}</option>)}
                <option value="ALL">{t('review.allStatuses')}</option>
              </SelectField>
              <SelectField label={t('fields.city')} value={city} onChange={(e) => set('city', e.target.value)}>
                <option value="">{t('review.allCities')}</option>
                {cities.map((c) => <option key={c} value={c}>{cityName(c)}</option>)}
              </SelectField>
            </div>
            {shown.length === 0 ? <p className="muted">{t('review.none')}</p> : (
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">{t('fields.fullName')}</th>
                    <th scope="col">{t('fields.city')}</th>
                    <th scope="col">{t('review.submitted')}</th>
                    <th scope="col">{t('admin.status')}</th>
                    <th scope="col"><span className="visually-hidden">{t('admin.actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((a) => {
                    const name = `${a.last_name} ${a.first_name}`;
                    return (
                      <tr key={a.application_id}>
                        <td><strong>{name}</strong>{a.institution_name && <><br /><span className="muted">{a.institution_name}</span></>}</td>
                        <td data-label={t('fields.city')}>{a.city ? cityName(a.city) : t('apply.notProvided')}</td>
                        <td data-label={t('review.submitted')}>{a.submitted_at ? formatDate(a.submitted_at) : t('apply.notProvided')}</td>
                        <td data-label={t('admin.status')}><Badge tone={STATUS_TONES[a.status]}>{t(`mentorStatus.${a.status}`)}</Badge></td>
                        <td>
                          <div className="table-actions">
                            <Link className="btn btn--ghost btn--small" to={`/applications/${kind}/${a.application_id}`} state={{ list: `?${params}` }} aria-label={`${t('review.open')}: ${name}`}>{t('review.open')}</Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </>
  );
}
