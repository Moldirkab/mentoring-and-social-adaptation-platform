// Administrator endpoints of the Identity & Vetting service.
import { useMemo } from 'react';
import type { MessageKey } from '../i18n/I18nProvider';
import { errorCode, type ApiClient } from './client';
import { mentorErrorKey, useMentorApi } from './mentorApi';

export const ORGANISATION_TYPES = ['NGO', 'ORPHANAGE', 'BOARDING_SCHOOL'] as const;
export type OrganisationType = (typeof ORGANISATION_TYPES)[number];

export interface NewOrganisation { type: OrganisationType; name: string; city: string }
export interface Organisation extends NewOrganisation { id: string; created_at: string }

export type AccountKind = 'coordinators' | 'staff';
const ACCOUNT_PATHS: Record<AccountKind, string> = { coordinators: '/admin/coordinators', staff: '/admin/orphanage-staff' };

export interface NewAccount {
  organisation_id: string;
  last_name: string;
  first_name: string;
  patronymic: string | null;
  email: string;
}
/** A coordinator, or a staff member of an orphanage or boarding school. */
export interface Account {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  patronymic: string | null;
  organisation: Organisation;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
}
/** The link itself is only in the email. `email_sent` is false if the mail server did not accept it. */
export interface InvitationSent { email_sent: boolean; expires_at: string }
/** The service returns the password only once. */
export interface TemporaryPassword { temporary_password: string; expires_at: string }

export class AdminApi {
  constructor(private client: ApiClient) {}

  listOrganisations() {
    return this.client.request<Organisation[]>('/admin/organisations');
  }

  createOrganisation(body: NewOrganisation) {
    return this.client.request<Organisation>('/admin/organisations', { json: body });
  }

  listAccounts(kind: AccountKind) {
    return this.client.request<Account[]>(ACCOUNT_PATHS[kind]);
  }

  async createAccount(kind: AccountKind, body: NewAccount): Promise<InvitationSent & { account: Account }> {
    const { coordinator, staff, ...invitation } = await this.client.request<InvitationSent & { coordinator?: Account; staff?: Account }>(ACCOUNT_PATHS[kind], { json: body });
    return { ...invitation, account: (coordinator ?? staff)! };
  }

  setAccountActive(kind: AccountKind, id: string, active: boolean) {
    return this.client.request<Account>(`${ACCOUNT_PATHS[kind]}/${encodeURIComponent(id)}`, { method: 'PATCH', json: { is_active: active } });
  }

  inviteAgain(kind: AccountKind, id: string) {
    return this.client.request<InvitationSent>(`${ACCOUNT_PATHS[kind]}/${encodeURIComponent(id)}/invitation`, { method: 'POST' });
  }
}

export function useAdminApi() {
  const client = useMentorApi();
  return useMemo(() => new AdminApi(client), [client]);
}

export function adminErrorKey(error: unknown): MessageKey {
  switch (errorCode(error)) {
    case 'unavailable': return 'errors.unavailable';
    case 'forbidden': return 'notFound.forbiddenText';
    default: return mentorErrorKey(error);
  }
}

export const fullName = (c: Pick<Account, 'last_name' | 'first_name' | 'patronymic'>) =>
  [c.last_name, c.first_name, c.patronymic].filter(Boolean).join(' ');
