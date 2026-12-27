import { useState } from 'react';
import { adminErrorKey } from '../../api/adminApi';
import { errorCode } from '../../api/client';
import type { ApplicantKind, Application, Decision } from '../../api/reviewApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { ConfirmDialog, TextArea } from '../ui';

const MAX_COMMENT = 1000;

/** Confirms the decision and asks for a comment. Only the approval of a graduate can have no comment. */
export function DecisionDialog({ kind, decision, name, onDecide, onDecided, onAlreadyDecided, onClose }: {
  kind: ApplicantKind;
  decision: Decision;
  name: string;
  onDecide: (comment: string | null) => Promise<Application>;
  onDecided: (application: Application) => void;
  onAlreadyDecided: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const approve = decision === 'APPROVED';
  const required = !approve || kind === 'mentors';

  const confirm = async () => {
    if (required && !comment.trim()) {
      setCommentError(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onDecided(await onDecide(comment.trim() || null));
    } catch (e) {
      if (['conflict', 'not_found'].includes(errorCode(e))) {
        onAlreadyDecided();
        return;
      }
      setError(adminErrorKey(e));
      setBusy(false);
    }
  };

  const text: MessageKey = !approve ? 'review.rejectText' : kind === 'mentors' ? 'review.approveMentorText' : 'review.approveGraduateText';
  return (
    <ConfirmDialog
      open
      title={t(approve ? 'review.approveTitle' : 'review.rejectTitle')}
      text={t(text, { name })}
      confirmLabel={t(approve ? 'review.approve' : 'review.reject')}
      danger={!approve}
      busy={busy}
      onCancel={() => !busy && onClose()}
      onConfirm={() => void confirm()}
    >
      <TextArea
        label={t(required ? 'review.comment' : 'review.commentOptional')}
        hint={t('review.commentHint')}
        value={comment}
        maxLength={MAX_COMMENT}
        required={required}
        error={commentError ? t(approve ? 'review.commentRequired' : 'review.reasonRequired') : undefined}
        onChange={(e) => {
          setComment(e.target.value);
          setCommentError(false);
        }}
      />
      {error && <p className="form-error" role="alert">{t(error)}</p>}
    </ConfirmDialog>
  );
}
