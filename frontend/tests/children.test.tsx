import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import type { Child, ChildSummary } from '../src/api/childApi';
import type { UploadFn } from '../src/api/client';
import { MentorApi, MentorApiProvider } from '../src/api/mentorApi';
import { isoDate } from '../src/components/children/childForm';
import { I18nProvider } from '../src/i18n/I18nProvider';

const CREATED = '2026-12-01T10:00:00Z';
const summary = (id: string, first: string, change: Partial<ChildSummary> = {}): ChildSummary => ({
  id, username: `${first.toLowerCase()}.demo`, first_name: first, last_name: 'Demo', patronymic: null, is_active: true, must_change_password: false, created_at: CREATED, ...change,
});
const ALIYA = summary('m1', 'Aliya');
const TIMUR = summary('m2', 'Timur', { must_change_password: true });
const profile = (child: ChildSummary): Child => ({
  ...child, email: null, birth_date: '2013-05-04', phone: '+77011234567',
  organisation: { id: 'o3', name: 'Demo Orphanage', type: 'ORPHANAGE', city: 'Taraz', created_at: CREATED },
  consent: { given_by: 'Demo Director', relationship_to_child: 'INSTITUTION_HEAD', given_on: '2026-11-20', reference_number: 'N-15', has_scan: true, recorded_at: CREATED },
});
const PASSWORD = { temporary_password: 'FakeTemp2345', expires_at: '2026-12-30T13:00:00Z' };
/** A birth date that gives exactly this age today, moved by some days. */
const born = (years: number, days = 0) => {
  const now = new Date();
  return isoDate(new Date(now.getFullYear() - years, now.getMonth(), now.getDate() + days));
};

type Reply = [status: number, body?: unknown];
async function open(replies: Record<string, Reply | (() => Reply)> = {}, { role = 'ORPHANAGE_STAFF', path = '/', register = [201, {}] as Reply } = {}) {
  const all: typeof replies = {
    'POST /auth/login': [200, { access_token: `a.${btoa(JSON.stringify({ role }))}.b`, must_change_password: false }],
    'GET /mentees': [200, [TIMUR, ALIYA]],
    ...replies,
  };
  const fetchFn = vi.fn<typeof fetch>(async (url, init) => {
    const reply = all[`${init?.method} ${String(url).replace('/api/v1', '')}`];
    const [status, body] = typeof reply === 'function' ? reply() : reply;
    return new Response(JSON.stringify(body ?? {}), { status });
  });
  const uploadFn = vi.fn<UploadFn>(async () => {
    if (!register[0]) throw new Error('No connection');
    return { status: register[0], data: register[1] };
  });
  const api = new MentorApi('/api/v1', fetchFn, uploadFn);
  await api.signIn('staff@example.org', 'secret123');
  render(<I18nProvider initialLang="en"><MentorApiProvider value={api}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></MentorApiProvider></I18nProvider>);
  const count = (method: string, url: string) => fetchFn.mock.calls.filter(([u, i]) => i?.method === method && String(u) === `/api/v1${url}`).length;
  return { count, uploadFn };
}

const dialog = () => within(screen.getByRole('dialog'));
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const fill = (label: RegExp, value: string) => fireEvent.change(dialog().getByLabelText(label), { target: { value } });
const row = (name: string) => within(screen.getByText(name).closest('tr')!);
const scan = (type = 'application/pdf', name = 'consent.pdf') => new File(['fake'], name, { type });
const addScan = (file: File) => fireEvent.change(dialog().getByLabelText('Scan of the consent'), { target: { files: [file] } });

async function openForm() {
  await screen.findByText('Demo Aliya');
  click('Register a child');
}
function fillForm() {
  fill(/^Last name/, ' Demo ');
  fill(/^First name/, 'Dana');
  fill(/^Date of birth/, born(12));
  fill(/^Username/, 'dana.demo');
  fill(/^Who gave the consent/, 'Demo Director');
  fill(/^Relationship/, 'INSTITUTION_HEAD');
  fill(/^Date of the consent/, isoDate());
  fill(/^Document number/, 'N-16');
  fireEvent.click(dialog().getByRole('checkbox'));
}
const submit = () => fireEvent.click(dialog().getByRole('button', { name: 'Register' }));

beforeEach(() => localStorage.clear());

