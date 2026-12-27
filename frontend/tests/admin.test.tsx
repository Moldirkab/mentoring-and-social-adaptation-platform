import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import type { Account, Organisation } from '../src/api/adminApi';
import { MentorApi, MentorApiProvider } from '../src/api/mentorApi';
import { I18nProvider } from '../src/i18n/I18nProvider';

const CREATED = '2026-12-01T10:00:00Z';
const NGO: Organisation = { id: 'o1', name: 'Demo NGO Almaty', type: 'NGO', city: 'Almaty', created_at: CREATED };
const EMPTY_NGO: Organisation = { id: 'o2', name: 'Demo NGO Astana', type: 'NGO', city: 'Astana', created_at: CREATED };
const ORPHANAGE: Organisation = { id: 'o3', name: 'Demo Orphanage', type: 'ORPHANAGE', city: 'Taraz', created_at: CREATED };
const person = (id: string, first: string, change: Partial<Account> = {}): Account => ({
  id, email: `${first.toLowerCase()}@example.org`, first_name: first, last_name: 'Demo', patronymic: null, organisation: NGO, is_active: true, must_change_password: false, created_at: CREATED, ...change,
});
const AIGERIM = person('c1', 'Aigerim');
const NURLAN = person('c2', 'Nurlan', { must_change_password: true });
const SAULE = person('s1', 'Saule', { organisation: ORPHANAGE });
const SENT = { email_sent: true, expires_at: '2026-12-30T13:00:00Z' };
const NOT_SENT = { ...SENT, email_sent: false };

type Reply = [status: number, body?: unknown];
async function open(path: string, replies: Record<string, Reply | (() => Reply)> = {}, role = 'SYSTEM_ADMIN') {
  const all: typeof replies = {
    'POST /auth/login': [200, { access_token: `a.${btoa(JSON.stringify({ role }))}.b`, must_change_password: false }],
    'GET /admin/organisations': [200, [ORPHANAGE, EMPTY_NGO, NGO]],
    'GET /admin/coordinators': [200, [NURLAN, AIGERIM]],
    'GET /admin/orphanage-staff': [200, [SAULE]],
    ...replies,
  };
  const fetchFn = vi.fn<typeof fetch>(async (url, init) => {
    const reply = all[`${init?.method} ${String(url).replace('/api/v1', '')}`];
    const [status, body] = typeof reply === 'function' ? reply() : reply;
    return new Response(JSON.stringify(body ?? {}), { status });
  });
  const api = new MentorApi('/api/v1', fetchFn);
  await api.signIn('admin@example.org', 'secret123');
  render(<I18nProvider initialLang="en"><MentorApiProvider value={api}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></MentorApiProvider></I18nProvider>);
  return (method: string, url: string) => fetchFn.mock.calls.filter(([u, i]) => i?.method === method && String(u) === `/api/v1${url}`).map(([, i]) => i?.body && JSON.parse(String(i.body)));
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const fill = (label: RegExp, value: string) => fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(label), { target: { value } });
const inDialog = () => within(screen.getByRole('dialog'));
const row = (name: string) => within(screen.getByText(name).closest('tr')!);
const names = () => screen.getAllByRole('row').slice(1).map((r) => r.querySelector('strong')!.textContent);

beforeEach(() => localStorage.clear());

