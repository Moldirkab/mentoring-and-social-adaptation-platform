// Mentor application endpoints of the Identity & Vetting service.
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { MessageKey } from '../i18n/I18nProvider';
import { ApiClient, errorCode } from './client';
import type { DocumentType, MentorAnswers, MentorDocument, MentorMe, MentorRegistration, MentorRegistrationResult } from './mentorTypes';

export class MentorApi extends ApiClient {
  register(body: MentorRegistration) {
    return this.request<MentorRegistrationResult>('/mentors/register', { json: body, anonymous: true });
  }

  getMe() {
    return this.request<MentorMe>('/mentors/me');
  }

  /** Replaces the answers of a draft. */
  updateAnswers(answers: MentorAnswers) {
    return this.request<MentorMe>('/mentors/me', { method: 'PUT', json: answers });
  }

  /** Sends the draft to the coordinators. The backend checks that nothing is missing. */
  submit() {
    return this.request<MentorMe>('/mentors/me/submit', { method: 'POST' });
  }

  async listDocuments() {
    return (await this.getMe()).documents;
  }

  uploadDocument(type: DocumentType, file: File, onProgress: (sent: number) => void) {
    const body = new FormData();
    body.append('document_type', type);
    body.append('file', file);
    return this.request<MentorDocument>('/mentors/me/documents', { form: body, onProgress });
  }

  deleteDocument(id: string) {
    return this.request<void>(`/mentors/me/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  /** Temporary link to a private file, to show it in a tab or to download it. It expires after 5 minutes at most. */
  async getDocumentLink(id: string, disposition: 'inline' | 'attachment') {
    return (await this.request<{ url: string }>(`/mentors/me/documents/${encodeURIComponent(id)}/link?disposition=${disposition}`)).url;
  }
}

const MentorApiContext = createContext(new MentorApi());
export const MentorApiProvider = MentorApiContext.Provider;
export const useMentorApi = () => useContext(MentorApiContext);

/** The signed-in user, or null. Components are drawn again when it changes. */
export function useAuth() {
  const api = useMentorApi();
  return useSyncExternalStore(api.subscribe, api.getState);
}

export function mentorErrorKey(error: unknown): MessageKey {
  switch (errorCode(error)) {
    case 'invalid_credentials': return 'errors.invalidCredentials';
    case 'temporary_password_expired': return 'errors.temporaryPasswordExpired';
    case 'email_not_verified': return 'errors.emailNotVerified';
    case 'session_expired': return 'apply.sessionExpired';
    case 'forbidden': return 'apply.notApplicant';
    case 'not_found': return 'errors.notFound';
    case 'conflict': return 'apply.alreadySubmitted';
    case 'validation': return 'apply.checkFields';
    case 'file_too_large': return 'validation.fileSize';
    case 'file_type': return 'validation.fileType';
    case 'storage_unavailable': return 'documents.storageUnavailable';
    default: return 'apply.serverUnavailable';
  }
}