describe('list of children', () => {
  it('is the first page of institution staff, with search and statuses', async () => {
    await open();
    await screen.findByText('Demo Aliya');
    expect(row('Demo Aliya').getByText('Active')).toBeInTheDocument();
    expect(row('Demo Timur').getByText('Must set password')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search by name or username'), { target: { value: 'TIMUR.' } });
    expect(screen.queryByText('Demo Aliya')).not.toBeInTheDocument();
  });

  it.each(['SYSTEM_ADMIN', 'NGO_COORDINATOR', 'MENTEE_MINOR', 'MENTOR'])('is closed for %s', async (role) => {
    const { count } = await open({}, { role, path: '/children' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Section not available');
    expect(count('GET', '/mentees')).toBe(0);
  });

  it('loads a profile only when it is opened', async () => {
    const { count } = await open({ 'GET /mentees/m1': [200, profile(ALIYA)] });
    await screen.findByText('Demo Aliya');
    expect(count('GET', '/mentees/m1')).toBe(0);
    click('View: Demo Aliya');
    expect(await screen.findByText('Demo Orphanage')).toBeInTheDocument();
    expect(dialog().getByText('Head of the institution')).toBeInTheDocument();
    expect(dialog().getByText(/May 4, 2013|4 May 2013/)).toBeInTheDocument();
    expect(count('GET', '/mentees/m1')).toBe(1);
  });

  it('suspends an account and gives a new password with the username', async () => {
    await open({
      'PATCH /mentees/m1': [200, { ...ALIYA, is_active: false }],
      'POST /mentees/m2/temporary-password': [200, PASSWORD],
    });
    await screen.findByText('Demo Aliya');
    click('Suspend: Demo Aliya');
    fireEvent.click(dialog().getByRole('button', { name: 'Suspend' }));
    await waitFor(() => expect(row('Demo Aliya').getByText('Suspended')).toBeInTheDocument());
    click('New password: Demo Timur');
    fireEvent.click(dialog().getByRole('button', { name: 'New password' }));
    expect(await screen.findByLabelText('Temporary password')).toHaveValue('FakeTemp2345');
    expect(dialog().getByText('timur.demo')).toBeInTheDocument();
  });
});

describe('registration of a child', () => {
  it('checks the form before sending it', async () => {
    const { uploadFn } = await open();
    await openForm();
    submit();
    for (const text of ['Choose an option from the list.', 'Add a scan of the consent or enter its number.', 'Confirm that you have checked the signed consent.']) {
      expect(dialog().getByText(text)).toBeInTheDocument();
    }
    fillForm();
    fill(/^Username/, 'дана');
    fill(/^Date of the consent/, born(0, 1));
    submit();
    expect(dialog().getAllByRole('alert').map((e) => e.textContent)).toEqual([
      'Use 3 to 30 Latin letters, digits, dots, dashes or underscores. Start with a letter.', 'The consent date cannot be in the future.',
    ]);
    expect(uploadFn).not.toHaveBeenCalled();
  });

  it.each([[born(10), true], [born(10, 1), false], [born(18, 1), true], [born(18), false]])('birth date %s is allowed: %s', async (date, allowed) => {
    await open();
    await openForm();
    fill(/^Date of birth/, date);
    submit();
    expect(!dialog().queryByText('The child must be from 10 to 17 years old.')).toBe(allowed);
  });

  it('sends the form with the scan and shows the password once', async () => {
    const dana = summary('m9', 'Dana', { must_change_password: true });
    const { uploadFn } = await open({}, { register: [201, { ...PASSWORD, mentee: profile(dana) }] });
    await openForm();
    fillForm();
    addScan(scan());
    expect(dialog().getByText(/consent\.pdf/)).toBeInTheDocument();
    submit();
    expect(await screen.findByLabelText('Temporary password')).toHaveValue('FakeTemp2345');
    expect(dialog().getByText('dana.demo')).toBeInTheDocument();
    const [url, , body] = uploadFn.mock.calls[0];
    expect(url).toBe('/api/v1/mentees');
    // Empty optional fields, the role and the institution are not sent.
    expect([...body.keys()].sort()).toEqual([
      'birth_date', 'consent_date', 'consent_given_by', 'consent_reference_number', 'consent_relationship', 'consent_scan', 'first_name', 'last_name', 'username',
    ]);
    expect(body.get('last_name')).toBe('Demo');
    fireEvent.keyDown(document, { key: 'Escape' });
    click('I have saved it');
    expect(row('Demo Dana').getByText('Must set password')).toBeInTheDocument();
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/FakeTemp2345|Dana/);
  });

  it('refuses a file of another type', async () => {
    await open();
    await openForm();
    addScan(scan('text/plain', 'consent.txt'));
    expect(dialog().getByText('Allowed formats: PDF, JPG or PNG.')).toBeInTheDocument();
    expect(dialog().queryByText(/consent\.txt/)).not.toBeInTheDocument();
  });

  it.each<[string, Reply, RegExp]>([
    ['a duplicate', [409], /already registered/],
    ['a field rejected by the service', [422, { errors: [{ field: 'phone', message: 'x' }] }], /Enter a Kazakhstan number/],
    ['a file rejected by the service', [415], /Allowed formats/],
    ['unavailable storage', [503], /document storage is not available/],
  ])('explains %s and keeps the answers', async (_, register, message) => {
    await open({}, { register });
    await openForm();
    fillForm();
    submit();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(dialog().getByLabelText(/^First name/)).toHaveValue('Dana');
  });

  it('loads the list again when the connection fails, because the child may be saved', async () => {
    const { count } = await open({}, { register: [0] });
    await openForm();
    fillForm();
    submit();
    expect(await screen.findByText(/may already be saved/)).toBeInTheDocument();
    await waitFor(() => expect(count('GET', '/mentees')).toBe(2));
    expect(dialog().getByLabelText(/^First name/)).toHaveValue('Dana');
  });
});
