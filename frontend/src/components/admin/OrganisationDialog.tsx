import { useId, useRef, useState, type FormEvent } from 'react';
import { adminErrorKey, ORGANISATION_TYPES, useAdminApi, type Organisation, type OrganisationType } from '../../api/adminApi';
import { ApiError, errorCode } from '../../api/client';
import { CITIES, type City } from '../../api/types';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { useLabels } from '../../i18n/labels';
import { cityToText, lengthOf } from '../apply/form';
import { Button, Modal, SelectField, TextField } from '../ui';

type Errors = { type?: MessageKey; name?: MessageKey; city?: MessageKey; cityOther?: MessageKey; form?: MessageKey };

const check = (value: string, max: number): MessageKey | undefined =>
  !value.trim() ? 'validation.required' : lengthOf(value) > max ? 'validation.tooLong' : undefined;

export function OrganisationDialog({ onCreated, onClose }: { onCreated: (organisation: Organisation) => void; onClose: () => void }) {
  const { t } = useI18n();
  const labels = useLabels();
  const api = useAdminApi();
  const [type, setType] = useState<OrganisationType | ''>('');
  const [name, setName] = useState('');
  const [city, setCity] = useState<City | 'other' | ''>('');
  const [cityOther, setCityOther] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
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
      type: type ? undefined : 'validation.chooseType',
      name: check(name, 200),
      city: city ? undefined : 'validation.choose',
      cityOther: city === 'other' ? check(cityOther, 100) : undefined,
    };
    show(found);
    if (!type || !city || Object.values(found).some(Boolean)) return;
    setBusy(true);
    try {
      onCreated(await api.createOrganisation({ type, name: name.trim(), city: city === 'other' ? cityOther.trim() : cityToText(city) }));
    } catch (error) {
      if (errorCode(error) === 'conflict') show({ name: 'admin.organisationExists' });
      else if (error instanceof ApiError && error.fields.includes('name')) show({ name: 'validation.invalid' });
      else if (error instanceof ApiError && error.fields.includes('city')) show({ [city === 'other' ? 'cityOther' : 'city']: 'validation.invalid' });
      else setErrors({ form: adminErrorKey(error) });
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={t('admin.addOrganisation')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>{t('actions.cancel')}</Button>
          <Button type="submit" form={formId} busy={busy}>{t('actions.save')}</Button>
        </>
      }
    >
      <form id={formId} ref={formRef} className="form" onSubmit={submit} noValidate>
        {errors.form && <p className="form-error" role="alert">{t(errors.form)}</p>}
        <fieldset className={`field chips${errors.type ? ' field--error' : ''}`} aria-describedby={errors.type ? `${formId}-type` : undefined}>
          <legend className="field-label">{t('admin.type')}<span className="field-required" aria-hidden="true"> *</span></legend>
          <div className="chip-row">
            {ORGANISATION_TYPES.map((o) => (
              <label key={o} className={`chip${o === type ? ' chip--on' : ''}`}>
                <input type="radio" name="type" checked={o === type} onChange={() => setType(o)} />
                {t(`organisationType.${o}`)}
              </label>
            ))}
          </div>
          {errors.type && <p id={`${formId}-type`} className="field-error" role="alert">{t(errors.type)}</p>}
        </fieldset>
        <TextField label={t('admin.name')} value={name} onChange={(e) => setName(e.target.value)} error={errors.name && t(errors.name)} required />
        <SelectField label={t('fields.city')} value={city} onChange={(e) => setCity(e.target.value as City)} error={errors.city && t(errors.city)} required>
          <option value="">{t('fields.select')}</option>
          {CITIES.map((c) => <option key={c} value={c}>{labels.city(c)}</option>)}
          <option value="other">{t('fields.cityOther')}</option>
        </SelectField>
        {city === 'other' && <TextField label={t('fields.cityName')} value={cityOther} onChange={(e) => setCityOther(e.target.value)} error={errors.cityOther && t(errors.cityOther)} required />}
      </form>
    </Modal>
  );
}
