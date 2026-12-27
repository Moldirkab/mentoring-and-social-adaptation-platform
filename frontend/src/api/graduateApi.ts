// Application endpoints of graduates aged 18-23, from the Identity & Vetting service.
import { useMemo } from 'react';
import type { MessageKey } from '../i18n/I18nProvider';
import { errorCode, type ApiClient } from './client';
import { mentorErrorKey, useMentorApi } from './mentorApi';
import type { MentorStatus } from './mentorTypes';

/** Proof that the graduate lived or studied in an institution. One of them is enough. */
export const GRADUATE_DOCUMENTS = ['INSTITUTION_CERTIFICATE', 'GUARDIANSHIP_DOCUMENT', 'SCHOOL_LEAVING_CERTIFICATE'] as const;
export type GraduateDocumentType = (typeof GRADUATE_DOCUMENTS)[number];
/** Same limit as MAX_DOCUMENTS in the service. */
export const MAX_DOCUMENTS = 10;

export interface GraduateAnswers {
  first_name: string;
  last_name: string;
  patronymic: string | null;
  birth_date: string;
  phone: string;
  city: string;
  institution_name: string;
  graduation_year: number;
}
export interface GraduateRegistration extends GraduateAnswers { email: string; password: string; personal_data_consent: boolean }

export interface GraduateDocument {
  id: string;
  document_type: GraduateDocumentType;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  uploaded_at: string;
}
export interface GraduateApplication extends Omit<GraduateAnswers, 'phone' | 'city'> {
  application_id: string;
  graduate_id: string;
  email: string;
  phone: string | null;
  city: string | null;
  status: MentorStatus;
  submitted_at: string | null;
  consent_given_at: string;
  reviewed_at: string | null;
  /** Comment on the last decision, for example why the application was rejected. */
  review_comment: string | null;
  documents: GraduateDocument[];
}

export class GraduateApi {
  constructor(private client: ApiClient) {}

  register(body: GraduateRegistration) {
    return this.client.request<{ application_id: string; email_sent: boolean }>('/graduates/register', { json: body, anonymous: true });
  }

  getMe() {
    return this.client.request<GraduateApplication>('/graduates/me');
  }

  /** Replaces the answers of a draft or a rejected application. */
  updateAnswers(answers: GraduateAnswers) {
    return this.client.request<GraduateApplication>('/graduates/me', { method: 'PUT', json: answers });
  }

  submit() {
    return this.client.request<GraduateApplication>('/graduates/me/submit', { method: 'POST' });
  }

  async listDocuments() {
    return (await this.getMe()).documents;
  }

  uploadDocument(type: GraduateDocumentType, file: File, onProgress: (sent: number) => void) {
    const form = new FormData();
    form.append('document_type', type);
    form.append('file', file);
    return this.client.request<GraduateDocument>('/graduates/me/documents', { form, onProgress });
  }

  deleteDocument(id: string) {
    return this.client.request<void>(`/graduates/me/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async getDocumentLink(id: string, disposition: 'inline' | 'attachment') {
    return (await this.client.request<{ url: string }>(`/graduates/me/documents/${encodeURIComponent(id)}/link?disposition=${disposition}`)).url;
  }
}

export function useGraduateApi() {
  const client = useMentorApi();
  return useMemo(() => new GraduateApi(client), [client]);
}

export function graduateErrorKey(error: unknown): MessageKey {
  return errorCode(error) === 'forbidden' ? 'graduate.notApplicant' : mentorErrorKey(error);
}
