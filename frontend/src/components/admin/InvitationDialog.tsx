import type { InvitationSent } from '../../api/adminApi';
import { useI18n } from '../../i18n/I18nProvider';
import { Button, Modal } from '../ui';

/** Says whether the email with the link was sent. */
export function InvitationDialog({ email, invitation, onClose }: { email: string; invitation: InvitationSent; onClose: () => void }) {
  const { t, formatDateTime } = useI18n();
  return (
    <Modal open onClose={onClose} title={t(invitation.email_sent ? 'admin.invitationSent' : 'admin.invitationNotSent')} footer={<Button onClick={onClose}>{t('actions.close')}</Button>}>
      {invitation.email_sent ? (
        <>
          <p>{t('admin.invitationSentText', { email })}</p>
          <p>{t('admin.invitationValid', { date: formatDateTime(invitation.expires_at) })}</p>
        </>
      ) : <p className="warning">{t('admin.invitationNotSentText', { email })}</p>}
    </Modal>
  );
}
