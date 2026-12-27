import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminErrorKey, fullName, useAdminApi, type Coordinator, type TemporaryPassword } from '../../api/adminApi';
import { CoordinatorDialog } from '../../components/admin/CoordinatorDialog';
import { DirectoryStatus } from '../../components/admin/DirectoryStatus';
import { PasswordDialog } from '../../components/admin/PasswordDialog';
import { matches, useDirectory } from '../../components/admin/useDirectory';
import { Badge, Button, ConfirmDialog, SelectField, TextField } from '../../components/ui';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';

type Action = { kind: 'suspend' | 'reactivate' | 'password'; coordinator: Coordinator };
const CONFIRM: Record<Action['kind'], { title: MessageKey; text: MessageKey; button: MessageKey }> = {
  suspend: { title: 'admin.suspendTitle', text: 'admin.suspendText', button: 'admin.suspend' },
  reactivate: { title: 'admin.reactivateTitle', text: 'admin.reactivateText', button: 'admin.reactivate' },
  password: { title: 'admin.newPasswordTitle', text: 'admin.newPasswordText', button: 'admin.newPassword' },
};

export function CoordinatorsPage() {
  const { t } = useI18n();
  const api = useAdminApi();
  const { organisations, coordinators, status, retry, saveCoordinator } = useDirectory();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<MessageKey | null>(null);
  const [password, setPassword] = useState<{ email: string; value: TemporaryPassword } | null>(null);

  const ngos = organisations.filter((o) => o.type === 'NGO');
  const wanted = params.get('ngo') ?? '';
  const ngo = ngos.some((o) => o.id === wanted) ? wanted : '';
  const shown = coordinators.filter((c) => (!ngo || c.organisation.id === ngo) && matches(query, fullName(c), `${c.first_name} ${c.last_name}`, c.email));

  const ask = (next: Action) => {
    setActionError(null);
    setAction(next);
  };

  const run = async ({ kind, coordinator }: Action) => {
    setBusy(true);
    setActionError(null);
    try {
      if (kind === 'password') {
        const value = await api.resetCoordinatorPassword(coordinator.id);
        saveCoordinator({ ...coordinator, must_change_password: true });
        setPassword({ email: coordinator.email, value });
      } else {
        saveCoordinator(await api.setCoordinatorActive(coordinator.id, kind === 'reactivate'));
      }
      setAction(null);
    } catch (error) {
      setActionError(adminErrorKey(error));
    } finally {
      setBusy(false);
    }
  };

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
                {shown.map((c) => {
                  const name = fullName(c);
                  const button = (kind: Action['kind']) => (
                    <Button small variant="ghost" aria-label={`${t(CONFIRM[kind].button)}: ${name}`} onClick={() => ask({ kind, coordinator: c })}>{t(CONFIRM[kind].button)}</Button>
                  );
                  return (
                    <tr key={c.id}>
                      <td><strong>{name}</strong><br /><span className="muted">{c.email}</span></td>
                      <td data-label={t('organisationType.NGO')}>{c.organisation.name}</td>
                      <td data-label={t('admin.status')}>
                        {!c.is_active ? <Badge tone="danger">{t('admin.statusSuspended')}</Badge>
                          : c.must_change_password ? <Badge tone="gold">{t('admin.statusTemporary')}</Badge>
                            : <Badge tone="teal">{t('admin.statusActive')}</Badge>}
                      </td>
                      <td>
                        <div className="table-actions">
                          {c.is_active && button('password')}
                          {button(c.is_active ? 'suspend' : 'reactivate')}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}

      {adding && <CoordinatorDialog ngos={ngos} organisationId={ngo} onCreated={saveCoordinator} onClose={() => setAdding(false)} />}
      {action && (
        <ConfirmDialog
          open
          title={t(CONFIRM[action.kind].title)}
          text={t(CONFIRM[action.kind].text, { name: fullName(action.coordinator) })}
          confirmLabel={t(CONFIRM[action.kind].button)}
          danger={action.kind === 'suspend'}
          busy={busy}
          onCancel={() => !busy && setAction(null)} // closing now would lose a new password
          onConfirm={() => void run(action)}
        >
          {actionError && <p className="form-error" role="alert">{t(actionError)}</p>}
        </ConfirmDialog>
      )}
      {password && <PasswordDialog title={t('admin.newPassword')} email={password.email} password={password.value} onClose={() => setPassword(null)} />}
    </>
  );
}
