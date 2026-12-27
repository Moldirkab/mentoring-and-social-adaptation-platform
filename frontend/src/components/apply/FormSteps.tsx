import { MARITAL_STATUSES, MEETING_FORMATS, type BackendMeetingFormat, type MaritalStatus, type MentorMe } from '../../api/mentorTypes';
import { CITIES, INTERESTS } from '../../api/types';
import { useI18n, type MessageKey } from '../../i18n/I18nProvider';
import { useLabels } from '../../i18n/labels';
import { SlotPicker } from '../SlotPicker';
import { Button, ChipGroup, SelectField, TextArea, TextField } from '../ui';
import { CheckField } from './CheckField';
import { expectedDocuments, LIMITS, lengthOf, type FormErrors, type MentorForm } from './form';

export interface StepProps {
  form: MentorForm;
  errors: FormErrors;
  set: <K extends keyof MentorForm>(key: K, value: MentorForm[K]) => void;
}

function useErrorText(errors: FormErrors) {
  const { t } = useI18n();
  return (key: keyof MentorForm) => (errors[key] ? t(errors[key]!, { min: LIMITS.motivationMin }) : undefined);
}

export function PersonalStep({ form, errors, set }: StepProps) {
  const { t } = useI18n();
  const labels = useLabels();
  const err = useErrorText(errors);
  return (
    <>
      <div className="grid-2">
        <TextField label={t('fields.lastName')} autoComplete="family-name" value={form.lastName} onChange={(e) => set('lastName', e.target.value)} error={err('lastName')} required />
        <TextField label={t('fields.firstName')} autoComplete="given-name" value={form.firstName} onChange={(e) => set('firstName', e.target.value)} error={err('firstName')} required />
      </div>
      <TextField label={t('fields.patronymic')} autoComplete="additional-name" value={form.patronymic} onChange={(e) => set('patronymic', e.target.value)} error={err('patronymic')} />
      <div className="grid-2">
        <TextField label={t('fields.birthDate')} type="date" autoComplete="bday" hint={t('fields.birthDateHint')} value={form.birthDate} onChange={(e) => set('birthDate', e.target.value)} error={err('birthDate')} required />
        <TextField label={t('fields.phone')} type="tel" autoComplete="tel" placeholder="+7 700 000 00 00" value={form.phone} onChange={(e) => set('phone', e.target.value)} error={err('phone')} required />
      </div>
      <div className="grid-2">
        <SelectField label={t('fields.city')} value={form.city} onChange={(e) => set('city', e.target.value as MentorForm['city'])} error={err('city')} required>
          <option value="">{t('fields.select')}</option>
          {CITIES.map((c) => <option key={c} value={c}>{labels.city(c)}</option>)}
          <option value="other">{t('fields.cityOther')}</option>
        </SelectField>
        {form.city === 'other' && (
          <TextField label={t('fields.cityName')} autoComplete="address-level2" value={form.cityOther} onChange={(e) => set('cityOther', e.target.value)} error={err('cityOther')} required />
        )}
      </div>

      <h3 className="subhead">{t('apply.requirements')}</h3>
      <p className="muted">{t('apply.eligibilityIntro')}</p>
      <CheckField label={t('apply.citizen')} checked={form.isCitizen} onChange={(v) => set('isCitizen', v)} error={err('isCitizen')} />
      <CheckField label={t('apply.resident')} checked={form.isResident} onChange={(v) => set('isResident', v)} error={err('isResident')} />
      <SelectField label={t('fields.maritalStatus')} hint={t('fields.maritalStatusHint')} value={form.maritalStatus} onChange={(e) => set('maritalStatus', e.target.value as MaritalStatus | '')} error={err('maritalStatus')} required>
        <option value="">{t('fields.select')}</option>
        {MARITAL_STATUSES.map((s) => <option key={s} value={s}>{t(`maritalStatus.${s}` as MessageKey)}</option>)}
      </SelectField>
      {form.maritalStatus === 'MARRIED' && (
        <label className="check">
          <input type="checkbox" checked={form.separated} onChange={(e) => set('separated', e.target.checked)} />
          <span>{t('apply.separated')}</span>
        </label>
      )}
    </>
  );
}

export function MentoringStep({ form, errors, set }: StepProps) {
  const { t } = useI18n();
  const labels = useLabels();
  const err = useErrorText(errors);
  return (
    <>
      <TextArea
        label={t('fields.motivation')}
        value={form.motivation}
        onChange={(e) => set('motivation', e.target.value)}
        error={err('motivation')}
        hint={t('fields.charRange', { count: lengthOf(form.motivation), min: LIMITS.motivationMin, max: LIMITS.text })}
        required
      />
      <TextArea label={t('fields.experienceOptional')} value={form.experience} onChange={(e) => set('experience', e.target.value)} error={err('experience')} hint={t('fields.maxChars', { max: LIMITS.text })} />
      <TextArea label={t('fields.educationOptional')} value={form.education} onChange={(e) => set('education', e.target.value)} error={err('education')} hint={t('fields.maxChars', { max: LIMITS.education })} rows={3} />
      <ChipGroup legend={t('fields.interests')} options={INTERESTS} value={form.interests} onChange={(v) => set('interests', v)} labelFor={labels.interest} error={err('interests')} required />
      <SelectField label={t('fields.formats')} value={form.meetingFormat} onChange={(e) => set('meetingFormat', e.target.value as BackendMeetingFormat | '')} error={err('meetingFormat')} required>
        <option value="">{t('fields.select')}</option>
        {MEETING_FORMATS.map((f) => <option key={f} value={f}>{t(`meetingFormat.${f}` as MessageKey)}</option>)}
      </SelectField>
      <SlotPicker legend={t('fields.availability')} value={form.availability} onChange={(v) => set('availability', v)} error={err('availability')} />
    </>
  );
}

