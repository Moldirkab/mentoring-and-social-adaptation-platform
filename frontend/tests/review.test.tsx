import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import type { GraduateApplication } from '../src/api/graduateApi';
import { MentorApi, MentorApiProvider } from '../src/api/mentorApi';
import type { MentorMe } from '../src/api/mentorTypes';
import type { ApplicationSummary } from '../src/api/reviewApi';
import { I18nProvider } from '../src/i18n/I18nProvider';

const SENT = '2026-12-02T10:00:00Z';
const summary = (id: string, first_name: string, change: Partial<ApplicationSummary> = {}): ApplicationSummary => ({ application_id: id, first_name, last_name: 'Demo', city: 'Almaty', status: 'PENDING', submitted_at: SENT, ...change });
const MENTORS = [summary('m1', 'Aru'), summary('m2', 'Timur', { city: 'Taraz' }), summary('m3', 'Saule', { status: 'APPROVED' })];
const GRADUATES = [summary('g1', 'Dias', { institution_name: 'Demo Orphanage' })];
const file = (id: string, document_type: string) => ({ id, document_type, original_filename: `${id}.pdf`, content_type: 'application/pdf', size_bytes: 4, uploaded_at: SENT });
const MENTOR: MentorMe = {
  user_id: 'u1', email: 'aru@example.org', role: 'MENTOR_CANDIDATE', first_name: 'Aru', last_name: 'Demo', patronymic: null, birth_date: '1990-05-17',
  phone: '+77011234567', city: 'Almaty', is_citizen_kz: true, is_permanent_resident: true, marital_status: 'MARRIED', separated_from_spouse: true,
  motivation: 'I want to help young people.', experience: null, education_and_skills: null, interests: ['it'], meeting_format: 'BOTH', availability: 'Mon evening',
  application_id: 'm1', status: 'PENDING', submitted_at: SENT, consent_given_at: SENT, reviewed_at: null, review_comment: null,
  documents: [{ ...file('id-card', 'ID_DOCUMENT'), document_type: 'ID_DOCUMENT', owner: 'APPLICANT' }], missing_documents: [],
};
const GRADUATE: GraduateApplication = {
  application_id: 'g1', graduate_id: 'u2', email: 'dias@example.org', first_name: 'Dias', last_name: 'Demo', patronymic: null, birth_date: '2006-05-04', phone: '+77011234567',
  city: 'Almaty', institution_name: 'Demo Orphanage', graduation_year: 2024, status: 'PENDING', submitted_at: SENT, consent_given_at: SENT, reviewed_at: null, review_comment: null,
  documents: ['page-1', 'page-2'].map((id) => ({ ...file(id, 'INSTITUTION_CERTIFICATE'), document_type: 'INSTITUTION_CERTIFICATE' })),
};

type Reply = [status: number, body?: unknown];
async function open(path: string, replies: Record<string, Reply | (() => Reply)> = {}, role = 'NGO_COORDINATOR') {
  const all: typeof replies = {
    'POST /auth/login': [200, { access_token: `a.${btoa(JSON.stringify({ role }))}.b`, must_change_password: false }],
    'GET /coordinator/mentor-applications': [200, MENTORS],
    'GET /coordinator/graduate-applications': [200, GRADUATES],
    'GET /coordinator/mentor-applications/m1': [200, MENTOR],
    'GET /coordinator/graduate-applications/g1': [200, GRADUATE],
    ...replies,
  };
  const fetchFn = vi.fn<typeof fetch>(async (url, init) => {
    const reply = all[`${init?.method} ${String(url).replace('/api/v1', '')}`];
    const [status, body] = typeof reply === 'function' ? reply() : reply;
    return new Response(JSON.stringify(body ?? {}), { status });
  });
  const api = new MentorApi('/api/v1', fetchFn);
  await api.signIn('coordinator@example.org', 'secret123');
  render(<I18nProvider initialLang="en"><MentorApiProvider value={api}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></MentorApiProvider></I18nProvider>);
  return (method: string, url: string) => fetchFn.mock.calls.filter(([u, i]) => i?.method === method && String(u) === `/api/v1${url}`).map(([, i]) => i?.body && JSON.parse(String(i.body)));
}

const MENTOR_DECISION = '/coordinator/mentor-applications/m1/decision';
const GRADUATE_DECISION = '/coordinator/graduate-applications/g1/decision';
const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const dialog = () => within(screen.getByRole('dialog'));
const comment = (text: string) => fireEvent.change(dialog().getByRole('textbox'), { target: { value: text } });
const confirm = (name: string) => fireEvent.click(dialog().getByRole('button', { name }));
const names = () => screen.getAllByRole('row').slice(1).map((r) => r.querySelector('strong')!.textContent);

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('list of applications', () => {
  it('is the first page of a coordinator and shows applications waiting for a decision', async () => {
    await open('/');
    await screen.findByText('Demo Aru');
    expect(names()).toEqual(['Demo Aru', 'Demo Timur']);
    fireEvent.click(screen.getByRole('tab', { name: 'Graduates 1' }));
    expect(names()).toEqual(['Demo Dias']);
    expect(screen.getByText('Demo Orphanage')).toBeInTheDocument();
  });

  it('filters by status and city, and keeps the filters after opening an application', async () => {
    await open('/applications?status=ALL');
    await screen.findByText('Demo Aru');
    expect(names()).toHaveLength(3);
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Almaty' } });
    expect(names()).toEqual(['Demo Aru', 'Demo Saule']);
    fireEvent.click(screen.getByRole('link', { name: 'Open: Demo Aru' }));
    await title('Demo Aru');
    fireEvent.click(screen.getByRole('link', { name: /Back to applications/ }));
    await screen.findByText('Demo Saule');
    expect(names()).toEqual(['Demo Aru', 'Demo Saule']);
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'REJECTED' } });
    expect(screen.getByText(/no applications that match/)).toBeInTheDocument();
  });

  it('can be loaded again after a failure', async () => {
    let status = 500;
    await open('/applications', { 'GET /coordinator/graduate-applications': () => [status, GRADUATES] });
    await screen.findByRole('alert');
    status = 200;
    click('Try again');
    expect(await screen.findByText('Demo Aru')).toBeInTheDocument();
  });

  it.each(['SYSTEM_ADMIN', 'ORPHANAGE_STAFF', 'MENTOR_CANDIDATE', 'GRADUATE_CANDIDATE'])('is closed for %s', async (role) => {
    for (const path of ['/applications', '/applications/mentors/m1']) {
      const sent = await open(path, {}, role);
      expect((await screen.findAllByText('Section not available')).length).toBeGreaterThan(0);
      expect(sent('GET', '/coordinator/mentor-applications')).toEqual([]);
      expect(sent('GET', '/coordinator/mentor-applications/m1')).toEqual([]);
    }
  });
});

