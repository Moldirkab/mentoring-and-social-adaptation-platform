import { useState } from 'react';
import { adminErrorKey, fullName, type InvitationSent, type TemporaryPassword } from '../../api/adminApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { Badge, Button, ConfirmDialog } from '../ui';
import { InvitationDialog } from './InvitationDialog';
import { PasswordDialog } from './PasswordDialog';

interface Account { id: string; first_name: string; last_name: string; patronymic: string | null; is_active: boolean; must_change_password: boolean }

type Kind = 'suspend' | 'reactivate' | 'password' | 'invitation';
const CONFIRM: Record<Kind, { title: MessageKey; text: MessageKey; button: MessageKey }> = {
  suspend: { title: 'admin.suspendTitle', text: 'admin.suspendText', button: 'admin.suspend' },
  reactivate: { title: 'admin.reactivateTitle', text: 'admin.reactivateText', button: 'admin.reactivate' },
  password: { title: 'admin.newPasswordTitle', text: 'admin.newPasswordText', button: 'admin.newPassword' },
  invitation: { title: 'admin.invitationTitle', text: 'admin.invitationText', button: 'admin.newInvitation' },
};

export function AccountStatus({ account }: { account: Account }) {
  const { t } = useI18n();
  if (!account.is_active) return <Badge tone="danger">{t('admin.statusSuspended')}</Badge>;
  if (account.must_change_password) return <Badge tone="gold">{t('admin.statusTemporary')}</Badge>;
  return <Badge tone="teal">{t('admin.statusActive')}</Badge>;
}

/**
 * Suspend, reactivate and give access again: buttons for a table row, and the dialogs they open.
 * Pass `invite` for accounts that get a link by email, and `resetPassword` for the ones that get a temporary password.
 */
export function useAccountActions<T extends Account>({ setActive, resetPassword, invite, onSaved, login, loginLabel }: {
  setActive: (id: string, active: boolean) => Promise<T>;
  resetPassword?: (id: string) => Promise<TemporaryPassword>;
  invite?: (id: string) => Promise<InvitationSent>;
  onSaved: (account: T) => void;
  login: (account: T) => string;
  loginLabel: MessageKey;
}) {
  const { t } = useI18n();
  const [action, setAction] = useState<{ kind: Kind; account: T } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [password, setPassword] = useState<{ login: string; value: TemporaryPassword } | null>(null);
  const [invitation, setInvitation] = useState<{ email: string; value: InvitationSent } | null>(null);

  const run = async (kind: Kind, account: T) => {
    setBusy(true);
    setError(null);
    try {
      if (kind === 'invitation' && invite) {
        setInvitation({ email: login(account), value: await invite(account.id) });
      } else if (kind === 'password' && resetPassword) {
        const value = await resetPassword(account.id);
        onSaved({ ...account, must_change_password: true });
        setPassword({ login: login(account), value });
      } else {
        onSaved(await setActive(account.id, kind === 'reactivate'));
      }
      setAction(null);
    } catch (e) {
      setError(adminErrorKey(e));
    } finally {
      setBusy(false);
    }
  };

  const button = (kind: Kind, account: T) => (
    <Button
      small
      variant="ghost"
      aria-label={`${t(CONFIRM[kind].button)}: ${fullName(account)}`}
      onClick={() => {
        setError(null);
        setAction({ kind, account });
      }}
    >
      {t(CONFIRM[kind].button)}
    </Button>
  );

  return {
    buttons: (account: T) => (
      <>
        {account.is_active && button(invite ? 'invitation' : 'password', account)}
        {button(account.is_active ? 'suspend' : 'reactivate', account)}
      </>
    ),
    dialogs: (
      <>
        {action && (
          <ConfirmDialog
            open
            title={t(CONFIRM[action.kind].title)}
            text={t(CONFIRM[action.kind].text, { name: fullName(action.account) })}
            confirmLabel={t(CONFIRM[action.kind].button)}
            danger={action.kind === 'suspend'}
            busy={busy}
            onCancel={() => !busy && setAction(null)} // closing now would lose a new password
            onConfirm={() => void run(action.kind, action.account)}
          >
            {error && <p className="form-error" role="alert">{t(error)}</p>}
          </ConfirmDialog>
        )}
        {invitation && <InvitationDialog email={invitation.email} invitation={invitation.value} onClose={() => setInvitation(null)} />}
        {password && <PasswordDialog title={t('admin.newPassword')} login={password.login} loginLabel={loginLabel} password={password.value} onClose={() => setPassword(null)} />}
      </>
    ),
  };
}
