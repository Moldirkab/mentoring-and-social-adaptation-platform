import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import type { UploadFn } from '../src/api/client';
import type { GraduateApplication, GraduateDocument } from '../src/api/graduateApi';
import { MentorApi, MentorApiProvider } from '../src/api/mentorApi';
import { isoDate } from '../src/components/children/childForm';
import { EMPTY_FORM, fromApplication, toAnswers, validateStep, type GraduateForm } from '../src/components/graduate/form';
import { I18nProvider } from '../src/i18n/I18nProvider';

const now = new Date();
const born = (years: number, days = 0) => isoDate(new Date(now.getFullYear() - years, now.getMonth(), now.getDate() + days));
const YEAR = now.getFullYear() - 2;
const VALID: GraduateForm = {
  ...EMPTY_FORM, lastName: 'Testov', firstName: 'Dias', birthDate: born(20), phone: '8 701 123 45 67', city: 'almaty',
  institution: 'Demo Orphanage', graduationYear: String(YEAR), email: 'dias@example.org', password: 'secret123', passwordRepeat: 'secret123', consent: true,
};
const ME: GraduateApplication = {
  application_id: 'a1', graduate_id: 'u1', email: 'dias@example.org', first_name: 'Dias', last_name: 'Testov', patronymic: null, birth_date: born(20),
  phone: '+77011234567', city: 'Almaty', institution_name: 'Demo Orphanage', graduation_year: YEAR, status: 'DRAFT', submitted_at: null,
  consent_given_at: '2026-12-01T10:00:00Z', reviewed_at: null, review_comment: null, documents: [],
};
const file = (id: string): GraduateDocument => ({ id, document_type: 'INSTITUTION_CERTIFICATE', original_filename: `${id}.pdf`, content_type: 'application/pdf', size_bytes: 4, uploaded_at: '2026-12-01T10:00:00Z' });
const WITH_FILE = { ...ME, documents: [file('page-1')] };
const PENDING: GraduateApplication = { ...WITH_FILE, status: 'PENDING', submitted_at: '2026-12-02T10:00:00Z' };
const REJECTED: GraduateApplication = { ...PENDING, status: 'REJECTED', review_comment: 'The scan is not readable.' };

type Reply = [status: number, body?: unknown];
async function open(replies: Record<string, Reply | (() => Reply)> = {}, { role = '', path = '/graduates' } = {}) {
  const all: typeof replies = {
    'POST /auth/login': [200, { access_token: `a.${btoa(JSON.stringify({ role: role || 'GRADUATE_CANDIDATE' }))}.b`, must_change_password: false }],
    'POST /graduates/register': [201, { application_id: 'a1', email_sent: true }],
    'GET /graduates/me': [200, ME],
    ...replies,
  };
  const fetchFn = vi.fn<typeof fetch>(async (url, init) => {
    const reply = all[`${init?.method} ${String(url).replace('/api/v1', '')}`];
    const [status, body] = typeof reply === 'function' ? reply() : reply;
    return new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status });
  });
  let uploaded = 1;
  const uploadFn = vi.fn<UploadFn>(async () => ({ status: 201, data: file(`page-${++uploaded}`) }));
  const api = new MentorApi('/api/v1', fetchFn, uploadFn);
  if (role) await api.signIn('dias@example.org', 'secret123');
  render(<I18nProvider initialLang="en"><MentorApiProvider value={api}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></MentorApiProvider></I18nProvider>);
  const sent = (method: string, url: string) => fetchFn.mock.calls.filter(([u, i]) => i?.method === method && String(u) === `/api/v1${url}`).map(([, i]) => i?.body && JSON.parse(String(i.body)));
  return { sent, uploadFn };
}

const heading = (name: RegExp) => screen.findByRole('heading', { level: 2, name });
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const certificate = () => screen.getByRole('heading', { name: /Certificate from the orphanage/ }).closest('li')!;

function fillAbout() {
  fill(/^Last name/, 'Testov');
  fill(/^First name/, ' Dias ');
  fill(/^Date of birth/, VALID.birthDate);
  fill(/^Phone/, VALID.phone);
  fill(/^City/, 'other');
  fill(/^City or town name/, 'Taraz');
  fill(/^Name of the institution/, 'Demo Orphanage');
  fill(/^Year you left it/, String(YEAR));
}
async function fillAccount() {
  await heading(/Step 2 of 4/);
  fill(/^Email/, 'dias@example.org');
  fill(/^Password/, 'secret123');
  fill(/^Repeat password/, 'secret123');
  fireEvent.click(screen.getByRole('checkbox'));
  click('Create account');
}

