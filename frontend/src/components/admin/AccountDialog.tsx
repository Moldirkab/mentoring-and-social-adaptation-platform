import { useId, useRef, useState, type FormEvent } from 'react';
import { adminErrorKey, useAdminApi, type Account, type AccountKind, type InvitationSent, type Organisation } from '../../api/adminApi';
import { ApiError, errorCode } from '../../api/client';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { checkEmail, checkName } from '../apply/form';
import { Button, Modal, SelectField, TextField } from '../ui';
import { ACCOUNT_TEXTS } from './accountTexts';
import { InvitationDialog } from './InvitationDialog';

type Fields = { organisation_id: string; last_name: string; first_name: string; patronymic: string; email: string };
type Errors = Partial<Record<keyof Fields | 'form', MessageKey>>;

/** Creates an account of a coordinator or a staff member, then says whether the invitation was sent. */
export function AccountDialog({ kind, organisations, organisationId = '', onCreated, onClose }: {
  kind: AccountKind; organisations: Organisation[]; organisationId?: string; onCreated: (account: Account) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  const api = useAdminApi();
  const [fields, setFields] = useState<Fields>({ organisation_id: organisationId, last_name: '', first_name: '', patronymic: '', email: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<(InvitationSent & { account: Account }) | null>(null);
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const show = (found: Errors) => {
    setErrors(found);
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('.field--error :is(input, select)')?.focus());
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found: Errors = {
      organisation_id: fields.organisation_id ? undefined : 'validation.choose',
      last_name: checkName(fields.last_name, true),
      first_name: checkName(fields.first_name, true),
      patronymic: checkName(fields.patronymic, false),
      email: checkEmail(fields.email),
    };
    show(found);
    if (Object.values(found).some(Boolean)) return;
    setBusy(true);
    try {
      const result = await api.createAccount(kind, {
        organisation_id: fields.organisation_id,
        last_name: fields.last_name.trim(),
        first_name: fields.first_name.trim(),
        patronymic: fields.patronymic.trim() || null,
        email: fields.email.trim(),
      });
      setCreated(result);
      onCreated(result.account);
    } catch (error) {
      const rejected = error instanceof ApiError ? error.fields.filter((f) => f in fields) : [];
      if (errorCode(error) === 'conflict') show({ email: 'admin.emailExists' });
      else if (rejected.length) show(Object.fromEntries(rejected.map((f) => [f, f === 'email' ? 'validation.email' : 'validation.invalid'])));
      else setErrors({ form: adminErrorKey(error) });
      setBusy(false);
    }
  };

  if (created) return <InvitationDialog email={created.account.email} invitation={created} onClose={onClose} />;

  const text = (name: Exclude<keyof Fields, 'organisation_id'>, label: MessageKey, required = true) => (
    <TextField
      label={t(label)}
      type={name === 'email' ? 'email' : 'text'}
      autoComplete="off"
      value={fields[name]}
      onChange={(e) => setFields((f) => ({ ...f, [name]: e.target.value }))}
      error={errors[name] && t(errors[name])}
      required={required}
    />
  );

  return (
    <Modal
      open
      onClose={() => !busy && onClose()} // closing now would hide the result
      title={t(ACCOUNT_TEXTS[kind].add)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>{t('actions.cancel')}</Button>
          <Button type="submit" form={formId} busy={busy}>{t('admin.invite')}</Button>
        </>
      }
    >
      <form id={formId} ref={formRef} className="form" onSubmit={submit} noValidate>
        {errors.form && <p className="form-error" role="alert">{t(errors.form)}</p>}
        <SelectField label={t(ACCOUNT_TEXTS[kind].organisation)} value={fields.organisation_id} onChange={(e) => setFields((f) => ({ ...f, organisation_id: e.target.value }))} error={errors.organisation_id && t(errors.organisation_id)} required>
          <option value="">{t('fields.select')}</option>
          {organisations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </SelectField>
        {text('last_name', 'fields.lastName')}
        {text('first_name', 'fields.firstName')}
        {text('patronymic', 'fields.patronymic', false)}
        {text('email', 'fields.email')}
      </form>
    </Modal>
  );
}
