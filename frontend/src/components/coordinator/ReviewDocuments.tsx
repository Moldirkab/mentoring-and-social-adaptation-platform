import { GRADUATE_DOCUMENTS } from '../../api/graduateApi';
import { APPLICANT_DOCUMENTS, SPOUSE_DOCUMENTS } from '../../api/mentorTypes';
import type { Application } from '../../api/reviewApi';
import { useI18n } from '../../i18n/I18nProvider';
import { useDocumentLinks, useFileSize } from '../apply/DocumentCard';
import { FileIcon } from '../Illustrations';
import { Badge, Button } from '../ui';

type ReviewedDocument = Application['documents'][number];
const TYPES = [...APPLICANT_DOCUMENTS, ...SPOUSE_DOCUMENTS, ...GRADUATE_DOCUMENTS];

/** Documents of an application, to open or download. Coordinators cannot change them. */
export function ReviewDocuments({ documents, missing, getLink }: {
  documents: ReviewedDocument[]; missing: string[]; getLink: (id: string, disposition: 'inline' | 'attachment') => Promise<string>;
}) {
  const { t } = useI18n();
  const size = useFileSize();
  // An ended session opens the sign-in page by itself.
  const { error, view, download } = useDocumentLinks<ReviewedDocument>(getLink, () => {});
  const files = (type: string) => documents.filter((d) => d.document_type === type);

  return (
    <>
      <ul className="document-list">
        {TYPES.filter((type) => files(type).length || missing.includes(type)).map((type) => (
          <li key={type} className="document-card">
            <div className="document-head">
              <FileIcon done={files(type).length > 0} />
              <h3>{t(`document.${type}`)}</h3>
              {missing.includes(type) && <Badge tone="danger">{t('documents.missing')}</Badge>}
            </div>
            {files(type).map((d) => (
              <div key={d.id} className="document-file">
                <span className="document-name">{d.original_filename} · {size(d.size_bytes)}</span>
                <span className="document-actions">
                  <button type="button" className="text-button" onClick={() => void view(d)} aria-label={`${t('actions.view')}: ${d.original_filename}`}>{t('actions.view')}</button>
                  <button type="button" className="text-button" onClick={() => void download(d)} aria-label={`${t('actions.download')}: ${d.original_filename}`}>{t('actions.download')}</button>
                </span>
              </div>
            ))}
          </li>
        ))}
      </ul>
      {error && (
        <div className="document-error" role="alert">
          <p className="field-error">{t(error.key)}</p>
          {error.download && <Button small variant="ghost" onClick={() => void download(error.download!)}>{t('actions.download')}</Button>}
        </div>
      )}
    </>
  );
}
