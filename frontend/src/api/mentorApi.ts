// Client of the Identity & Vetting service. The browser calls it directly, so the service
// must allow the address of this page in CORS_ORIGINS.
import { createContext, useContext } from 'react';
import type { MessageKey } from '../i18n/I18nProvider';
import type { DocumentType, MentorAnswers, MentorDocument, MentorMe, MentorRegistration, MentorRegistrationResult } from './mentorTypes';

const API_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/v1`;

export type MentorApiErrorCode =
  | 'unavailable' | 'invalid_credentials' | 'session_expired' | 'forbidden' | 'not_found' | 'conflict'
  | 'validation' | 'file_too_large' | 'file_type' | 'storage_unavailable';

export class MentorApiError extends Error {
  /** `fields` holds the names of the rejected backend fields for a 422 response. */
  constructor(public code: MentorApiErrorCode, public fields: string[] = []) {
    super(code);
  }
}

const CODES: Record<number, MentorApiErrorCode> = {
  401: 'session_expired', 403: 'forbidden', 404: 'not_found', 409: 'conflict',
  413: 'file_too_large', 415: 'file_type', 422: 'validation', 503: 'storage_unavailable',
};

type Reply = { status: number; data: unknown };
/** Sends a file and reports the sent part, from 0 to 1. */
export type UploadFn = (url: string, headers: Record<string, string>, body: FormData, onProgress: (sent: number) => void) => Promise<Reply>;

/** fetch cannot report upload progress, so files are sent with XMLHttpRequest. */
const xhrUpload: UploadFn = (url, headers, body, onProgress) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  xhr.open('POST', url);
  for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
  xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
  xhr.onload = () => {
    try {
      resolve({ status: xhr.status, data: JSON.parse(xhr.responseText) });
    } catch (error) {
      reject(error);
    }
  };
  xhr.onerror = () => reject(new Error('Upload failed'));
  xhr.send(body);
});

export class MentorApi {
  // Kept only in memory: closing or reloading the page signs the applicant out.
  private token: string | null = null;

  constructor(private baseUrl = API_URL, private fetchFn: typeof fetch = (...args) => fetch(...args), private uploadFn: UploadFn = xhrUpload) {}

  get signedIn() {
    return this.token !== null;
  }

  signOut() {
    this.token = null;
  }

  register(body: MentorRegistration) {
    return this.request<MentorRegistrationResult>('/mentors/register', { json: body, anonymous: true });
  }

  async signIn(email: string, password: string) {
    try {
      const { access_token } = await this.request<{ access_token: string }>('/auth/login', { json: { email, password }, anonymous: true });
      this.token = access_token;
    } catch (error) {
      if (error instanceof MentorApiError && ['session_expired', 'validation'].includes(error.code)) {
        throw new MentorApiError('invalid_credentials');
      }
      throw error;
    }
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

  private async request<T>(path: string, options: { method?: string; json?: unknown; form?: FormData; onProgress?: (sent: number) => void; anonymous?: boolean } = {}): Promise<T> {
    const headers: Record<string, string> = {};
    if (options.json !== undefined) headers['Content-Type'] = 'application/json';
    if (!options.anonymous && this.token) headers.Authorization = `Bearer ${this.token}`;
    const body = options.json === undefined ? undefined : JSON.stringify(options.json);

    let status: number;
    let data: unknown;
    try {
      if (options.form) {
        ({ status, data } = await this.uploadFn(this.baseUrl + path, headers, options.form, options.onProgress ?? (() => {})));
      } else {
        const response = await this.fetchFn(this.baseUrl + path, { method: options.method ?? (body === undefined ? 'GET' : 'POST'), headers, body });
        status = response.status;
        data = status === 204 ? undefined : await response.json();
      }
    } catch {
      // No connection, or an answer that is not from the service (for example an error page).
      throw new MentorApiError('unavailable');
    }
    if (status >= 200 && status < 300) return data as T;

    const code = CODES[status] ?? 'unavailable';
    if (code === 'session_expired') this.token = null;
    const errors = (data as { errors?: { field: string }[] } | null)?.errors ?? [];
    throw new MentorApiError(code, errors.map((e) => e.field.split('.')[0]));
  }
}

const MentorApiContext = createContext(new MentorApi());
export const MentorApiProvider = MentorApiContext.Provider;
export const useMentorApi = () => useContext(MentorApiContext);

export function mentorErrorCode(error: unknown): MentorApiErrorCode {
  return error instanceof MentorApiError ? error.code : 'unavailable';
}

export function mentorErrorKey(error: unknown): MessageKey {
  switch (mentorErrorCode(error)) {
    case 'invalid_credentials': return 'errors.invalidCredentials';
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
