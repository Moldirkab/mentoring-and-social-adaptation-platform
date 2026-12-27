import { GRADUATE_DOCUMENTS, MAX_DOCUMENTS, useGraduateApi, type GraduateApplication } from '../../api/graduateApi';
import { CITIES } from '../../api/types';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { useLabels } from '../../i18n/labels';
import { CheckField } from '../apply/CheckField';
import { DocumentCard, useNoFileDrop } from '../apply/DocumentCard';
import { textToCity } from '../apply/form';
import { Button, SelectField, TextField } from '../ui';
import type { GraduateErrors, GraduateForm } from './form';

export function AboutStep({ form, errors, set }: {
  form: GraduateForm; errors: GraduateErrors; set: <K extends keyof GraduateForm>(key: K, value: GraduateForm[K]) => void;
}) {
  const { t } = useI18n();
  const labels = useLabels();
  const err = (key: keyof GraduateForm) => errors[key] && t(errors[key]);
  return (
    <>
      <div className="grid-2">
        <TextField label={t('fields.lastName')} autoComplete="family-name" value={form.lastName} onChange={(e) => set('lastName', e.target.value)} error={err('lastName')} required />
        <TextField label={t('fields.firstName')} autoComplete="given-name" value={form.firstName} onChange={(e) => set('firstName', e.target.value)} error={err('firstName')} required />
        <TextField label={t('fields.patronymic')} autoComplete="additional-name" value={form.patronymic} onChange={(e) => set('patronymic', e.target.value)} error={err('patronymic')} />
        <TextField label={t('fields.birthDate')} type="date" autoComplete="bday" hint={t('graduate.ageHint')} value={form.birthDate} onChange={(e) => set('birthDate', e.target.value)} error={err('birthDate')} required />
        <TextField label={t('fields.phone')} type="tel" autoComplete="tel" placeholder="+7 700 000 00 00" value={form.phone} onChange={(e) => set('phone', e.target.value)} error={err('phone')} required />
        <SelectField label={t('fields.city')} value={form.city} onChange={(e) => set('city', e.target.value as GraduateForm['city'])} error={err('city')} required>
          <option value="">{t('fields.select')}</option>
          {CITIES.map((c) => <option key={c} value={c}>{labels.city(c)}</option>)}
          <option value="other">{t('fields.cityOther')}</option>
        </SelectField>
        {form.city === 'other' && (
          <TextField label={t('fields.cityName')} autoComplete="address-level2" value={form.cityOther} onChange={(e) => set('cityOther', e.target.value)} error={err('cityOther')} required />
        )}
      </div>
      <h3 className="subhead">{t('graduate.institutionTitle')}</h3>
      <div className="grid-2">
        <TextField label={t('graduate.institution')} autoComplete="off" value={form.institution} onChange={(e) => set('institution', e.target.value)} error={err('institution')} required />
        <TextField label={t('graduate.year')} inputMode="numeric" maxLength={4} autoComplete="off" value={form.graduationYear} onChange={(e) => set('graduationYear', e.target.value)} error={err('graduationYear')} required />
      </div>
    </>
  );
}

/** Documents of the application. A type can have several files, for example photos of its pages. */
export function GraduateDocuments({ application, editable, onChange, onBusy = () => {}, onStale }: {
  application: GraduateApplication;
  editable: boolean;
  onChange: (update: (application: GraduateApplication) => GraduateApplication) => void;
  onBusy?: (busy: boolean) => void;
  onStale: (error: unknown) => void;
}) {
  const { t } = useI18n();
  const api = useGraduateApi();
  useNoFileDrop(editable);
  const files = (type: string) => application.documents.filter((d) => d.document_type === type);
  const canAdd = application.documents.length < MAX_DOCUMENTS;
  return (
    <>
      <ul className="document-list">
        {GRADUATE_DOCUMENTS.filter((type) => editable || files(type).length).map((type) => (
          <DocumentCard
            key={type}
            api={api}
            type={type}
            required={false}
            multiple
            canAdd={canAdd}
            documents={files(type)}
            editable={editable}
            highlighted={false}
            onUploaded={(doc) => onChange((a) => ({ ...a, documents: [...a.documents.filter((d) => d.id !== doc.id), doc] }))}
            onDeleted={(doc) => onChange((a) => ({ ...a, documents: a.documents.filter((d) => d.id !== doc.id) }))}
            onBusy={onBusy}
            onStale={onStale}
          />
        ))}
      </ul>
      {editable && !canAdd && <p className="field-hint">{t('graduate.documentLimit', { max: MAX_DOCUMENTS })}</p>}
    </>
  );
}

/** Saved answers, for the review and the status page. */
export function GraduateAnswersList({ application: a }: { application: GraduateApplication }) {
  const { t, formatDate } = useI18n();
  const labels = useLabels();
  const city = a.city && textToCity(a.city);
  const rows: [MessageKey, string][] = [
    ['fields.fullName', [a.last_name, a.first_name, a.patronymic].filter(Boolean).join(' ')],
    ['fields.birthDate', formatDate(`${a.birth_date}T00:00:00`)],
    ['fields.phone', a.phone ?? ''],
    ['fields.email', a.email],
    ['fields.city', city ? labels.city(city) : a.city ?? ''],
    ['graduate.institution', a.institution_name],
    ['graduate.year', String(a.graduation_year)],
  ];
  return <dl>{rows.map(([key, value]) => <div key={key} className="review-row"><dt>{t(key)}</dt><dd>{value || t('apply.notProvided')}</dd></div>)}</dl>;
}

export function GraduateReview({ application, confirmed, confirmError, onConfirm, onEdit }: {
  application: GraduateApplication; confirmed: boolean; confirmError: boolean; onConfirm: (value: boolean) => void; onEdit: (step: number) => void;
}) {
  const { t } = useI18n();
  const head = (title: MessageKey, step: number) => (
    <div className="section-head">
      <h3>{t(title)}</h3>
      <Button small variant="ghost" onClick={() => onEdit(step)} aria-label={`${t('actions.edit')}: ${t(title)}`}>{t('actions.edit')}</Button>
    </div>
  );
  return (
    <>
      <p className="muted">{t('apply.reviewIntro')}</p>
      <section className="review">
        {head('graduate.step1', 0)}
        <GraduateAnswersList application={application} />
      </section>
      <section className="review">
        {head('documents.title', 2)}
        <dl>
          {GRADUATE_DOCUMENTS.map((type) => [type, application.documents.filter((d) => d.document_type === type)] as const).filter(([, files]) => files.length).map(([type, files]) => (
            <div key={type} className="review-row"><dt>{t(`document.${type}`)}</dt><dd>{files.map((f) => f.original_filename).join(', ')}</dd></div>
          ))}
        </dl>
      </section>
      <div className="subhead">
        <CheckField label={t('graduate.confirm')} checked={confirmed} onChange={onConfirm} error={confirmError ? t('validation.confirm') : undefined} />
      </div>
    </>
  );
}
