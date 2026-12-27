import { useEffect, useState } from 'react';
import { adminErrorKey, fullName } from '../../api/adminApi';
import { useChildApi, type Child, type ChildSummary } from '../../api/childApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { AccountStatus } from '../admin/useAccountActions';
import { downloadFrom } from '../apply/DocumentCard';
import { Button, Modal } from '../ui';

/** A child's profile. It is loaded only when opened, because the service records every view. */
export function ChildDialog({ child: { id, ...summary }, onClose }: { child: ChildSummary; onClose: () => void }) {
  const { t, formatDate } = useI18n();
  const api = useChildApi();
  const [child, setChild] = useState<Child | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let left = false;
    api.get(id).then((c) => !left && setChild(c), (e) => !left && setError(adminErrorKey(e)));
    return () => { left = true; };
  }, [api, id]);

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      downloadFrom(await api.getConsentLink(id));
    } catch (e) {
      setError(adminErrorKey(e));
    }
    setBusy(false);
  };

  // Dates without a time, so the time zone must not move them to another day.
  const day = (value: string) => formatDate(`${value}T00:00:00`);
  const rows = child && ([
    ['fields.username', child.username],
    ['fields.birthDate', day(child.birth_date)],
    ['fields.phone', child.phone],
    ['fields.email', child.email],
    ['children.institution', child.organisation.name],
    ['children.givenBy', child.consent.given_by],
    ['children.relationship', t(`consentRelationship.${child.consent.relationship_to_child}`)],
    ['children.givenOn', day(child.consent.given_on)],
    ['children.referenceNumber', child.consent.reference_number],
  ] as [MessageKey, string | null][]);

  return (
    <Modal open onClose={onClose} title={fullName(summary)} footer={<Button variant="ghost" onClick={onClose}>{t('actions.close')}</Button>}>
      {error && <p className="form-error" role="alert">{t(error)}</p>}
      {!child && !error && <p role="status">{t('common.loading')}</p>}
      {rows && (
        <>
          <p><AccountStatus account={child} /></p>
          <dl className="details">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt>{t(label)}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
          </dl>
          {child.consent.has_scan && <Button small variant="secondary" busy={busy} onClick={() => void download()}>{t('children.downloadScan')}</Button>}
        </>
      )}
    </Modal>
  );
}
