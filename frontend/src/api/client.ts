// Shared client of the Identity & Vetting service: requests, errors and the signed-in session.
// The browser calls the service directly, so it must allow the address of this page in CORS_ORIGINS.
import { ROLES, type Role } from './types';

const API_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/v1`;

export type ApiErrorCode =
  | 'unavailable' | 'invalid_credentials' | 'temporary_password_expired' | 'email_not_verified' | 'session_expired' | 'forbidden' | 'not_found' | 'conflict'
  | 'validation' | 'file_too_large' | 'file_type' | 'storage_unavailable';

export class ApiError extends Error {
  /** `fields` holds the names of the rejected backend fields for a 422 response. */
  constructor(public code: ApiErrorCode, public fields: string[] = []) {
    super(code);
  }
}

const CODES: Record<number, ApiErrorCode> = {
  401: 'session_expired', 403: 'forbidden', 404: 'not_found', 409: 'conflict',
  413: 'file_too_large', 415: 'file_type', 422: 'validation', 503: 'storage_unavailable',
};

export function errorCode(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unavailable';
}

export interface Session {
  /** Decides only what is shown. The service checks the role itself on every request. */
  role: Role | null;
  mustChangePassword: boolean;
}
export interface AuthState {
  session: Session | null;
  /** True after the service refused the token, so that the sign-in page can explain it. */
  expired: boolean;
}
export interface Invitation {
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
  organisation_name: string;
  expires_at: string;
}
const SIGNED_OUT: AuthState = { session: null, expired: false };

function roleFromToken(token: string): Role | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { role } = JSON.parse(atob(payload)) as { role?: string };
    return ROLES.find((r) => r === role) ?? null;
  } catch {
    return null;
  }
}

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

export class ApiClient {
  // Kept only in memory: closing or reloading the page signs the user out.
  private token: string | null = null;
  private state = SIGNED_OUT;
  private listeners = new Set<() => void>();

  constructor(private baseUrl = API_URL, private fetchFn: typeof fetch = (...args) => fetch(...args), private uploadFn: UploadFn = xhrUpload) {}

  // Arrow functions, because React calls them without the object.
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  private setState(state: AuthState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }

  signOut() {
    this.token = null;
    this.setState(SIGNED_OUT);
  }

  async signIn(login: string, password: string) {
    try {
      const reply = await this.request<{ access_token: string; must_change_password: boolean }>('/auth/login', { json: { email: login.trim(), password }, anonymous: true });
      this.token = reply.access_token;
      this.setState({ session: { role: roleFromToken(reply.access_token), mustChangePassword: reply.must_change_password }, expired: false });
    } catch (error) {
      const code = errorCode(error);
      if (code === 'session_expired' || code === 'validation') throw new ApiError('invalid_credentials');
      if (code === 'forbidden') throw new ApiError((error as ApiError).fields.includes('email') ? 'email_not_verified' : 'temporary_password_expired');
      throw error;
    }
  }

  /** The token goes in the body, not in the address, so that it does not appear in logs. */
  readInvitation(token: string) {
    return this.request<Invitation>('/auth/invitation', { json: { token }, anonymous: true });
  }

  async acceptInvitation(token: string, password: string) {
    await this.request<void>('/auth/invitation/accept', { json: { token, password }, anonymous: true });
  }

  /** Sends the link for confirming an email again. The answer is the same for every address. */
  async requestVerification(email: string) {
    await this.request<void>('/auth/verify-email/request', { json: { email: email.trim() }, anonymous: true });
  }

  async verifyEmail(token: string) {
    await this.request<void>('/auth/verify-email', { json: { token }, anonymous: true });
  }

  /** Sends a link for choosing a new password. The answer is the same for every address. */
  async requestPasswordReset(email: string) {
    await this.request<void>('/auth/password-reset/request', { json: { email: email.trim() }, anonymous: true });
  }

  async resetPassword(token: string, password: string) {
    await this.request<void>('/auth/password-reset', { json: { token, password }, anonymous: true });
  }

  async changePassword(current: string, next: string) {
    await this.request<void>('/auth/change-password', { json: { current_password: current, new_password: next } });
    if (this.state.session) this.setState({ session: { ...this.state.session, mustChangePassword: false }, expired: false });
  }

  async request<T>(path: string, options: { method?: string; json?: unknown; form?: FormData; onProgress?: (sent: number) => void; anonymous?: boolean } = {}): Promise<T> {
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
      throw new ApiError('unavailable');
    }
    if (status >= 200 && status < 300) return data as T;

    const code = CODES[status] ?? 'unavailable';
    if (code === 'session_expired' && !options.anonymous) {
      this.token = null;
      this.setState({ session: null, expired: true });
    }
    const errors = (data as { errors?: { field: string }[] } | null)?.errors ?? [];
    throw new ApiError(code, errors.map((e) => e.field.split('.')[0]));
  }
}
