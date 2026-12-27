import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fullName, useAdminApi, type Coordinator } from '../../api/adminApi';
import { CoordinatorDialog } from '../../components/admin/CoordinatorDialog';
import { DirectoryStatus } from '../../components/admin/DirectoryStatus';
import { AccountStatus, useAccountActions } from '../../components/admin/useAccountActions';
import { matches, useDirectory } from '../../components/admin/useDirectory';
import { Button, SelectField, TextField } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';

export function CoordinatorsPage() {
  const { t } = useI18n();
  const api = useAdminApi();
  const { organisations, coordinators, status, retry, saveCoordinator } = useDirectory();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const ngos = organisations.filter((o) => o.type === 'NGO');
  const wanted = params.get('ngo') ?? '';
  const ngo = ngos.some((o) => o.id === wanted) ? wanted : '';
  const shown = coordinators.filter((c) => (!ngo || c.organisation.id === ngo) && matches(query, fullName(c), `${c.first_name} ${c.last_name}`, c.email));

  const actions = useAccountActions<Coordinator>({
    setActive: (id, active) => api.setCoordinatorActive(id, active),
    resetPassword: (id) => api.resetCoordinatorPassword(id),
    onSaved: saveCoordinator,
    login: (c) => c.email,
    loginLabel: 'fields.email',
  });

  return (
    <>
      <header className="page-header">
        <div>
          <h1 tabIndex={-1} id="page-title">{t('admin.coordinators')}</h1>
          <p className="page-subtitle">{t('admin.coordinatorsText')}</p>
        </div>
        {status === 'ready' && ngos.length > 0 && <Button onClick={() => setAdding(true)}>{t('admin.addCoordinator')}</Button>}
      </header>

      {status !== 'ready' ? <DirectoryStatus status={status} onRetry={retry} /> : ngos.length === 0 ? (
        <section className="card center">
          <p>{t('admin.needNgo')}</p>
          <Link to="/admin/organisations" className="btn btn--primary">{t('admin.organisations')}</Link>
        </section>
      ) : (
        <section className="card">
          <div className="grid-2">
            <TextField label={t('admin.searchCoordinator')} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
            <SelectField label={t('organisationType.NGO')} value={ngo} onChange={(e) => setParams(e.target.value ? { ngo: e.target.value } : {}, { replace: true })}>
              <option value="">{t('admin.allNgos')}</option>
              {ngos.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </SelectField>
          </div>
          {shown.length === 0 ? <p className="muted">{t(coordinators.length ? 'admin.nothingFound' : 'admin.noCoordinators')}</p> : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{t('fields.fullName')}</th>
                  <th scope="col">{t('organisationType.NGO')}</th>
                  <th scope="col">{t('admin.status')}</th>
                  <th scope="col"><span className="visually-hidden">{t('admin.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{fullName(c)}</strong><br /><span className="muted">{c.email}</span></td>
                    <td data-label={t('organisationType.NGO')}>{c.organisation.name}</td>
                    <td data-label={t('admin.status')}><AccountStatus account={c} /></td>
                    <td><div className="table-actions">{actions.buttons(c)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {adding && <CoordinatorDialog ngos={ngos} organisationId={ngo} onCreated={saveCoordinator} onClose={() => setAdding(false)} />}
      {actions.dialogs}
    </>
  );
}
