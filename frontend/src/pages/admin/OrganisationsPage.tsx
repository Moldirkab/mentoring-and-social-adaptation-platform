import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ORGANISATION_TYPES, type Organisation, type OrganisationType } from '../../api/adminApi';
import { CoordinatorDialog } from '../../components/admin/CoordinatorDialog';
import { DirectoryStatus } from '../../components/admin/DirectoryStatus';
import { OrganisationDialog } from '../../components/admin/OrganisationDialog';
import { matches, useCityName, useDirectory } from '../../components/admin/useDirectory';
import { Badge, Button, Tabs, TextField } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';

export function OrganisationsPage() {
  const { t, formatNumber } = useI18n();
  const cityName = useCityName();
  const { organisations, coordinators, status, retry, addOrganisation, saveCoordinator } = useDirectory();
  const [tab, setTab] = useState<OrganisationType | 'ALL'>('ALL');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<Organisation | null>(null);
  /** The NGO that gets a new coordinator. */
  const [target, setTarget] = useState<Organisation | null>(null);

  const ofType = (type: typeof tab) => organisations.filter((o) => type === 'ALL' || o.type === type);
  const shown = ofType(tab).filter((o) => matches(query, o.name, o.city, cityName(o.city)));
  const activeIn = (o: Organisation) => coordinators.filter((c) => c.is_active && c.organisation.id === o.id).length;

  return (
    <>
      <header className="page-header">
        <div>
          <h1 tabIndex={-1} id="page-title">{t('admin.organisations')}</h1>
          <p className="page-subtitle">{t('admin.organisationsText')}</p>
        </div>
        {status === 'ready' && <Button onClick={() => setAdding(true)}>{t('admin.addOrganisation')}</Button>}
      </header>

      {status !== 'ready' ? <DirectoryStatus status={status} onRetry={retry} /> : (
        <>
          {added && (
            <div className="notice">
              <p role="status">{t('admin.organisationAdded', { name: added.name })}</p>
              {added.type === 'NGO' && !coordinators.some((c) => c.organisation.id === added.id) && <Button small variant="secondary" onClick={() => setTarget(added)}>{t('admin.addFirstCoordinator')}</Button>}
            </div>
          )}
          <Tabs
            label={t('admin.type')}
            value={tab}
            onChange={setTab}
            tabs={(['ALL', ...ORGANISATION_TYPES] as const).map((id) => ({ id, label: `${t(`organisationTab.${id}`)} ${formatNumber(ofType(id).length)}` }))}
          />
          <section className="card" role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
            <TextField label={t('admin.searchOrganisation')} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
            {shown.length === 0 ? <p className="muted">{t(organisations.length ? 'admin.nothingFound' : 'admin.noOrganisations')}</p> : (
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">{t('admin.name')}</th>
                    <th scope="col">{t('admin.type')}</th>
                    <th scope="col">{t('fields.city')}</th>
                    <th scope="col">{t('admin.activeCoordinators')}</th>
                    <th scope="col"><span className="visually-hidden">{t('admin.actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((o) => (
                    <tr key={o.id}>
                      <td><strong>{o.name}</strong></td>
                      <td data-label={t('admin.type')}><Badge tone={o.type === 'NGO' ? 'lavender' : 'neutral'}>{t(`organisationType.${o.type}`)}</Badge></td>
                      <td data-label={t('fields.city')}>{cityName(o.city)}</td>
                      <td data-label={t('admin.activeCoordinators')}>
                        {o.type !== 'NGO' ? <span className="muted">{t('admin.notNeeded')}</span>
                          : activeIn(o) ? <Link to={`/admin/coordinators?ngo=${o.id}`} aria-label={`${activeIn(o)}: ${t('admin.coordinators')}, ${o.name}`}>{formatNumber(activeIn(o))}</Link>
                            : <Badge tone="gold">{t('admin.none')}</Badge>}
                      </td>
                      <td>
                        {o.type === 'NGO' && (
                          <div className="table-actions">
                            <Button small variant="ghost" aria-label={`${t('admin.addCoordinator')}: ${o.name}`} onClick={() => setTarget(o)}>{t('admin.addCoordinator')}</Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}

      {adding && (
        <OrganisationDialog
          onClose={() => setAdding(false)}
          onCreated={(o) => {
            addOrganisation(o);
            setAdded(o);
            setAdding(false);
            setTab('ALL');
            setQuery('');
          }}
        />
      )}
      {target && <CoordinatorDialog ngos={ofType('NGO')} organisationId={target.id} onCreated={saveCoordinator} onClose={() => setTarget(null)} />}
    </>
  );
}