describe('organisations', () => {
  it('is the first page of the administrator and lists organisations with their coordinators', async () => {
    await open('/');
    await screen.findByText(NGO.name);
    expect(names()).toEqual(['Demo NGO Almaty', 'Demo NGO Astana', 'Demo Orphanage']);
    expect(row(NGO.name).getByRole('link')).toHaveTextContent('2');
    expect(row(EMPTY_NGO.name).getByText('None')).toBeInTheDocument();
    expect(row(ORPHANAGE.name).getByRole('link')).toHaveAttribute('href', '/admin/staff?organisation=o3');
    expect(screen.getByRole('link', { name: 'Organisations' })).toHaveAttribute('aria-current', 'page');
  });

  it('filters by type and searches by the translated city', async () => {
    await open('/admin/organisations');
    fireEvent.click(await screen.findByRole('tab', { name: 'NGOs 2' }));
    expect(names()).toEqual(['Demo NGO Almaty', 'Demo NGO Astana']);
    fireEvent.change(screen.getByLabelText('Search by name or city'), { target: { value: ' astana ' } });
    expect(names()).toEqual(['Demo NGO Astana']);
    fireEvent.change(screen.getByLabelText('Search by name or city'), { target: { value: 'zzz' } });
    expect(screen.getByText(/Nothing was found/)).toBeInTheDocument();
  });

  it('adds an NGO and offers to add its first coordinator', async () => {
    const added: Organisation = { ...NGO, id: 'o9', name: 'New NGO', city: 'Taraz' };
    const sent = await open('/admin/organisations', {
      'POST /admin/organisations': [201, added],
      'POST /admin/coordinators': [201, { ...SENT, coordinator: person('c9', 'Dana', { organisation: added, must_change_password: true }) }],
    });
    await screen.findByText(NGO.name);
    click('Add organisation');
    click('Save');
    expect(inDialog().getAllByRole('alert')).toHaveLength(3);
    fireEvent.click(inDialog().getByLabelText('NGO'));
    fill(/^Name/, ' New NGO ');
    fill(/^City/, 'other');
    fill(/^City or town name/, 'Taraz');
    click('Save');
    expect(await screen.findByText('"New NGO" has been added.')).toBeInTheDocument();
    expect(sent('POST', '/admin/organisations')).toEqual([{ type: 'NGO', name: 'New NGO', city: 'Taraz' }]);

    click('Add the first coordinator');
    expect(inDialog().getByLabelText(/^NGO/)).toHaveValue('o9');
    fill(/^Last name/, 'Demo');
    fill(/^First name/, 'Dana');
    fill(/^Email/, 'dana@example.org');
    click('Create and invite');
    await screen.findByRole('dialog', { name: 'Invitation sent' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(row('New NGO').getByRole('link')).toHaveTextContent('1');
    expect(screen.queryByRole('button', { name: 'Add the first coordinator' })).not.toBeInTheDocument();
  });

  it('explains that the name is already used', async () => {
    await open('/admin/organisations', { 'POST /admin/organisations': [409] });
    await screen.findByText(NGO.name);
    click('Add organisation');
    fireEvent.click(inDialog().getByLabelText('Orphanage'));
    fill(/^Name/, NGO.name);
    fill(/^City/, 'almaty');
    click('Save');
    expect(await screen.findByText('An organisation with this name already exists.')).toBeInTheDocument();
  });
});

describe('coordinators', () => {
  it('shows statuses and filters by the NGO from the link', async () => {
    const other = person('c3', 'Saule', { organisation: EMPTY_NGO, is_active: false });
    await open('/admin/coordinators?organisation=o1', { 'GET /admin/coordinators': [200, [NURLAN, AIGERIM, other]] });
    await screen.findByText('Demo Aigerim');
    expect(names()).toEqual(['Demo Aigerim', 'Demo Nurlan']);
    fireEvent.change(screen.getByLabelText('NGO'), { target: { value: '' } });
    expect(row('Demo Aigerim').getByText('Active')).toBeInTheDocument();
    expect(row('Demo Nurlan').getByText('Must set password')).toBeInTheDocument();
    expect(row('Demo Saule').getByText('Suspended')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search by name or email'), { target: { value: 'NURLAN@' } });
    expect(names()).toEqual(['Demo Nurlan']);
  });

  it('creates an account and says that the invitation was sent', async () => {
    const dana = person('c9', 'Dana', { must_change_password: true });
    const sent = await open('/admin/coordinators', { 'POST /admin/coordinators': [201, { ...SENT, coordinator: dana }] });
    await screen.findByText('Demo Aigerim');
    click('Add coordinator');
    expect(screen.queryByRole('option', { name: ORPHANAGE.name })).not.toBeInTheDocument();
    fill(/^Email/, 'not-an-email');
    click('Create and invite');
    expect(inDialog().getAllByRole('alert')).toHaveLength(4);
    fill(/^NGO/, 'o1');
    fill(/^Last name/, 'Demo');
    fill(/^First name/, 'Dana');
    fill(/^Email/, ' dana@example.org ');
    click('Create and invite');
    await screen.findByRole('dialog', { name: 'Invitation sent' });
    expect(inDialog().getByText(/sent to dana@example\.org/)).toBeInTheDocument();
    expect(sent('POST', '/admin/coordinators')).toEqual([{ organisation_id: 'o1', last_name: 'Demo', first_name: 'Dana', patronymic: null, email: 'dana@example.org' }]);

    fireEvent.click(inDialog().getAllByRole('button', { name: 'Close' })[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(row('Demo Dana').getByText('Must set password')).toBeInTheDocument();
  });

  it('explains that the email is already used', async () => {
    await open('/admin/coordinators?organisation=o1', { 'POST /admin/coordinators': [409] });
    await screen.findByText('Demo Aigerim');
    click('Add coordinator');
    fill(/^Last name/, 'Demo');
    fill(/^First name/, 'Aigerim');
    fill(/^Email/, AIGERIM.email);
    click('Create and invite');
    expect(await screen.findByText('This email is already registered.')).toBeInTheDocument();
  });

  it('suspends and reactivates after a confirmation', async () => {
    let active = true;
    const sent = await open('/admin/coordinators', { 'PATCH /admin/coordinators/c1': () => { active = !active; return [200, { ...AIGERIM, is_active: active }]; } });
    await screen.findByText('Demo Aigerim');
    click('Suspend: Demo Aigerim');
    expect(sent('PATCH', '/admin/coordinators/c1')).toEqual([]);
    fireEvent.click(inDialog().getByRole('button', { name: 'Suspend' }));
    await waitFor(() => expect(row('Demo Aigerim').getByText('Suspended')).toBeInTheDocument());
    click('Reactivate: Demo Aigerim');
    fireEvent.click(inDialog().getByRole('button', { name: 'Reactivate' }));
    await waitFor(() => expect(row('Demo Aigerim').getByText('Active')).toBeInTheDocument());
    expect(sent('PATCH', '/admin/coordinators/c1')).toEqual([{ is_active: false }, { is_active: true }]);
  });

  it('sends a new invitation, and keeps the question open when it fails', async () => {
    const replies: Reply[] = [[500], [200, NOT_SENT], [200, SENT]];
    const sent = await open('/admin/coordinators', { 'POST /admin/coordinators/c1/invitation': () => replies.shift()! });
    await screen.findByText('Demo Aigerim');
    click('New invitation: Demo Aigerim');
    expect(sent('POST', '/admin/coordinators/c1/invitation')).toEqual([]);
    fireEvent.click(inDialog().getByRole('button', { name: 'New invitation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The service is not available');
    fireEvent.click(inDialog().getByRole('button', { name: 'New invitation' }));
    expect(await screen.findByRole('dialog', { name: 'The email was not sent' })).toHaveTextContent('The account exists');
    fireEvent.keyDown(document, { key: 'Escape' });

    click('New invitation: Demo Aigerim');
    fireEvent.click(inDialog().getByRole('button', { name: 'New invitation' }));
    expect(await screen.findByRole('dialog', { name: 'Invitation sent' })).toHaveTextContent('aigerim@example.org');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(row('Demo Aigerim').getByText('Active')).toBeInTheDocument(); // the current password still works
  });

  it('asks for an NGO first when there is none', async () => {
    await open('/admin/coordinators', { 'GET /admin/organisations': [200, [ORPHANAGE]], 'GET /admin/coordinators': [200, []] });
    expect(await screen.findByText(/Add an NGO first/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add coordinator' })).not.toBeInTheDocument();
  });
});

describe('institution staff', () => {
  it('lists staff of institutions only, and filters by the institution from the link', async () => {
    const school: Organisation = { ...ORPHANAGE, id: 'o4', name: 'Demo Boarding School', type: 'BOARDING_SCHOOL' };
    await open('/admin/staff?organisation=o3', { 'GET /admin/organisations': [200, [NGO, school, ORPHANAGE]], 'GET /admin/orphanage-staff': [200, [SAULE, person('s2', 'Marat', { organisation: school, is_active: false })]] });
    await screen.findByText('Demo Saule');
    expect(names()).toEqual(['Demo Saule']);
    expect(screen.getByRole('link', { name: 'Staff' })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByLabelText('Institution')).getAllByRole('option').map((o) => o.textContent)).toEqual(['All institutions', 'Demo Boarding School', 'Demo Orphanage']);
    fireEvent.change(screen.getByLabelText('Institution'), { target: { value: '' } });
    expect(names()).toEqual(['Demo Marat', 'Demo Saule']);
    fireEvent.click(screen.getByRole('link', { name: 'Coordinators' }));
    expect(await screen.findByText('Demo Aigerim')).toBeInTheDocument();
    expect(screen.queryByText('Demo Saule')).not.toBeInTheDocument();
  });

  it('creates an account, invites again and suspends', async () => {
    const dana = person('s9', 'Dana', { organisation: ORPHANAGE, must_change_password: true });
    const sent = await open('/admin/staff', {
      'POST /admin/orphanage-staff': [201, { ...SENT, staff: dana }],
      'POST /admin/orphanage-staff/s9/invitation': [200, SENT],
      'PATCH /admin/orphanage-staff/s9': [200, { ...dana, is_active: false }],
    });
    await screen.findByText('Demo Saule');
    click('Add staff member');
    expect(inDialog().queryByRole('option', { name: NGO.name })).not.toBeInTheDocument();
    fill(/^Institution/, 'o3');
    fill(/^Last name/, 'Demo');
    fill(/^First name/, 'Dana');
    fill(/^Email/, 'dana@example.org');
    click('Create and invite');
    await screen.findByRole('dialog', { name: 'Invitation sent' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(sent('POST', '/admin/orphanage-staff')).toEqual([{ organisation_id: 'o3', last_name: 'Demo', first_name: 'Dana', patronymic: null, email: 'dana@example.org' }]);
    expect(row('Demo Dana').getByText('Must set password')).toBeInTheDocument();

    click('New invitation: Demo Dana');
    fireEvent.click(inDialog().getByRole('button', { name: 'New invitation' }));
    await screen.findByRole('dialog', { name: 'Invitation sent' });
    fireEvent.keyDown(document, { key: 'Escape' });
    click('Suspend: Demo Dana');
    fireEvent.click(inDialog().getByRole('button', { name: 'Suspend' }));
    await waitFor(() => expect(row('Demo Dana').getByText('Suspended')).toBeInTheDocument());
    expect(sent('POST', '/admin/orphanage-staff/s9/invitation')).toHaveLength(1);
  });

  it('can be added from the list of organisations', async () => {
    await open('/admin/organisations', { 'GET /admin/orphanage-staff': [200, []], 'POST /admin/orphanage-staff': [201, { ...SENT, staff: SAULE }] });
    await screen.findByText(ORPHANAGE.name);
    expect(row(ORPHANAGE.name).getByText('None')).toBeInTheDocument();
    click('Add staff member: Demo Orphanage');
    expect(inDialog().getByLabelText(/^Institution/)).toHaveValue('o3');
    fill(/^Last name/, 'Demo');
    fill(/^First name/, 'Saule');
    fill(/^Email/, 'saule@example.org');
    click('Create and invite');
    await screen.findByRole('dialog', { name: 'Invitation sent' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(row(ORPHANAGE.name).getByRole('link')).toHaveTextContent('1');
  });

  it('asks for an institution first when there is none', async () => {
    await open('/admin/staff', { 'GET /admin/organisations': [200, [NGO]], 'GET /admin/orphanage-staff': [200, []] });
    expect(await screen.findByText(/Add an institution first/)).toBeInTheDocument();
  });
});

describe('access and errors', () => {
  it.each(['/admin/organisations', '/admin/coordinators', '/admin/staff'])('%s is closed for other roles', async (path) => {
    const sent = await open(path, {}, 'NGO_COORDINATOR');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Section not available');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(sent('GET', '/admin/organisations')).toEqual([]);
  });

  it('lets the administrator try again after a failed load', async () => {
    let fail = true;
    await open('/admin/organisations', { 'GET /admin/organisations': () => (fail ? [500] : [200, [NGO]]) });
    await screen.findByRole('alert');
    fail = false;
    click('Try again');
    expect(await screen.findByText(NGO.name)).toBeInTheDocument();
  });

  it('returns to sign-in when the session has ended', async () => {
    await open('/admin/organisations', { 'GET /admin/organisations': [401] });
    expect(await screen.findByText('Your session has ended. Sign in again to continue.')).toBeInTheDocument();
  });
});
