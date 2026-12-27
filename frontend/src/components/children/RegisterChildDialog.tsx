import { useId, useRef, useState, type FormEvent } from 'react';
import { adminErrorKey, type TemporaryPassword } from '../../api/adminApi';
import { CONSENT_RELATIONSHIPS, useChildApi, type Child, type NewChild } from '../../api/childApi';
import { ApiError, errorCode } from '../../api/client';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { PasswordDialog } from '../admin/PasswordDialog';
import { CheckField } from '../apply/CheckField';
import { checkFile } from '../apply/DocumentCard';
import { Button, Modal, SelectField, TextField } from '../ui';
import { EMPTY_CHILD, REJECTED, checkChild, isoDate, type ChildErrors } from './childForm';

/** Registers a child with the consent of the legal representative, then shows the temporary password. */
export function RegisterChildDialog({ onCreated, onUncertain, onClose }: {
  onCreated: (child: Child) => void;
  /** The connection failed: the service may have saved the child, so the list must be loaded again. */
  onUncertain: () => void;
  onClose: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const api = useChildApi();
  const [fields, setFields] = useState(EMPTY_CHILD);
  // The scan stays in memory only until the form is sent.
  const [scan, setScan] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<ChildErrors>({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<(TemporaryPassword & { mentee: Child }) | null>(null);
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const show = (found: ChildErrors) => {
    setErrors(found);
    requestAnimationFrame(() => {
      const target = formRef.current?.querySelector<HTMLElement>('.form-error, .field--error :is(input:not([hidden]), select, button)');
      target?.focus();
    });
  };

  const set = (name: keyof NewChild, value: string) => setFields((f) => ({ ...f, [name]: value }));

  const chooseScan = (file: File | undefined) => {
    if (!file) return;
    const problem = checkFile(file);
    setScan(problem ? null : file);
    setErrors((e) => ({ ...e, consent_scan: problem ?? undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found = checkChild(fields, scan, confirmed);
    show(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const result = await api.register(fields, scan);
      setCreated(result);
      onCreated(result.mentee);
    } catch (error) {
      const code = errorCode(error);
      const rejected = error instanceof ApiError ? error.fields.filter((f) => f in fields || f === 'consent_scan') as (keyof ChildErrors)[] : [];
      if (code === 'conflict') show({ form: 'children.exists' });
      else if (code === 'file_type' || code === 'file_too_large') show({ consent_scan: adminErrorKey(error) });
      else if (rejected.length) show(Object.fromEntries(rejected.map((f) => [f, REJECTED[f] ?? 'validation.invalid'])));
      else if (code === 'unavailable') {
        show({ form: 'children.uncertain' });
        onUncertain();
      } else show({ form: adminErrorKey(error) });
      setBusy(false);
    }
  };

  if (created) {
    return <PasswordDialog title={t('children.registered')} login={created.mentee.username} loginLabel="fields.username" password={created} onClose={onClose} />;
  }

  const text = (name: Exclude<keyof NewChild, 'consent_relationship'>, label: MessageKey, more: { required?: boolean; type?: string; max?: string; hint?: MessageKey } = {}) => {
    const { hint, ...rest } = more;
    return (
      <TextField
        label={t(label)}
        autoComplete="off"
        value={fields[name]}
        onChange={(e) => set(name, e.target.value)}
        error={errors[name] && t(errors[name])}
        hint={hint && t(hint)}
        {...rest}
      />
    );
  };

  return (
    <Modal
      open
      wide
      dismissible={!busy}
      onClose={onClose}
      title={t('children.register')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>{t('actions.cancel')}</Button>
          <Button type="submit" form={id} busy={busy}>{t('children.submit')}</Button>
        </>
      }
    >
      <form id={id} ref={formRef} className="form" onSubmit={submit} noValidate>
        {errors.form && <p className="form-error" role="alert" tabIndex={-1}>{t(errors.form)}</p>}
        <fieldset className="form-section">
          <legend>{t('children.child')}</legend>
          <p className="field-hint">{t('children.institutionHint')}</p>
          <div className="grid-2">
            {text('last_name', 'fields.lastName', { required: true })}
            {text('first_name', 'fields.firstName', { required: true })}
            {text('patronymic', 'fields.patronymic')}
            {text('birth_date', 'fields.birthDate', { required: true, type: 'date', max: isoDate(), hint: 'children.ageHint' })}
            {text('username', 'fields.username', { required: true, hint: 'children.usernameHint' })}
            {text('phone', 'fields.phoneOptional', { type: 'tel' })}
            {text('email', 'fields.emailOptional', { type: 'email' })}
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>{t('children.consent')}</legend>
          <p className="field-hint">{t('children.consentHint')}</p>
          <div className="grid-2">
            {text('consent_given_by', 'children.givenBy', { required: true })}
            <SelectField label={t('children.relationship')} value={fields.consent_relationship} onChange={(e) => set('consent_relationship', e.target.value)} error={errors.consent_relationship && t(errors.consent_relationship)} required>
              <option value="">{t('fields.select')}</option>
              {CONSENT_RELATIONSHIPS.map((r) => <option key={r} value={r}>{t(`consentRelationship.${r}`)}</option>)}
            </SelectField>
            {text('consent_date', 'children.givenOn', { required: true, type: 'date', max: isoDate() })}
            {text('consent_reference_number', 'children.referenceNumber')}
          </div>

          <div className={`field${errors.consent_scan ? ' field--error' : ''}`}>
            <span className="field-label" id={`${id}-scan`}>{t('children.scan')}</span>
            {scan ? (
              <div className="document-file">
                <span className="document-name">{scan.name} · {t('documents.size', { size: formatNumber(Math.max(scan.size / 1024 / 1024, 0.01), { maximumFractionDigits: 2 }) })}</span>
                <button type="button" className="text-button" disabled={busy} onClick={() => setScan(null)} aria-label={`${t('actions.remove')}: ${scan.name}`}>{t('actions.remove')}</button>
              </div>
            ) : (
              <button type="button" className="document-pick" onClick={() => fileRef.current?.click()} aria-describedby={errors.consent_scan ? `${id}-scan-error` : undefined}>
                <strong>{t('documents.choose')}</strong>
                <span>{t('documents.formats')}</span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              hidden
              accept=".pdf,.jpg,.jpeg,.png"
              aria-labelledby={`${id}-scan`}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = ''; // the same file can be chosen again
                chooseScan(file);
              }}
            />
            {errors.consent_scan && <p id={`${id}-scan-error`} className="field-error" role="alert">{t(errors.consent_scan)}</p>}
          </div>

          <CheckField label={t('children.confirm')} checked={confirmed} onChange={setConfirmed} error={errors.confirmed && t(errors.confirmed)} />
        </fieldset>
      </form>
    </Modal>
  );
}