beforeEach(() => localStorage.clear());

describe('graduate form rules', () => {
  it.each([[born(18), undefined], [born(18, 1), 'validation.graduateYoung'], [born(24, 1), undefined], [born(24), 'validation.graduateAge']])('birth date %s gives %s', (birthDate, error) => {
    expect(validateStep(0, { ...VALID, birthDate }).birthDate).toBe(error);
  });

  it.each([[String(now.getFullYear()), true], [String(now.getFullYear() + 1), false], [VALID.birthDate.slice(0, 4), false], ['24', false], ['20x4', false]])('graduation year %s is allowed: %s', (graduationYear, ok) => {
    expect(!validateStep(0, { ...VALID, graduationYear }).graduationYear).toBe(ok);
  });

  it('restores a saved application without changing the answers', () => {
    for (const city of ['Almaty', 'Taraz']) {
      const { first_name, last_name, patronymic, birth_date, phone, institution_name, graduation_year } = ME;
      expect(toAnswers(fromApplication({ ...ME, city }))).toEqual({ first_name, last_name, patronymic, birth_date, phone, institution_name, graduation_year, city });
    }
  });
});

describe('graduate registration', () => {
  it('goes from the form to a submitted application', async () => {
    const { sent, uploadFn } = await open({ 'POST /graduates/me/submit': [200, PENDING] });
    click('Next');
    expect(screen.getAllByRole('alert')).toHaveLength(7);
    fillAbout();
    click('Next');
    await fillAccount();
    expect(await screen.findByText(/We sent a link to dias@example.org/)).toBeInTheDocument();
    expect(sent('POST', '/auth/login')).toEqual([]);
    click('I confirmed it, sign in');
    fill(/^Password/, 'secret123');
    fireEvent.submit(screen.getByLabelText(/^Password/).closest('form')!);
    await heading(/Step 3 of 4: Documents/);
    expect(sent('POST', '/graduates/register')).toEqual([{
      first_name: 'Dias', last_name: 'Testov', patronymic: null, birth_date: VALID.birthDate, phone: '+77011234567', city: 'Taraz',
      institution_name: 'Demo Orphanage', graduation_year: YEAR, email: 'dias@example.org', password: 'secret123', personal_data_consent: true,
    }]);

    click('Next');
    expect(screen.getByText('Upload at least one document to continue.')).toBeInTheDocument();
    for (const page of ['page-2.pdf', 'page-3.pdf']) {
      fireEvent.change(certificate().querySelector('input[type=file]')!, { target: { files: [new File(['fake'], page, { type: 'application/pdf' })] } });
      expect(await within(certificate()).findByRole('button', { name: `View: ${page}` })).toBeInTheDocument();
    }
    expect(uploadFn.mock.calls[0][2].get('document_type')).toBe('INSTITUTION_CERTIFICATE');
    expect(uploadFn).toHaveBeenCalledTimes(2);
    expect(sent('DELETE', '/graduates/me/documents/page-2')).toEqual([]);

    click('Next');
    await heading(/Step 4 of 4/);
    expect(screen.getByText('page-2.pdf, page-3.pdf')).toBeInTheDocument();
    click('Submit application');
    expect(screen.getByText('Confirm that everything is correct.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    click('Submit application');
    expect(await heading(/Application submitted/)).toBeInTheDocument();
    expect(screen.getByText('Under review')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove|Correct/ })).not.toBeInTheDocument();
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/Dias|secret123|dias@/);
  });

  it('explains that the email is already used', async () => {
    await open({ 'POST /graduates/register': [409] });
    fillAbout();
    click('Next');
    await fillAccount();
    expect(await screen.findByText(/account with this email already exists/)).toBeInTheDocument();
  });

  it('returns to the step with a field that the service rejected', async () => {
    await open({ 'POST /graduates/register': [422, { errors: [{ field: 'phone', message: 'x' }] }] });
    fillAbout();
    click('Next');
    await fillAccount();
    await heading(/Step 1 of 4/);
    expect(screen.getByText(/Enter a Kazakhstan number/)).toBeInTheDocument();
  });

  it('continues a draft after the general sign-in, and saves changes from the review', async () => {
    const { sent } = await open({ 'GET /graduates/me': [200, WITH_FILE], 'PUT /graduates/me': [200, { ...WITH_FILE, institution_name: 'New School' }] }, { role: 'GRADUATE_CANDIDATE', path: '/' });
    await heading(/Step 4 of 4/);
    click('Edit: About you');
    fill(/^Name of the institution/, 'New School');
    click('Save and return to review');
    await heading(/Step 4 of 4/);
    expect(screen.getByText('New School')).toBeInTheDocument();
    expect(sent('PUT', '/graduates/me')[0]).toMatchObject({ institution_name: 'New School', city: 'Almaty' });
  });

  it('does not offer more files than the service accepts', async () => {
    const documents = Array.from({ length: 10 }, (_, i) => file(`page-${i}`));
    await open({ 'GET /graduates/me': [200, { ...ME, documents }] }, { role: 'GRADUATE_CANDIDATE' });
    await heading(/Step 4 of 4/);
    click('Edit: Documents');
    expect(screen.getByText(/already has 10 files/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Choose a file|Add another file/ })).not.toBeInTheDocument();
  });

  it('keeps unsaved answers when the session ends', async () => {
    let expired = true;
    await open({ 'GET /graduates/me': [200, WITH_FILE], 'PUT /graduates/me': () => (expired ? [401] : [200, WITH_FILE]) }, { role: 'GRADUATE_CANDIDATE' });
    await heading(/Step 4 of 4/);
    click('Edit: About you');
    fill(/^First name/, 'Changed');
    click('Save and return to review');
    expect(await screen.findByText('Your session has ended. Sign in again to continue.')).toBeInTheDocument();
    expired = false;
    fill(/^Password/, 'secret123');
    fireEvent.submit(screen.getByLabelText(/^Password/).closest('form')!);
    expect(await screen.findByLabelText(/^First name/)).toHaveValue('Changed');
  });
});

