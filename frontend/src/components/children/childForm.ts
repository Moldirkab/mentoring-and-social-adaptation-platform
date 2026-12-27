// Validation of the child registration form. The rules repeat MenteeCreate in
// services/identity-vetting/app/schemas.py, so that mistakes are shown early. The service still checks everything.
import type { NewChild } from '../../api/childApi';
import type { MessageKey } from '../../i18n/I18nProvider';
import { ageOn, checkEmail, checkName, lengthOf, normalisePhone } from '../apply/form';

const MIN_AGE = 10;
const MAX_AGE = 17;
const USERNAME_RE = /^[a-z][a-z0-9._-]{2,29}$/i;

export const EMPTY_CHILD: NewChild = {
  last_name: '', first_name: '', patronymic: '', birth_date: '', username: '', email: '', phone: '',
  consent_given_by: '', consent_relationship: '', consent_date: '', consent_reference_number: '',
};

export type ChildErrors = Partial<Record<keyof NewChild | 'consent_scan' | 'confirmed' | 'form', MessageKey>>;

/** A date in the user's time zone as YYYY-MM-DD. */
export function isoDate(date = new Date()): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function checkBirthDate(value: string): MessageKey | undefined {
  if (!value) return 'validation.required';
  if (value > isoDate()) return 'validation.dateFuture';
  const age = ageOn(value);
  return age < MIN_AGE || age > MAX_AGE ? 'validation.childAge' : undefined;
}

function checkConsentDate(value: string): MessageKey | undefined {
  if (!value) return 'validation.required';
  return value > isoDate() ? 'validation.consentDate' : undefined;
}

export function checkChild(f: NewChild, scan: File | null, confirmed: boolean): ChildErrors {
  const found: ChildErrors = {
    last_name: checkName(f.last_name, true),
    first_name: checkName(f.first_name, true),
    patronymic: checkName(f.patronymic, false),
    birth_date: checkBirthDate(f.birth_date),
    phone: f.phone.trim() && !normalisePhone(f.phone) ? 'validation.phoneKz' : undefined,
    username: !f.username.trim() ? 'validation.required' : USERNAME_RE.test(f.username.trim()) ? undefined : 'validation.username',
    email: f.email.trim() ? checkEmail(f.email) : undefined,
    consent_given_by: !f.consent_given_by.trim() ? 'validation.required' : lengthOf(f.consent_given_by) > 200 ? 'validation.tooLong' : undefined,
    consent_relationship: f.consent_relationship ? undefined : 'validation.choose',
    consent_date: checkConsentDate(f.consent_date),
    consent_reference_number: lengthOf(f.consent_reference_number) > 100 ? 'validation.tooLong' : undefined,
    consent_scan: scan || f.consent_reference_number.trim() ? undefined : 'validation.consentProof',
    confirmed: confirmed ? undefined : 'validation.consentChecked',
  };
  return Object.fromEntries(Object.entries(found).filter(([, key]) => key));
}

/** Messages for fields that only the service rejected. */
export const REJECTED: ChildErrors = {
  email: 'validation.email', phone: 'validation.phoneKz', username: 'validation.username', birth_date: 'validation.childAge',
  consent_date: 'validation.consentDate', consent_scan: 'documents.rejected',
};
