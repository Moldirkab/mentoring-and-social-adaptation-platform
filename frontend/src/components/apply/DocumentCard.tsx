import { useEffect, useRef, useState, type DragEvent } from 'react';
import { errorCode } from '../../api/client';
import { mentorErrorKey } from '../../api/mentorApi';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { CloudIcon, FileIcon } from '../Illustrations';
import { Badge, Button, ConfirmDialog, ProgressBar } from '../ui';

const MAX_FILE = 10 * 1024 * 1024;
const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/** Early check. The backend repeats it by looking at the content of the file. */
export function checkFile(file: File): MessageKey | null {
  if (!FILE_TYPES.includes(file.type)) return 'validation.fileType';
  if (file.size === 0) return 'validation.fileEmpty';
  return file.size > MAX_FILE ? 'validation.fileSize' : null;
}

/** Saves the file without leaving the page: an error answer stays in the hidden frame. */
export function downloadFrom(url: string) {
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.src = url;
  document.body.append(frame);
  setTimeout(() => frame.remove(), 60_000);
}

/** A file dropped next to a card would replace the page and end the applicant's session. */
export function useNoFileDrop(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const stop = (e: Event) => e.preventDefault();
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => {
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', stop);
    };
  }, [active]);
}

/** What the card needs from a document of any application. */
interface UploadedDocument { id: string; document_type: string; original_filename: string; size_bytes: number }
interface DocumentApi<D extends UploadedDocument> {
  listDocuments(): Promise<D[]>;
  uploadDocument(type: D['document_type'], file: File, onProgress: (sent: number) => void): Promise<D>;
  deleteDocument(id: string): Promise<void>;
  getDocumentLink(id: string, disposition: 'inline' | 'attachment'): Promise<string>;
}

/** A chosen file that is not on the server yet. */
interface Selected<D> { file: File; replaces?: D; progress: number | null; error?: MessageKey; canRetry?: boolean }

interface Props<D extends UploadedDocument> {
  api: DocumentApi<D>;
  type: D['document_type'];
  /** Normally one file, unless `multiple` is set. Older drafts can have more. */
  documents: D[];
  required: boolean;
  /** Any number of files, and none of them is marked as required or optional. */
  multiple?: boolean;
  /** Only with `multiple`: false when the application has the largest number of files. */
  canAdd?: boolean;
  editable: boolean;
  /** The next document to upload is highlighted. */
  highlighted: boolean;
  onUploaded: (doc: D) => void;
  onDeleted: (doc: D) => void;
  onBusy: (busy: boolean) => void;
  /** The session ended, or the application was submitted in another tab. */
  onStale: (error: unknown) => void;
}

export function useFileSize() {
  const { t, formatNumber } = useI18n();
  return (bytes: number) => t('documents.size', { size: formatNumber(Math.max(bytes / 1024 / 1024, 0.01), { maximumFractionDigits: 2 }) });
}

/** Opens or saves a private file through a temporary link, and explains what went wrong. */
export function useDocumentLinks<D extends { id: string }>(getLink: (id: string, disposition: 'inline' | 'attachment') => Promise<string>, onStale: (error: unknown) => void) {
  const [error, setError] = useState<{ key: MessageKey; download?: D } | null>(null);

  const view = async (doc: D) => {
    setError(null);
    // The tab is opened before the request, otherwise browsers block it as a pop-up.
    const tab = window.open('', '_blank');
    if (!tab) {
      setError({ key: 'documents.tabBlocked', download: doc });
      return;
    }
    try {
      const url = await getLink(doc.id, 'inline');
      tab.opener = null;
      tab.location.href = url;
    } catch (e) {
      tab.close();
      if (isStale(e)) onStale(e);
      else setError({ key: 'documents.viewFailed', download: doc });
    }
  };

  const download = async (doc: D) => {
    setError(null);
    try {
      downloadFrom(await getLink(doc.id, 'attachment'));
    } catch (e) {
      if (isStale(e)) onStale(e);
      else setError({ key: 'documents.downloadFailed' });
    }
  };

  return { error, setError, view, download };
}