describe('decision on a mentor', () => {
  it('shows the answers and approves with a comment', async () => {
    const sent = await open('/applications/mentors/m1', { [`POST ${MENTOR_DECISION}`]: [200, { ...MENTOR, status: 'APPROVED', reviewed_at: SENT, review_comment: 'Welcome' }] });
    await title('Demo Aru');
    for (const text of [MENTOR.motivation, 'Married, living apart', '+77011234567']) expect(screen.getByText(text)).toBeInTheDocument();
    click('Approve');
    confirm('Approve');
    expect(dialog().getByRole('alert')).toHaveTextContent('Write a comment on the decision.');
    comment('  Welcome ');
    confirm('Approve');
    expect(await screen.findByText(/the account is active/)).toBeInTheDocument();
    expect(sent('POST', MENTOR_DECISION)).toEqual([{ decision: 'APPROVED', comment: 'Welcome' }]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('shows the decision of another coordinator who was faster', async () => {
    let current = MENTOR;
    await open('/applications/mentors/m1', {
      'GET /coordinator/mentor-applications/m1': () => [200, current],
      [`POST ${MENTOR_DECISION}`]: () => { current = { ...MENTOR, status: 'REJECTED', review_comment: 'Old certificate' }; return [409]; },
    });
    await title('Demo Aru');
    click('Approve');
    comment('Fine');
    confirm('Approve');
    expect(await screen.findByText(/Another coordinator has already decided/)).toBeInTheDocument();
    expect(screen.getByText('Old certificate')).toBeInTheDocument();
  });

  it('keeps the comment when the service does not answer', async () => {
    await open('/applications/mentors/m1', { [`POST ${MENTOR_DECISION}`]: [500] });
    await title('Demo Aru');
    click('Reject');
    comment('Old certificate');
    confirm('Reject');
    expect(await dialog().findByRole('alert')).toHaveTextContent('The service is not available');
    expect(dialog().getByRole('textbox')).toHaveValue('Old certificate');
  });

  it('does not offer to approve an application without required documents', async () => {
    await open('/applications/mentors/m1', { 'GET /coordinator/mentor-applications/m1': [200, { ...MENTOR, missing_documents: ['INCOME_CERTIFICATE'] }] });
    await title('Demo Aru');
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled();
    expect(screen.getByText('Missing')).toBeInTheDocument();
  });
});

describe('decision on a graduate', () => {
  it('needs a reason only for a rejection', async () => {
    const sent = await open('/applications/graduates/g1', { [`POST ${GRADUATE_DECISION}`]: [200, { ...GRADUATE, status: 'APPROVED', reviewed_at: SENT }] });
    await title('Demo Dias');
    click('Reject');
    confirm('Reject');
    expect(dialog().getByRole('alert')).toHaveTextContent('Explain why the application is rejected.');
    confirm('Cancel');
    click('Approve');
    expect(dialog().getByText(/mentee of your organisation/)).toBeInTheDocument();
    confirm('Approve');
    expect(await screen.findByText('Approved')).toBeInTheDocument();
    expect(sent('POST', GRADUATE_DECISION)).toEqual([{ decision: 'APPROVED', comment: null }]);
  });

  it('explains that the graduate has joined another NGO', async () => {
    let gone = false;
    await open('/applications/graduates/g1', {
      'GET /coordinator/graduate-applications/g1': () => (gone ? [404] : [200, GRADUATE]),
      [`POST ${GRADUATE_DECISION}`]: () => { gone = true; return [404]; },
    });
    await title('Demo Dias');
    click('Approve');
    confirm('Approve');
    expect(await screen.findByText(/Another coordinator has already decided/)).toBeInTheDocument();
    expect(screen.queryByText('Demo Orphanage')).not.toBeInTheDocument();
  });

  it('opens a document in a new tab with a temporary link', async () => {
    const tab = { opener: {}, location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    await open('/applications/graduates/g1', { 'GET /coordinator/graduate-applications/g1/documents/page-2/link?disposition=inline': [200, { url: 'https://storage.example/page-2' }] });
    await title('Demo Dias');
    expect(screen.queryByRole('button', { name: /^(Remove|Replace|Add another file)/ })).not.toBeInTheDocument();
    click('View: page-2.pdf');
    await waitFor(() => expect(tab.location.href).toBe('https://storage.example/page-2'));
    expect(tab.opener).toBeNull();
  });

  it('shows the page for an unknown address', async () => {
    await open('/applications/children/x');
    await title('There is no such planet');
  });
});
