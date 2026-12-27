// State, validation and mapping of the graduate registration form.
// The rules repeat GraduateAnswers and GraduateRegistrationRequest in services/identity-vetting/app/schemas.py,
// so that mistakes are shown early. The backend still checks everything.
import type { GraduateAnswers, GraduateApplication, GraduateRegistration } from '../../api/graduateApi';
import type { City } from '../../api/types';
import type { MessageKey } from '../../i18n/I18nProvider';
import { ageOn, checkEmail, checkName, checkPassword, cityToText, lengthOf, normalisePhone, textToCity } from '../apply/form';

const MIN_AGE = 18;
const MAX_AGE = 23;

export interface GraduateForm {
  lastName: string; firstName: string; patronymic: string; birthDate: string; phone: string;
  city: City | 'other' | ''; cityOther: string;
  institution: string; graduationYear: string;
  email: string; password: string; passwordRepeat: string; consent: boolean;
}
export const EMPTY_FORM: GraduateForm = {
  lastName: '', firstName: '', patronymic: '', birthDate: '', phone: '', city: '', cityOther: '', institution: '', graduationYear: '',
  email: '', password: '', passwordRepeat: '', consent: false,
};
export type GraduateErrors = Partial<Record<keyof GraduateForm, MessageKey>>;

const ACCOUNT_FIELDS: (keyof GraduateForm)[] = ['email', 'password', 'passwordRepeat', 'consent'];
/** The first step has the answers, the second one the account. */
export const stepOf = (field: keyof GraduateForm) => (ACCOUNT_FIELDS.includes(field) ? 1 : 0);

function checkBirthDate(value: string): MessageKey | undefined {
  if (!value) return 'validation.required';
  if (new Date(`${value}T00:00:00`) > new Date()) return 'validation.dateFuture';
  const age = ageOn(value);
  if (age < MIN_AGE) return 'validation.graduateYoung';
  return age > MAX_AGE ? 'validation.graduateAge' : undefined;
}

function checkYear(value: string, birthDate: string): MessageKey | undefined {
  if (!value.trim()) return 'validation.required';
  const year = Number(value);
  const ok = /^\d{4}$/.test(value.trim()) && year <= new Date().getFullYear() && (!birthDate || year > Number(birthDate.slice(0, 4)));
  return ok ? undefined : 'validation.graduationYear';
}

export function validateStep(step: number, f: GraduateForm): GraduateErrors {
  const checks: Record<keyof GraduateForm, MessageKey | undefined | false> = {
    lastName: checkName(f.lastName, true),
    firstName: checkName(f.firstName, true),
    patronymic: checkName(f.patronymic, false),
    birthDate: checkBirthDate(f.birthDate),
    phone: normalisePhone(f.phone) ? undefined : 'validation.phoneKz',
    city: !f.city && 'validation.choose',
    cityOther: f.city === 'other' && checkName(f.cityOther, true),
    institution: !f.institution.trim() ? 'validation.required' : lengthOf(f.institution) > 200 && 'validation.tooLong',
    graduationYear: checkYear(f.graduationYear, f.birthDate),
    email: checkEmail(f.email),
    password: checkPassword(f.password),
    passwordRepeat: f.password !== f.passwordRepeat && 'validation.passwordMatch',
    consent: !f.consent && 'validation.consent',
  };
  return Object.fromEntries(Object.entries(checks).filter(([field, key]) => key && stepOf(field as keyof GraduateForm) === step)) as GraduateErrors;
}

export function toAnswers(f: GraduateForm): GraduateAnswers {
  return {
    first_name: f.firstName.trim(),
    last_name: f.lastName.trim(),
    patronymic: f.patronymic.trim() || null,
    birth_date: f.birthDate,
    phone: normalisePhone(f.phone)!,
    city: f.city === 'other' ? f.cityOther.trim() : cityToText(f.city as City),
    institution_name: f.institution.trim(),
    graduation_year: Number(f.graduationYear),
  };
}

export function toRegistration(f: GraduateForm): GraduateRegistration {
  return { ...toAnswers(f), email: f.email.trim(), password: f.password, personal_data_consent: f.consent };
}

/** Fills the form with a saved application, so that the graduate can continue or correct it. */
export function fromApplication(a: GraduateApplication): GraduateForm {
  const city = a.city ? textToCity(a.city) : null;
  return {
    ...EMPTY_FORM,
    lastName: a.last_name, firstName: a.first_name, patronymic: a.patronymic ?? '',
    birthDate: a.birth_date, phone: a.phone ?? '',
    city: city ?? (a.city ? 'other' : ''), cityOther: city ? '' : a.city ?? '',
    institution: a.institution_name, graduationYear: String(a.graduation_year),
    email: a.email,
  };
}

const FIELD_ERRORS: Record<string, [keyof GraduateForm, MessageKey]> = {
  email: ['email', 'validation.email'],
  password: ['password', 'validation.mentorPassword'],
  personal_data_consent: ['consent', 'validation.consent'],
  first_name: ['firstName', 'validation.invalid'],
  last_name: ['lastName', 'validation.invalid'],
  patronymic: ['patronymic', 'validation.invalid'],
  birth_date: ['birthDate', 'validation.graduateAge'],
  phone: ['phone', 'validation.phoneKz'],
  city: ['city', 'validation.invalid'],
  institution_name: ['institution', 'validation.invalid'],
  graduation_year: ['graduationYear', 'validation.graduationYear'],
};

/** Translates the fields rejected by the backend into errors of the form. */
export function fromBackendFields(fields: string[]): GraduateErrors {
  return Object.fromEntries(fields.filter((f) => FIELD_ERRORS[f]).map((f) => FIELD_ERRORS[f])) as GraduateErrors;
}
