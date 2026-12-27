import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminErrorKey, fullName } from '../api/adminApi';
import { useChildApi, type ChildSummary } from '../api/childApi';
import { DirectoryStatus } from '../components/admin/DirectoryStatus';
import { AccountStatus, useAccountActions } from '../components/admin/useAccountActions';
import { matches } from '../components/admin/useDirectory';
import { ChildDialog } from '../components/children/ChildDialog';
import { RegisterChildDialog } from '../components/children/RegisterChildDialog';
import { Button, TextField } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

/** Staff of an orphanage or boarding school register the children of their institution and manage their accounts. */
export function ChildrenPage() {
  const { t, intlLocale, formatDate } = useI18n();
  const api = useChildApi();
  const [children, setChildren] = useState<ChildSummary[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | MessageKey>('loading');
  const [query, setQuery] = useState('');
  const [registering, setRegistering] = useState(false);
  const [opened, setOpened] = useState<ChildSummary | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setChildren(await api.list());
      setStatus('ready');
    } catch (error) {
      setStatus(adminErrorKey(error));
    }
  }, [api]);
  useEffect(() => void load(), [load]);

  const save = (child: ChildSummary) => setChildren((all) => [...all.filter((c) => c.id !== child.id), child]);
  const actions = useAccountActions<ChildSummary>({
    setActive: (id, active) => api.setActive(id, active),
    resetPassword: (id) => api.resetPassword(id),
    onSaved: save,
    login: (c) => c.username,
    loginLabel: 'fields.username',
  });

  const sorted = useMemo(() => {
    const { compare } = new Intl.Collator(intlLocale);
    return [...children].sort((a, b) => compare(fullName(a), fullName(b)));
  }, [children, intlLocale]);
  const shown = sorted.filter((c) => matches(query, fullName(c), `${c.first_name} ${c.last_name}`, c.username));

  return (
    <>
      <header className="page-header">
        <div>
          <h1 tabIndex={-1} id="page-title">{t('children.title')}</h1>
          <p className="page-subtitle">{t('children.text')}</p>
        </div>
        {status === 'ready' && <Button onClick={() => setRegistering(true)}>{t('children.register')}</Button>}
      </header>

      {status !== 'ready' ? <DirectoryStatus status={status} onRetry={() => void load()} /> : (
        <section className="card">
          {children.length > 0 && <TextField label={t('children.search')} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />}
          {shown.length === 0 ? <p className="muted">{t(children.length ? 'admin.nothingFound' : 'children.none')}</p> : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{t('fields.fullName')}</th>
                  <th scope="col">{t('children.registeredOn')}</th>
                  <th scope="col">{t('admin.status')}</th>
                  <th scope="col"><span className="visually-hidden">{t('admin.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{fullName(c)}</strong><br /><span className="muted">{c.username}</span></td>
                    <td data-label={t('children.registeredOn')}>{formatDate(c.created_at)}</td>
                    <td data-label={t('admin.status')}><AccountStatus account={c} /></td>
                    <td>
                      <div className="table-actions">
                        <Button small variant="ghost" aria-label={`${t('actions.view')}: ${fullName(c)}`} onClick={() => setOpened(c)}>{t('actions.view')}</Button>
                        {actions.buttons(c)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {registering && <RegisterChildDialog onCreated={save} onUncertain={() => void load()} onClose={() => setRegistering(false)} />}
      {opened && <ChildDialog child={opened} onClose={() => setOpened(null)} />}
      {actions.dialogs}
    </>
  );
}
