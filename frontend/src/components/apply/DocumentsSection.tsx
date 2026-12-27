import { useEffect } from 'react';
import type { DocumentType, MentorDocument, MentorMe } from '../../api/mentorTypes';
import { useI18n } from '../../i18n/I18nProvider';
import { Badge, ProgressBar } from '../ui';
import { DocumentCard } from './DocumentCard';
import { expectedDocuments } from './form';

function countRequired(me: MentorMe) {
  const total = expectedDocuments(me).filter((d) => d.required).length;
  return { done: total - me.missing_documents.length, total };
}

/** "2 of 7 uploaded", shown next to the heading. Counts only required documents. */
export function DocumentsCount({ me }: { me: MentorMe }) {
  const { t } = useI18n();
  return <span role="status"><Badge tone="lavender">{t('documents.count', countRequired(me))}</Badge></span>;
}

/** All expected documents with progress. Editable only in a draft. */
export function DocumentsSection({ me, onChange, onBusy, onStale }: {
  me: MentorMe; onChange: (update: (me: MentorMe) => MentorMe) => void; onBusy: (busy: boolean) => void; onStale: (error: unknown) => void;
}) {
  const { t } = useI18n();
  const { done, total } = countRequired(me);
  const editable = me.status === 'DRAFT';
  const expected = expectedDocuments(me);
  const isSpouse = (type: DocumentType) => type.startsWith('SPOUSE_');
  const required = expected.filter((d) => d.required);
  const optional = expected.filter((d) => !d.required);
  const optionalDone = optional.filter((o) => me.documents.some((d) => d.document_type === o.type)).length;
  const groups = [
    { title: 'documents.requiredGroup', items: required.filter((d) => !isSpouse(d.type)) },
    { title: 'documents.spouseGroup', items: required.filter((d) => isSpouse(d.type)) },
  ] as const;

  // A file dropped next to a card would replace this page and end the applicant's session.
  useEffect(() => {
    if (!editable) return;
    const stop = (e: Event) => e.preventDefault();
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => {
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', stop);
    };
  }, [editable]);

  const setDocuments = (change: (documents: MentorDocument[]) => MentorDocument[]) => onChange((prev) => {
    const documents = change(prev.documents);
    const missing = expectedDocuments(prev).filter((e) => e.required && !documents.some((d) => d.document_type === e.type));
    return { ...prev, documents, missing_documents: missing.map((e) => e.type) };
  });

  const list = (items: typeof expected) => (
    <ul className="document-list">
      {items.map(({ type, required: isRequired }) => (
        <DocumentCard
          key={type}
          type={type}
          required={isRequired}
          documents={me.documents.filter((d) => d.document_type === type)}
          editable={editable}
          highlighted={editable && type === me.missing_documents[0]}
          onUploaded={(doc) => setDocuments((docs) => [...docs.filter((d) => d.id !== doc.id), doc])}
          onDeleted={(doc) => setDocuments((docs) => docs.filter((d) => d.id !== doc.id))}
          onBusy={onBusy}
          onStale={onStale}
        />
      ))}
    </ul>
  );

  return (
    <>
      <ProgressBar value={done / total} label={t('documents.progress', { done, total })} />
      {groups.filter((g) => g.items.length).map((group) => (
        <div key={group.title}>
          <h3 className="subhead">{t(group.title)}</h3>
          {list(group.items)}
        </div>
      ))}
      {optional.length > 0 && (
        <details className="document-optional subhead">
          <summary>{t('documents.optionalGroup')} <span className="document-need">{t('documents.count', { done: optionalDone, total: optional.length })}</span></summary>
          {list(optional)}
        </details>
      )}
    </>
  );
}
