// State, validation and mapping of the mentor registration form.
// The rules repeat MentorAnswers and MentorRegistrationRequest in services/identity-vetting/app/schemas.py,
// so that mistakes are shown early. The backend still checks everything.
import {
  APPLICANT_DOCUMENTS, SPOUSE_DOCUMENTS,
  type BackendMeetingFormat, type DocumentType, type MaritalStatus, type MentorAnswers, type MentorMe, type MentorRegistration,
} from '../../api/mentorTypes';
import { CITIES, DAY_PARTS, INTERESTS, type City, type Interest, type Slot } from '../../api/types';
import type { MessageKey } from '../../i18n/I18nProvider';

export interface MentorForm {
  lastName: string; firstName: string; patronymic: string; birthDate: string; phone: string;
  city: City | 'other' | ''; cityOther: string;
  isCitizen: boolean; isResident: boolean; maritalStatus: MaritalStatus | ''; separated: boolean;
  interests: Interest[]; meetingFormat: BackendMeetingFormat | ''; availability: Slot[]; experience: string; motivation: string; education: string;
  email: string; password: string; passwordRepeat: string;
  consent: boolean;
}

export const EMPTY_FORM: MentorForm = {
  lastName: '', firstName: '', patronymic: '', birthDate: '', phone: '', city: '', cityOther: '',
  isCitizen: false, isResident: false, maritalStatus: '', separated: false,
  interests: [], meetingFormat: '', availability: [], experience: '', motivation: '', education: '',
  email: '', password: '', passwordRepeat: '', consent: false,
};

export const LIMITS = { name: 100, city: 100, password: 128, motivationMin: 20, text: 2000, education: 1000, minAge: 18, maxAge: 100 };

export type FormErrors = Partial<Record<keyof MentorForm, MessageKey>>;

/** Fields of each form step, in the order they are shown. */
export const STEP_FIELDS: (keyof MentorForm)[][] = [
  ['lastName', 'firstName', 'patronymic', 'birthDate', 'phone', 'city', 'cityOther', 'isCitizen', 'isResident', 'maritalStatus', 'separated'],
  ['email', 'password', 'passwordRepeat', 'consent'],
  ['motivation', 'experience', 'education', 'interests', 'meetingFormat', 'availability'],
];

