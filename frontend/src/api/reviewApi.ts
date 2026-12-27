// Coordinator endpoints of the Identity & Vetting service: applications of mentors and graduates.
import { useMemo } from 'react';
import type { ApiClient } from './client';
import type { GraduateApplication } from './graduateApi';
import { useMentorApi } from './mentorApi';
import type { MentorMe, MentorStatus } from './mentorTypes';

/** Kinds of applications, as they are named in the addresses of the pages. */
export const APPLICANT_KINDS = ['mentors', 'graduates'] as const;
export type ApplicantKind = (typeof APPLICANT_KINDS)[number];

export interface ApplicationSummary {
  application_id: string;
  first_name: string;
  last_name: string;
  city: string | null;
  status: MentorStatus;
  submitted_at: string | null;
  /** Only for graduates. */
  institution_name?: string;
}
export type Application = MentorMe | GraduateApplication;
export type Decision = 'APPROVED' | 'REJECTED';

const base = (kind: ApplicantKind) => `/coordinator/${kind === 'mentors' ? 'mentor' : 'graduate'}-applications`;
const one = (kind: ApplicantKind, id: string) => `${base(kind)}/${encodeURIComponent(id)}`;

export class ReviewApi {
  constructor(private client: ApiClient) {}

  /** Submitted applications, the longest waiting first. */
  list(kind: ApplicantKind) {
    return this.client.request<ApplicationSummary[]>(base(kind));
  }

  get(kind: ApplicantKind, id: string) {
    return this.client.request<Application>(one(kind, id));
  }

  decide(kind: ApplicantKind, id: string, decision: Decision, comment: string | null) {
    return this.client.request<Application>(`${one(kind, id)}/decision`, { json: { decision, comment } });
  }

  async getDocumentLink(kind: ApplicantKind, id: string, documentId: string, disposition: 'inline' | 'attachment') {
    return (await this.client.request<{ url: string }>(`${one(kind, id)}/documents/${encodeURIComponent(documentId)}/link?disposition=${disposition}`)).url;
  }
}

export function useReviewApi() {
  const client = useMentorApi();
  return useMemo(() => new ReviewApi(client), [client]);
}
