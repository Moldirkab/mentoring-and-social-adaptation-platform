import { useState } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useAction, useApi, useSession } from '../state/AppState';
import { COMPLAINT_CATEGORIES, type ComplaintCategory } from '../api/types';
import { Button, Modal, SelectField, TextArea } from './ui';

/** "Report a problem" (FR-08). Text is optional; the report reaches the coordinator as urgent. */
export function ReportProblemDialog({ open, onClose, pairId }: { open: boolean; onClose: () => void; pairId: string | null }) {
  const { t } = useI18n();
  const api = useApi();
  const { user } = useSession();
  const { run, busy } = useAction();
  const [category, setCategory] = useState<ComplaintCategory>('safety');
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);

  const close = () => {
    onClose();
    setSent(false);
    setText('');
    setCategory('safety');
  };

  const submit = async () => {
    if (!user) return;
    const result = await run(() => api.reportProblem({ pairId, authorId: user.id, category, text: text.trim() }));
    if (result) setSent(true);
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={t('report.title')}
      footer={
        sent ? (
          <Button onClick={close}>{t('actions.done')}</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>{t('actions.cancel')}</Button>
            <Button variant="danger" onClick={submit} busy={busy}>{t('report.submit')}</Button>
          </>
        )
      }
    >
      {sent ? (
        <div role="status">
          <p><strong>{t('report.sentTitle')}</strong></p>
          <p>{t('report.sentText')}</p>
        </div>
      ) : (
        <>
          <p>{t('report.intro')}</p>
          <SelectField label={t('report.category')} value={category} onChange={(e) => setCategory(e.target.value as ComplaintCategory)}>
            {COMPLAINT_CATEGORIES.map((c) => <option key={c} value={c}>{t(`complaintCategory.${c}` as MessageKey)}</option>)}
          </SelectField>
          <TextArea label={t('report.text')} hint={t('report.textHint')} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
          <p className="muted">{t('report.emergency')}</p>
        </>
      )}
    </Modal>
  );
}
