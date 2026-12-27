import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fullName, useAdminApi, type Account, type AccountKind } from '../../api/adminApi';
import { AccountDialog } from '../../components/admin/AccountDialog';
import { ACCOUNT_TEXTS, accountKind } from '../../components/admin/accountTexts';
import { DirectoryStatus } from '../../components/admin/DirectoryStatus';
import { AccountStatus, useAccountActions } from '../../components/admin/useAccountActions';
import { matches, useDirectory } from '../../components/admin/useDirectory';
import { Button, SelectField, TextField } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';

/** Accounts of coordinators, or of staff of orphanages and boarding schools. */
export function AccountsPage({ kind }: { kind: AccountKind }) {
  const { t } = useI18n();
  const api = useAdminApi();
  const { organisations: all, accounts, status, retry, saveAccount } = useDirectory();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const texts = ACCOUNT_TEXTS[kind];
  const organisations = all.filter((o) => accountKind(o.type) === kind);
  const wanted = params.get('organisation') ?? '';
  const chosen = organisations.some((o) => o.id === wanted) ? wanted : '';
  const shown = accounts[kind].filter((c) => (!chosen || c.organisation.id === chosen) && matches(query, fullName(c), `${c.first_name} ${c.last_name}`, c.email));

  const actions = useAccountActions<Account>({
    setActive: (id, active) => api.setAccountActive(kind, id, active),
    invite: (id) => api.inviteAgain(kind, id),
    onSaved: (account) => saveAccount(kind, account),
    login: (c) => c.email,
    loginLabel: 'fields.email',
  });

  return (
    <>
      <header className="page-header">
        <div>
          <h1 tabIndex={-1} id="page-title">{t(texts.title)}</h1>
          <p className="page-subtitle">{t(texts.subtitle)}</p>
        </div>
        {status === 'ready' && organisations.length > 0 && <Button onClick={() => setAdding(true)}>{t(texts.add)}</Button>}
      </header>

      {status !== 'ready' ? <DirectoryStatus status={status} onRetry={retry} /> : organisations.length === 0 ? (
        <section className="card center">
          <p>{t(texts.needOrganisation)}</p>
          <Link to="/admin/organisations" className="btn btn--primary">{t('admin.organisations')}</Link>
        </section>
      ) : (
        <section className="card">
          <div className="grid-2">
            <TextField label={t('admin.searchAccount')} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
            <SelectField label={t(texts.organisation)} value={chosen} onChange={(e) => setParams(e.target.value ? { organisation: e.target.value } : {}, { replace: true })}>
              <option value="">{t(texts.allOrganisations)}</option>
              {organisations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </SelectField>
          </div>
          {shown.length === 0 ? <p className="muted">{t(accounts[kind].length ? 'admin.nothingFound' : texts.empty)}</p> : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{t('fields.fullName')}</th>
                  <th scope="col">{t(texts.organisation)}</th>
                  <th scope="col">{t('admin.status')}</th>
                  <th scope="col"><span className="visually-hidden">{t('admin.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{fullName(c)}</strong><br /><span className="muted">{c.email}</span></td>
                    <td data-label={t(texts.organisation)}>{c.organisation.name}</td>
                    <td data-label={t('admin.status')}><AccountStatus account={c} /></td>
                    <td><div className="table-actions">{actions.buttons(c)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {adding && <AccountDialog kind={kind} organisations={organisations} organisationId={chosen} onCreated={(account) => saveAccount(kind, account)} onClose={() => setAdding(false)} />}
      {actions.dialogs}
    </>
  );
}
