// Types of the Identity & Vetting service (services/identity-vetting/app/schemas.py).
// Names and values match the backend exactly. The fixed vocabularies of the form are in types.ts.

export const MENTOR_STATUSES = ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'] as const;
export type MentorStatus = (typeof MENTOR_STATUSES)[number];

export const MARITAL_STATUSES = ['NOT_MARRIED', 'MARRIED'] as const;
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];

export const MEETING_FORMATS = ['ONLINE', 'OFFLINE', 'BOTH'] as const;
export type BackendMeetingFormat = (typeof MEETING_FORMATS)[number];

export const APPLICANT_DOCUMENTS = [
  'MENTORSHIP_APPLICATION', 'ID_DOCUMENT', 'HEALTH_CERTIFICATE', 'NARCOLOGY_CERTIFICATE',
  'PSYCHIATRIC_CERTIFICATE', 'CRIMINAL_RECORD_CERTIFICATE', 'INCOME_CERTIFICATE',
] as const;
export const SPOUSE_DOCUMENTS = [
  'SPOUSE_CONSENT', 'SPOUSE_HEALTH_CERTIFICATE', 'SPOUSE_NARCOLOGY_CERTIFICATE',
  'SPOUSE_PSYCHIATRIC_CERTIFICATE', 'SPOUSE_CRIMINAL_RECORD_CERTIFICATE',
] as const;
export type DocumentType = (typeof APPLICANT_DOCUMENTS)[number] | (typeof SPOUSE_DOCUMENTS)[number];

/** Body of PUT /mentors/me. Unknown fields are rejected by the backend. */
export interface MentorAnswers {
  first_name: string;
  last_name: string;
  patronymic: string | null;
  birth_date: string;
  phone: string;
  city: string;
  is_citizen_kz: boolean;
  is_permanent_resident: boolean;
  marital_status: MaritalStatus;
  separated_from_spouse: boolean;
  motivation: string;
  experience: string | null;
  education_and_skills: string | null;
  interests: string[];
  meeting_format: BackendMeetingFormat;
  availability: string;
}

/** Body of POST /mentors/register. */
export interface MentorRegistration extends MentorAnswers {
  email: string;
  password: string;
  personal_data_consent: boolean;
}

export interface MentorRegistrationResult {
  user_id: string;
  application_id: string;
  email: string;
  role: string;
  status: MentorStatus;
  /** The account can be used only after the link in this email is opened. */
  email_sent: boolean;
}

export interface MentorDocument {
  id: string;
  document_type: DocumentType;
  owner: 'APPLICANT' | 'SPOUSE';
  original_filename: string;
  content_type: string;
  size_bytes: number;
  uploaded_at: string;
}

/** The whole application, for the applicant and for coordinators. */
export interface MentorMe {
  user_id: string;
  email: string;
  role: string;
  first_name: string;
  last_name: string;
  patronymic: string | null;
  birth_date: string | null;
  phone: string | null;
  city: string | null;
  is_citizen_kz: boolean;
  is_permanent_resident: boolean;
  marital_status: MaritalStatus | null;
  separated_from_spouse: boolean;
  motivation: string;
  experience: string | null;
  education_and_skills: string | null;
  interests: string[];
  meeting_format: BackendMeetingFormat;
  availability: string;
  application_id: string;
  status: MentorStatus;
  submitted_at: string | null;
  consent_given_at: string | null;
  reviewed_at: string | null;
  /** Comment on the last decision, for example why the application was rejected. */
  review_comment: string | null;
  documents: MentorDocument[];
  missing_documents: DocumentType[];
}
