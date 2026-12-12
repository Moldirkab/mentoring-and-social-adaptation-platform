import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useAction, useApi, useLoad, useSession } from '../state/AppState';
import { SAFETY_KINDS, type Notification } from '../api/types';
import { Badge, Button, EmptyState, ErrorState, Loading, PageHeader, Tabs } from '../components/ui';

/** In-app notification centre (FR-32). */
export function NotificationsPage() {
  const { t, formatRelative, formatDateTime } = useI18n();
  const api = useApi();
  const { user } = useSession();
  const navigate = useNavigate();
  const list = useLoad(() => api.listNotifications(user!.id), [user!.id]);
  const { run, busy } = useAction();
  const [filter, setFilter] = useState<'unread' | 'all'>('all');

  const markRead = async (ids: string[] | 'all') => {
    const ok = await run(async () => { await api.markNotificationsRead(user!.id, ids); return true; }, ids === 'all' ? 'notifications.allRead' : undefined);
    if (ok) list.setData((items) => items.map((n) => (ids === 'all' || ids.includes(n.id) ? { ...n, read: true } : n)));
    return ok;
  };

  const open = async (n: Notification) => {
    if (!n.read) await markRead([n.id]);
    navigate(n.link);
  };

  const items = (list.data ?? []).filter((n) => filter === 'all' || !n.read);
  const unread = (list.data ?? []).filter((n) => !n.read).length;

  return (
    <>
      <PageHeader
        title={t('notifications.title')}
        actions={<Button variant="secondary" disabled={!unread} busy={busy} onClick={() => markRead('all')}>{t('notifications.markAll')}</Button>}
      />
      <Tabs
        label={t('notifications.title')}
        value={filter}
        onChange={setFilter}
        tabs={[{ id: 'all', label: t('common.all'), count: list.data?.length }, { id: 'unread', label: t('notifications.unread'), count: unread }]}
      />
      <div role="tabpanel" aria-labelledby={`tab-${filter}`}>
        {list.status === 'loading' && <Loading />}
        {list.status === 'error' && <ErrorState error={list.error} onRetry={list.reload} />}
        {list.status === 'ready' && (items.length === 0 ? (
          <EmptyState title={t(filter === 'unread' ? 'notifications.noUnread' : 'notifications.empty')} />
        ) : (
          <ul className="stack">
            {items.map((n) => (
              <li key={n.id} className={`card notification${n.read ? '' : ' notification--unread'}`}>
                <div>
                  <p>
                    {!n.read && <span className="dot" aria-hidden="true" />}
                    {!n.read && <span className="visually-hidden">{t('notifications.unread')}: </span>}
                    {t(`notification.${n.kind}` as MessageKey, n.params)}
                  </p>
                  <p className="muted"><time dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>{formatRelative(n.createdAt)}</time></p>
                </div>
                <div className="row-card-side">
                  {SAFETY_KINDS.includes(n.kind) && <Badge tone="danger">{t('notifications.safety')}</Badge>}
                  <Button small variant="secondary" onClick={() => open(n)}>{t('actions.open')}</Button>
                  {!n.read && <Button small variant="ghost" onClick={() => markRead([n.id])}>{t('notifications.markRead')}</Button>}
                </div>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </>
  );
}