const isStale = (e: unknown) => ['session_expired', 'conflict'].includes(errorCode(e));

/** One document of the application: its file with actions, or an upload area. */
export function DocumentCard<D extends UploadedDocument>({ api, type, documents, required, multiple = false, canAdd = true, editable, highlighted, onUploaded, onDeleted, onBusy, onStale }: Props<D>) {
  const { t, formatNumber } = useI18n();
  // The file stays in memory only until it is uploaded.
  const [selected, setSelected] = useState<Selected<D> | null>(null);
  const { error, setError, view, download } = useDocumentLinks<D>((id, disposition) => api.getDocumentLink(id, disposition), onStale);
  const [removing, setRemoving] = useState<D | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const replaces = useRef<D | undefined>(undefined);
  const name = t(`document.${type}` as MessageKey);
  const uploading = !!selected && !selected.error;
  const locked = busy || uploading;
  const size = useFileSize();

  // The button that had the focus can disappear after an action.
  const keepFocus = () => requestAnimationFrame(() => {
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  });

  const work = async (action: () => Promise<void>) => {
    onBusy(true);
    try {
      await action();
    } finally {
      onBusy(false);
      keepFocus();
    }
  };

  const upload = (file: File, old?: D, isRetry = false) => work(async () => {
    setError(null);
    setSelected({ file, replaces: old, progress: 0 });
    let doc: D | undefined;
    try {
      if (isRetry) {
        // The connection may have failed after the server saved the file. Do not save it twice.
        const known = documents.map((d) => d.id);
        doc = (await api.listDocuments()).find((d) => d.document_type === type && !known.includes(d.id)
          && d.original_filename === file.name && d.size_bytes === file.size);
      }
      doc ??= await api.uploadDocument(type, file, (progress) => setSelected((s) => s && { ...s, progress }));
    } catch (e) {
      if (isStale(e)) onStale(e);
      const code = errorCode(e);
      const rejected = ['validation', 'file_type', 'file_too_large'].includes(code);
      setSelected({ file, replaces: old, progress: null, error: code === 'validation' ? 'documents.rejected' : mentorErrorKey(e), canRetry: !rejected });
      return;
    }
    onUploaded(doc);
    // The old file is deleted only after the new one is safe.
    if (old) {
      try {
        await api.deleteDocument(old.id);
        onDeleted(old);
      } catch (e) {
        if (isStale(e)) onStale(e);
        else if (errorCode(e) === 'not_found') onDeleted(old);
        else setError({ key: 'documents.oldFileLeft' });
      }
    }
    setSelected(null);
  });

  const choose = (file: File | undefined, old?: D) => {
    if (!file || locked) return;
    const problem = checkFile(file);
    if (problem) setSelected({ file, replaces: old, progress: null, error: problem });
    else void upload(file, old);
  };

  const pick = (old?: D) => {
    replaces.current = old;
    input.current?.click();
  };

  const remove = async (doc: D) => {
    setBusy(true);
    setError(null);
    await work(async () => {
      try {
        await api.deleteDocument(doc.id);
        onDeleted(doc);
      } catch (e) {
        if (isStale(e)) onStale(e);
        else if (errorCode(e) === 'not_found') onDeleted(doc);
        else setError({ key: mentorErrorKey(e) });
      }
    });
    setBusy(false);
    setRemoving(null);
  };

  const drop = (e: DragEvent) => {
    e.preventDefault();
    if (editable && (multiple ? canAdd : documents.length < 2)) choose(e.dataTransfer.files[0], multiple ? undefined : documents[0]);
  };

  const action = (key: MessageKey, doc: D, onClick: () => void, disabled = false) => (
    <button type="button" className="text-button" disabled={disabled} onClick={onClick} aria-label={`${t(key)}: ${doc.original_filename}`}>{t(key)}</button>
  );

  const status = uploading
    ? <Badge tone="lavender">{t('documents.uploading')}</Badge>
    : documents.length
      ? <Badge tone="teal">{t('documents.uploaded')}</Badge>
      : <Badge tone={required ? 'danger' : 'neutral'}>{t(required ? 'documents.missing' : 'documents.notUploaded')}</Badge>;

  return (
    <li className={`document-card${highlighted ? ' document-card--next' : ''}`} onDrop={drop}>
      <div className="document-head">
        <FileIcon done={documents.length > 0} />
        <h4 ref={heading} tabIndex={-1}>{name}{!multiple && <> <span className="document-need">{t(required ? 'documents.required' : 'documents.optional')}</span></>}</h4>
        {status}
      </div>

      {documents.map((d) => (
        <div key={d.id} className="document-file">
          <span className="document-name">{d.original_filename} · {size(d.size_bytes)}</span>
          <span className="document-actions">
            {action('actions.view', d, () => void view(d))}
            {action('actions.download', d, () => void download(d))}
            {editable && !multiple && documents.length === 1 && action('actions.replace', d, () => pick(d), locked)}
            {editable && action('actions.remove', d, () => setRemoving(d), locked)}
          </span>
        </div>
      ))}
      {editable && !multiple && documents.length > 1 && !locked && <p className="field-hint">{t('documents.several')}</p>}

      {selected && (
        <div className="document-selected">
          <p className="document-name" role={uploading ? 'status' : undefined}>
            {t(uploading ? 'documents.uploadingFile' : 'documents.selected', { name: selected.file.name })} · {size(selected.file.size)}
          </p>
          {selected.progress !== null && (
            <div className="document-progress">
              <ProgressBar value={selected.progress} label={t('documents.uploadingFile', { name: selected.file.name })} />
              <span aria-hidden="true">{selected.progress < 1 ? formatNumber(selected.progress, { style: 'percent', maximumFractionDigits: 0 }) : t('documents.checking')}</span>
            </div>
          )}
          {selected.error && (
            <>
              <p className="field-error" role="alert">{t(selected.error)}</p>
              <div className="document-actions">
                {selected.canRetry && <Button small onClick={() => void upload(selected.file, selected.replaces, true)} aria-label={`${t('actions.retry')}: ${name}`}>{t('actions.retry')}</Button>}
                <Button small variant="ghost" onClick={() => pick(selected.replaces)} aria-label={`${t('documents.chooseAnother')}: ${name}`}>{t('documents.chooseAnother')}</Button>
                <Button small variant="ghost" onClick={() => { setSelected(null); keepFocus(); }} aria-label={`${t('actions.cancel')}: ${name}`}>{t('actions.cancel')}</Button>
              </div>
            </>
          )}
        </div>
      )}

      {editable && (multiple ? canAdd : !documents.length) && !selected && (
        <button type="button" className="document-pick" onClick={() => pick()} disabled={locked} aria-label={`${t(documents.length ? 'documents.addFile' : 'documents.choose')}: ${name}`}>
          <CloudIcon />
          <strong>{t(documents.length ? 'documents.addFile' : 'documents.choose')}</strong>
          <span>{t('documents.formats')}</span>
        </button>
      )}
      {editable && (
        <input
          ref={input}
          type="file"
          hidden
          accept=".pdf,.jpg,.jpeg,.png"
          aria-label={name}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ''; // the same file can be chosen again
            choose(file, replaces.current);
          }}
        />
      )}

      {error && (
        <div className="document-error" role="alert">
          <p className="field-error">{t(error.key)}</p>
          {error.download && <Button small variant="ghost" onClick={() => void download(error.download!)}>{t('actions.download')}</Button>}
        </div>
      )}

      <ConfirmDialog
        open={!!removing}
        title={t('documents.removeTitle')}
        text={t('documents.removeText', { name: removing?.original_filename ?? '' })}
        confirmLabel={t('actions.remove')}
        danger
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && void remove(removing)}
      />
    </li>
  );
}
