import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ORGANISATION_TYPES, type Organisation, type OrganisationType } from '../../api/adminApi';
import { AccountDialog } from '../../components/admin/AccountDialog';
import { ACCOUNT_TEXTS, accountKind } from '../../components/admin/accountTexts';
import { DirectoryStatus } from '../../components/admin/DirectoryStatus';
import { OrganisationDialog } from '../../components/admin/OrganisationDialog';
import { matches, useCityName, useDirectory } from '../../components/admin/useDirectory';
import { Badge, Button, Tabs, TextField } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';

export function OrganisationsPage() {
  const { t, formatNumber } = useI18n();
  const cityName = useCityName();
  const { organisations, accounts, status, retry, addOrganisation, saveAccount } = useDirectory();
  const [tab, setTab] = useState<OrganisationType | 'ALL'>('ALL');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<Organisation | null>(null);
  /** The organisation that gets a new coordinator or staff member. */
  const [target, setTarget] = useState<Organisation | null>(null);

  const ofType = (type: typeof tab) => organisations.filter((o) => type === 'ALL' || o.type === type);
  const shown = ofType(tab).filter((o) => matches(query, o.name, o.city, cityName(o.city)));
  const peopleIn = (o: Organisation) => accounts[accountKind(o.type)].filter((a) => a.organisation.id === o.id);
  const activeIn = (o: Organisation) => peopleIn(o).filter((a) => a.is_active).length;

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
              {peopleIn(added).length === 0 && <Button small variant="secondary" onClick={() => setTarget(added)}>{t(ACCOUNT_TEXTS[accountKind(added.type)].addFirst)}</Button>}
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
                    <th scope="col">{t('admin.activeStaff')}</th>
                    <th scope="col"><span className="visually-hidden">{t('admin.actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((o) => (
                    <tr key={o.id}>
                      <td><strong>{o.name}</strong></td>
                      <td data-label={t('admin.type')}><Badge tone={o.type === 'NGO' ? 'lavender' : 'neutral'}>{t(`organisationType.${o.type}`)}</Badge></td>
                      <td data-label={t('fields.city')}>{cityName(o.city)}</td>
                      <td data-label={t('admin.activeStaff')}>
                        {activeIn(o)
                          ? <Link to={`/admin/${accountKind(o.type)}?organisation=${o.id}`} aria-label={`${activeIn(o)}: ${t(ACCOUNT_TEXTS[accountKind(o.type)].title)}, ${o.name}`}>{formatNumber(activeIn(o))}</Link>
                          : <Badge tone="gold">{t('admin.none')}</Badge>}
                      </td>
                      <td>
                        <div className="table-actions">
                          <Button small variant="ghost" aria-label={`${t(ACCOUNT_TEXTS[accountKind(o.type)].add)}: ${o.name}`} onClick={() => setTarget(o)}>{t(ACCOUNT_TEXTS[accountKind(o.type)].add)}</Button>
                        </div>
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
      {target && (
        <AccountDialog
          kind={accountKind(target.type)}
          organisations={organisations.filter((o) => accountKind(o.type) === accountKind(target.type))}
          organisationId={target.id}
          onCreated={(account) => saveAccount(accountKind(target.type), account)}
          onClose={() => setTarget(null)}
        />
      )}
    </>
  );
}