export function ageOn(birthDate: string, today = new Date()): number {
  const b = new Date(birthDate);
  const m = today.getMonth() - b.getMonth();
  const hadBirthday = m > 0 || (m === 0 && today.getDate() >= b.getDate());
  return today.getFullYear() - b.getFullYear() - (hadBirthday ? 0 : 1);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Length in characters, counted like the backend does. */
export const lengthOf = (value: string) => [...value.trim()].length;

/** Same normalisation as the backend: +77011234567 or 8 701 123 45 67. */
export function normalisePhone(value: string): string | null {
  let digits = value.replace(/[\s\-()]/g, '');
  if (/^8\d{10}$/.test(digits)) digits = `+7${digits.slice(1)}`;
  return /^\+7\d{10}$/.test(digits) ? digits : null;
}

export function checkName(value: string, required: boolean): MessageKey | undefined {
  if (!value.trim()) return required ? 'validation.required' : undefined;
  return lengthOf(value) > LIMITS.name ? 'validation.tooLong' : undefined;
}

export function checkEmail(value: string): MessageKey | undefined {
  return EMAIL_RE.test(value.trim()) ? undefined : 'validation.email';
}

function checkBirthDate(value: string): MessageKey | undefined {
  if (!value) return 'validation.required';
  if (new Date(`${value}T00:00:00`) > new Date()) return 'validation.dateFuture';
  const age = ageOn(value);
  if (age < LIMITS.minAge) return 'validation.mentorAge';
  return age > LIMITS.maxAge ? 'validation.birthDate' : undefined;
}

export function checkPassword(value: string): MessageKey | undefined {
  const password = value.trim();
  if (!password) return 'validation.required';
  // The backend accepts only Latin letters as "a letter".
  const ok = lengthOf(password) >= 8 && lengthOf(password) <= LIMITS.password && /[A-Za-z]/.test(password) && /\d/.test(password);
  return ok ? undefined : 'validation.mentorPassword';
}

export function validateForm(f: MentorForm): FormErrors {
  const checks: Record<keyof MentorForm, MessageKey | undefined | false> = {
    lastName: checkName(f.lastName, true),
    firstName: checkName(f.firstName, true),
    patronymic: checkName(f.patronymic, false),
    birthDate: checkBirthDate(f.birthDate),
    phone: normalisePhone(f.phone) ? undefined : 'validation.phoneKz',
    city: !f.city && 'validation.choose',
    cityOther: f.city === 'other' && checkName(f.cityOther, true),
    isCitizen: !f.isCitizen && 'validation.citizen',
    isResident: !f.isResident && 'validation.resident',
    maritalStatus: !f.maritalStatus && 'validation.choose',
    separated: undefined,
    education: lengthOf(f.education) > LIMITS.education && 'validation.tooLong',
    interests: !f.interests.length && 'validation.chooseOne',
    meetingFormat: !f.meetingFormat && 'validation.choose',
    availability: !f.availability.length && 'validation.chooseSlot',
    experience: lengthOf(f.experience) > LIMITS.text && 'validation.tooLong',
    motivation: lengthOf(f.motivation) < LIMITS.motivationMin ? 'validation.motivation' : lengthOf(f.motivation) > LIMITS.text && 'validation.tooLong',
    email: checkEmail(f.email),
    password: checkPassword(f.password),
    passwordRepeat: f.password !== f.passwordRepeat && 'validation.passwordMatch',
    consent: !f.consent && 'validation.consent',
  };
  return Object.fromEntries(Object.entries(checks).filter(([, message]) => message)) as FormErrors;
}

export function validateStep(step: number, f: MentorForm): FormErrors {
  const all = validateForm(f);
  return Object.fromEntries(STEP_FIELDS[step].filter((k) => all[k]).map((k) => [k, all[k]])) as FormErrors;
}

// ---------- mapping to and from the backend ----------

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The backend stores availability as text. This text does not depend on the interface language. */
export function availabilityToText(slots: Slot[]): string {
  return DAYS.flatMap((day, i) => DAY_PARTS.filter((p) => slots.includes(`${i}-${p}` as Slot)).map((p) => `${day} ${p}`)).join(', ');
}

/** Returns null for text that this form did not write. */
export function textToAvailability(text: string): Slot[] | null {
  const slots = text.split(', ').map((item) => {
    const [day, part] = item.split(' ');
    const index = DAYS.indexOf(day);
    return index >= 0 && (DAY_PARTS as readonly string[]).includes(part) ? (`${index}-${part}` as Slot) : null;
  });
  return slots.every((s) => s !== null) ? (slots as Slot[]) : null;
}

export const cityToText = (city: City) => city[0].toUpperCase() + city.slice(1);
export const textToCity = (text: string) => CITIES.find((c) => cityToText(c) === text) ?? null;

export function toRegistration(f: MentorForm): MentorRegistration {
  return { ...toAnswers(f), email: f.email.trim(), password: f.password, personal_data_consent: f.consent };
}

export function toAnswers(f: MentorForm): MentorAnswers {
  return {
    first_name: f.firstName.trim(),
    last_name: f.lastName.trim(),
    patronymic: f.patronymic.trim() || null,
    birth_date: f.birthDate,
    phone: normalisePhone(f.phone)!,
    city: f.city === 'other' ? f.cityOther.trim() : cityToText(f.city as City),
    is_citizen_kz: f.isCitizen,
    is_permanent_resident: f.isResident,
    marital_status: f.maritalStatus as MaritalStatus,
    separated_from_spouse: f.maritalStatus === 'MARRIED' && f.separated,
    motivation: f.motivation.trim(),
    experience: f.experience.trim() || null,
    education_and_skills: f.education.trim() || null,
    interests: f.interests,
    meeting_format: f.meetingFormat as BackendMeetingFormat,
    availability: availabilityToText(f.availability),
  };
}

/** Fills the form with a saved draft, so that the applicant can continue it. */
export function fromMe(me: MentorMe): MentorForm {
  const city = me.city ? textToCity(me.city) : null;
  return {
    ...EMPTY_FORM,
    lastName: me.last_name, firstName: me.first_name, patronymic: me.patronymic ?? '',
    birthDate: me.birth_date ?? '', phone: me.phone ?? '',
    city: city ?? (me.city ? 'other' : ''), cityOther: city ? '' : me.city ?? '',
    isCitizen: me.is_citizen_kz, isResident: me.is_permanent_resident,
    maritalStatus: me.marital_status ?? '', separated: me.separated_from_spouse,
    interests: INTERESTS.filter((i) => me.interests.includes(i)),
    meetingFormat: me.meeting_format, availability: textToAvailability(me.availability) ?? [],
    experience: me.experience ?? '', motivation: me.motivation, education: me.education_and_skills ?? '',
    email: me.email,
  };
}

/** Documents of an application and whether each is required. Same rule as required_documents in app/models.py. */
export function expectedDocuments(me: MentorMe): { type: DocumentType; required: boolean }[] {
  const spouse = me.marital_status === 'MARRIED' ? SPOUSE_DOCUMENTS : [];
  return [...APPLICANT_DOCUMENTS, ...spouse].map((type) => ({ type, required: !(type === 'SPOUSE_CONSENT' && me.separated_from_spouse) }));
}

const FIELD_ERRORS: Record<string, [keyof MentorForm, MessageKey]> = {
  email: ['email', 'validation.email'],
  password: ['password', 'validation.mentorPassword'],
  first_name: ['firstName', 'validation.invalid'],
  last_name: ['lastName', 'validation.invalid'],
  patronymic: ['patronymic', 'validation.invalid'],
  birth_date: ['birthDate', 'validation.birthDate'],
  phone: ['phone', 'validation.phoneKz'],
  city: ['city', 'validation.invalid'],
  is_citizen_kz: ['isCitizen', 'validation.citizen'],
  is_permanent_resident: ['isResident', 'validation.resident'],
  marital_status: ['maritalStatus', 'validation.choose'],
  separated_from_spouse: ['maritalStatus', 'validation.invalid'],
  education_and_skills: ['education', 'validation.invalid'],
  personal_data_consent: ['consent', 'validation.consent'],
  motivation: ['motivation', 'validation.motivation'],
  experience: ['experience', 'validation.invalid'],
  interests: ['interests', 'validation.chooseOne'],
  meeting_format: ['meetingFormat', 'validation.choose'],
  availability: ['availability', 'validation.chooseSlot'],
};

/** Translates the fields rejected by the backend into errors of the form. */
export function fromBackendFields(fields: string[]): FormErrors {
  return Object.fromEntries(fields.filter((f) => FIELD_ERRORS[f]).map((f) => FIELD_ERRORS[f])) as FormErrors;
}

export function firstStepWithError(errors: FormErrors): number {
  return STEP_FIELDS.findIndex((fields) => fields.some((f) => errors[f]));
}