type AccountForm = Pick<MentorForm, 'email' | 'password' | 'passwordRepeat' | 'consent'>;

/** Email, password and consent. Used by mentors and graduates, each with their own consent text. */
export function AccountStep({ form, errors, set, consentGivenAt, consentText = 'consent.text' }: {
  form: AccountForm;
  errors: Partial<Record<keyof AccountForm, MessageKey>>;
  set: { (key: 'email' | 'password' | 'passwordRepeat', value: string): void; (key: 'consent', value: boolean): void };
  consentGivenAt: string | null | undefined;
  consentText?: MessageKey;
}) {
  const { t, formatDateTime } = useI18n();
  const err = (key: keyof AccountForm) => errors[key] && t(errors[key]);
  // The account already exists: the email and password are no longer part of this form.
  if (consentGivenAt !== undefined) {
    return (
      <>
        <p>{t('apply.accountReady', { email: form.email })}</p>
        {consentGivenAt && <p className="muted">{t('consent.given', { date: formatDateTime(consentGivenAt) })}</p>}
      </>
    );
  }
  return (
    <>
      <p className="muted">{t('apply.accountIntro')}</p>
      <TextField label={t('fields.email')} type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} error={err('email')} required />
      <div className="grid-2">
        <TextField label={t('fields.password')} type="password" autoComplete="new-password" hint={t('fields.passwordHint')} value={form.password} onChange={(e) => set('password', e.target.value)} error={err('password')} required />
        <TextField label={t('fields.passwordRepeat')} type="password" autoComplete="new-password" value={form.passwordRepeat} onChange={(e) => set('passwordRepeat', e.target.value)} error={err('passwordRepeat')} required />
      </div>
      <h3 className="subhead">{t('consent.title')}</h3>
      <p className="consent-text">{t(consentText)}</p>
      <CheckField label={t('apply.consentData')} checked={form.consent} onChange={(v) => set('consent', v)} error={err('consent')} />
    </>
  );
}

export function ReviewStep({ form, me, confirmed, confirmError, onConfirm, onEdit }: {
  form: MentorForm; me: MentorMe; confirmed: boolean; confirmError: boolean; onConfirm: (value: boolean) => void; onEdit: (step: number) => void;
}) {
  const { t, formatDate } = useI18n();
  const labels = useLabels();
  const empty = t('apply.notProvided');
  const missing = me.missing_documents;
  const sections: { title: MessageKey; step: number; rows: [MessageKey, string][] }[] = [
    {
      title: 'apply.step1Title',
      step: 0,
      rows: [
        ['fields.fullName', [form.lastName, form.firstName, form.patronymic].map((s) => s.trim()).filter(Boolean).join(' ')],
        ['fields.birthDate', form.birthDate && formatDate(form.birthDate)],
        ['fields.phone', form.phone],
        ['fields.city', form.city === 'other' ? form.cityOther : form.city && labels.city(form.city)],
        ['apply.citizenShort', t(form.isCitizen ? 'common.yes' : 'common.no')],
        ['apply.residentShort', t(form.isResident ? 'common.yes' : 'common.no')],
        ['fields.maritalStatus', form.maritalStatus && t(me.separated_from_spouse ? 'maritalStatus.separated' : (`maritalStatus.${form.maritalStatus}` as MessageKey))],
      ],
    },
    { title: 'apply.step2Title', step: -1, rows: [['fields.email', me.email]] },
    {
      title: 'apply.step3Title',
      step: 2,
      rows: [
        ['fields.motivation', form.motivation.trim()],
        ['fields.experience', form.experience.trim() || empty],
        ['fields.education', form.education.trim() || empty],
        ['fields.interests', form.interests.map(labels.interest).join(', ')],
        ['fields.formats', form.meetingFormat && t(`meetingFormat.${form.meetingFormat}` as MessageKey)],
        ['fields.availability', form.availability.map(labels.slot).join('; ')],
      ],
    },
    {
      title: 'apply.step4Title',
      step: 3,
      rows: expectedDocuments(me)
        .map(({ type }) => [type, me.documents.filter((d) => d.document_type === type)] as const)
        .map(([type, files]) => [
          `document.${type}` as MessageKey,
          files.map((f) => f.original_filename).join(', ') || t(missing.includes(type) ? 'documents.missing' : 'documents.optional'),
        ]),
    },
  ];
  return (
    <>
      <p className="muted">{t('apply.reviewIntro')}</p>
      {missing.length > 0 && (
        <div className="warning" role="alert">
          <p>{t('documents.stillMissing', { count: missing.length })}</p>
          <Button small variant="secondary" onClick={() => onEdit(3)}>{t('documents.goTo')}</Button>
        </div>
      )}
      {sections.map((section) => (
        <section key={section.title} className="review">
          <div className="section-head">
            <h3>{t(section.title)}</h3>
            {section.step >= 0 && <Button small variant="ghost" onClick={() => onEdit(section.step)} aria-label={`${t('actions.edit')}: ${t(section.title)}`}>{t('actions.edit')}</Button>}
          </div>
          <dl>
            {section.rows.map(([key, value]) => <div key={key} className="review-row"><dt>{t(key)}</dt><dd>{value}</dd></div>)}
          </dl>
        </section>
      ))}
      <div className="subhead">
        <CheckField label={t('apply.confirmCorrect')} checked={confirmed} onChange={onConfirm} error={confirmError ? t('validation.confirm') : undefined} />
      </div>
    </>
  );
}