describe('status of a graduate application', () => {
  it('shows the comment of a rejection and lets the graduate correct and resubmit', async () => {
    let current = REJECTED;
    const { sent } = await open({
      'GET /graduates/me': () => [200, current],
      'PUT /graduates/me': [200, REJECTED],
      'POST /graduates/me/submit': () => { current = PENDING; return [200, PENDING]; },
    }, { role: 'GRADUATE_CANDIDATE' });
    expect(await screen.findByText('The scan is not readable.')).toBeInTheDocument();
    click('Correct and resubmit');
    expect(screen.getByLabelText(/^First name/)).toHaveValue('Dias');
    click('Next');
    await heading(/Step 2 of 4/);
    expect(screen.queryByLabelText(/^Password/)).not.toBeInTheDocument();
    click('Next');
    await heading(/Step 3 of 4/);
    click('Next');
    fireEvent.click(screen.getByRole('checkbox'));
    click('Submit application');
    expect(await screen.findByText('Under review')).toBeInTheDocument();
    expect(sent('POST', '/graduates/me/submit')).toHaveLength(1);
  });

  it('welcomes an approved graduate', async () => {
    await open({ 'GET /graduates/me': [200, { ...PENDING, status: 'APPROVED' }] }, { role: 'MENTEE_GRADUATE', path: '/' });
    expect(await screen.findByText(/you are now a mentee/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Correct and resubmit' })).not.toBeInTheDocument();
  });

  it('refuses another role in the sign-in of the page', async () => {
    await open({ 'GET /graduates/me': [403] });
    click('Sign in to continue');
    fill(/^Email/, 'mentor@example.org');
    fill(/^Password/, 'secret123');
    fireEvent.submit(screen.getByLabelText(/^Password/).closest('form')!);
    expect(await screen.findByText('This account is not a graduate account.')).toBeInTheDocument();
  });

  it('sends users signed in with another role to their own page', async () => {
    const { sent } = await open({ 'GET /mentees': [200, []] }, { role: 'ORPHANAGE_STAFF' });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Children'));
    expect(sent('GET', '/graduates/me')).toEqual([]);
  });
});
