// Children of the staff member's institution, from the Identity & Vetting service.
import { useMemo } from 'react';
import type { Organisation, TemporaryPassword } from './adminApi';
import type { ApiClient } from './client';
import { useMentorApi } from './mentorApi';

/** Who gave the consent. */
export const CONSENT_RELATIONSHIPS = ['INSTITUTION_HEAD', 'PARENT', 'GUARDIAN'] as const;
export type ConsentRelationship = (typeof CONSENT_RELATIONSHIPS)[number];

/** The list has only names and account data. */
export interface ChildSummary {
  id: string;
  username: string;
  first_name: string;
  last_name: string;
  patronymic: string | null;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
}
export interface Child extends ChildSummary {
  email: string | null;
  birth_date: string;
  phone: string | null;
  organisation: Organisation;
  consent: {
    given_by: string;
    relationship_to_child: ConsentRelationship;
    given_on: string;
    reference_number: string | null;
    has_scan: boolean;
    recorded_at: string;
  };
}

/** Text fields of the registration form. The service sets the role and the institution itself. */
export interface NewChild {
  last_name: string;
  first_name: string;
  patronymic: string;
  birth_date: string;
  username: string;
  email: string;
  phone: string;
  consent_given_by: string;
  consent_relationship: ConsentRelationship | '';
  consent_date: string;
  consent_reference_number: string;
}

export class ChildApi {
  constructor(private client: ApiClient) {}

  list() {
    return this.client.request<ChildSummary[]>('/mentees');
  }

  /** The service records in its audit log that the profile was opened. */
  get(id: string) {
    return this.client.request<Child>(`/mentees/${encodeURIComponent(id)}`);
  }

  register(child: NewChild, scan: File | null) {
    const form = new FormData();
    for (const [name, value] of Object.entries(child)) if (value.trim()) form.append(name, value.trim());
    if (scan) form.append('consent_scan', scan);
    return this.client.request<TemporaryPassword & { mentee: Child }>('/mentees', { form });
  }

  setActive(id: string, active: boolean) {
    return this.client.request<ChildSummary>(`/mentees/${encodeURIComponent(id)}`, { method: 'PATCH', json: { is_active: active } });
  }

  resetPassword(id: string) {
    return this.client.request<TemporaryPassword>(`/mentees/${encodeURIComponent(id)}/temporary-password`, { method: 'POST' });
  }

  /** Temporary link that downloads the scan of the consent. */
  async getConsentLink(id: string) {
    return (await this.client.request<{ url: string }>(`/mentees/${encodeURIComponent(id)}/consent/link?disposition=attachment`)).url;
  }
}

export function useChildApi() {
  const client = useMentorApi();
  return useMemo(() => new ChildApi(client), [client]);
}
