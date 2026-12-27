import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import { MentorApi, MentorApiProvider } from '../src/api/mentorApi';
import { I18nProvider } from '../src/i18n/I18nProvider';

const LINK = '/invitation#fake-token';
const INVITATION = { email: 'dana@example.org', first_name: 'Dana', last_name: 'Demo', role: 'NGO_COORDINATOR', organisation_name: 'Demo NGO Almaty', expires_at: '2026-12-30T13:00:00Z' };
const PASSWORD = 'MyOwnFakePass1';
const login = (role: string): Reply => [200, { access_token: `a.${btoa(JSON.stringify({ role }))}.b`, must_change_password: false }];

type Reply = [status: number, body?: unknown];
async function open(replies: Record<string, Reply | (() => Reply)> = {}, path = LINK, signedInAs?: string) {
  const all: typeof replies = {
    '/auth/invitation': [200, INVITATION],
    '/auth/invitation/accept': [204],
    '/auth/login': login(signedInAs ?? 'NGO_COORDINATOR'),
    '/admin/organisations': [200, []],
    '/admin/coordinators': [200, []],
    '/admin/orphanage-staff': [200, []],
    '/coordinator/mentor-applications': [200, []],
    '/coordinator/graduate-applications': [200, []],
    ...replies,
  };
  const fetchFn = vi.fn<typeof fetch>(async (url) => {
    const reply = all[String(url).replace('/api/v1', '')];
    const [status, body] = typeof reply === 'function' ? reply() : reply;
    return new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status });
  });
  const api = new MentorApi('/api/v1', fetchFn);
  if (signedInAs) await api.signIn('admin@example.org', 'secret123');
  render(<I18nProvider initialLang="en"><MentorApiProvider value={api}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></MentorApiProvider></I18nProvider>);
  return (url: string) => fetchFn.mock.calls.filter(([u]) => String(u) === `/api/v1${url}`).map(([, i]) => i?.body && JSON.parse(String(i.body)));
}

const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const save = (password: string, repeat = password) => {
  fireEvent.change(screen.getByLabelText(/^New password/), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(/^Repeat new password/), { target: { value: repeat } });
  fireEvent.click(screen.getByRole('button', { name: 'Save and sign in' }));
};

beforeEach(() => localStorage.clear());

describe('invitation', () => {
  it('shows the account, saves the password and signs in', async () => {
    const sent = await open();
    for (const text of ['dana@example.org', 'Coordinator', 'Demo NGO Almaty']) expect(await screen.findByText(text)).toBeInTheDocument();
    save(PASSWORD);
    await title('Applications');
    expect(sent('/auth/invitation')).toEqual([{ token: 'fake-token' }]);
    expect(sent('/auth/invitation/accept')).toEqual([{ token: 'fake-token', password: PASSWORD }]);
    expect(sent('/auth/login')).toEqual([{ email: 'dana@example.org', password: PASSWORD }]);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/fake-token|FakePass/);
  });

  it('checks the password before sending it', async () => {
    const sent = await open();
    await screen.findByText('dana@example.org');
    save('short', 'other');
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(sent('/auth/invitation/accept')).toEqual([]);
  });

  it.each<[string, Reply]>([['/invitation', [200, INVITATION]], [LINK, [404]]])('explains that the link %s does not work', async (path, reply) => {
    await open({ '/auth/invitation': reply }, path);
    await title('The link does not work');
    for (const link of screen.getAllByRole('link', { name: 'Sign in' })) expect(link).toHaveAttribute('href', '/login');
  });

  it('explains that the link was used while the page was open', async () => {
    await open({ '/auth/invitation/accept': [404] });
    await screen.findByText('dana@example.org');
    save(PASSWORD);
    await title('The link does not work');
  });

  it('can be tried again when the service does not answer', async () => {
    let status = 500;
    await open({ '/auth/invitation': () => [status, INVITATION], '/auth/invitation/accept': [500] });
    await screen.findByRole('alert');
    status = 200;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('dana@example.org');
    save(PASSWORD);
    expect(await screen.findByRole('alert')).toHaveTextContent('The service is not available');
    expect(screen.getByLabelText(/^New password/)).toHaveValue(PASSWORD);
  });

  it('replaces the session of another user, even if signing in fails', async () => {
    let fail = false;
    await open({ '/auth/login': () => (fail ? [500] : login('SYSTEM_ADMIN')) }, LINK, 'SYSTEM_ADMIN');
    await screen.findByText('dana@example.org');
    fail = true;
    save(PASSWORD);
    expect(await screen.findByRole('tab', { name: 'Sign in', selected: true })).toBeInTheDocument();
  });
});
