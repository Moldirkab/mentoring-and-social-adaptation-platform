import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import { MentorApi, MentorApiProvider } from '../src/api/mentorApi';
import { I18nProvider } from '../src/i18n/I18nProvider';

type Reply = [status: number, body?: unknown];
async function open(path: string, replies: Record<string, Reply | (() => Reply)> = {}, signedIn = false) {
  const all: typeof replies = {
    '/auth/login': [200, { access_token: `a.${btoa(JSON.stringify({ role: 'GUARDIANSHIP_OFFICER' }))}.b`, must_change_password: false }],
    '/auth/verify-email': [204], '/auth/verify-email/request': [204], '/auth/password-reset': [204], '/auth/password-reset/request': [204],
    ...replies,
  };
  const fetchFn = vi.fn<typeof fetch>(async (url) => {
    const reply = all[String(url).replace('/api/v1', '')];
    const [status, body] = typeof reply === 'function' ? reply() : reply;
    return new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status });
  });
  const api = new MentorApi('/api/v1', fetchFn);
  if (signedIn) await api.signIn('user@example.org', 'secret123');
  render(<I18nProvider initialLang="en"><MentorApiProvider value={api}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></MentorApiProvider></I18nProvider>);
  const sent = (url: string) => fetchFn.mock.calls.filter(([u]) => String(u) === `/api/v1${url}`).map(([, i]) => JSON.parse(String(i?.body)));
  return { api, sent };
}

const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** The large button, not the link in the page header. */
const mainLink = (name: string) => screen.getAllByRole('link', { name }).find((l) => l.classList.contains('btn--block'));

beforeEach(() => localStorage.clear());

describe('confirming an email', () => {
  it('needs a click, then leads to the sign-in', async () => {
    const { api, sent } = await open('/verify-email#fake-token', {}, true);
    await title('Confirm your email');
    expect(sent('/auth/verify-email')).toEqual([]);
    click('Confirm');
    await title('Email confirmed');
    expect(sent('/auth/verify-email')).toEqual([{ token: 'fake-token' }]);
    expect(api.getState().session).toBeNull(); // another user was signed in
    fireEvent.click(mainLink('Sign in')!);
    expect(await screen.findByRole('tab', { name: 'Sign in', selected: true })).toBeInTheDocument();
  });

  it('explains that the link does not work', async () => {
    await open('/verify-email#used', { '/auth/verify-email': [404] });
    click('Confirm');
    await title('The link does not work');
    expect(mainLink('Sign in')).toHaveAttribute('href', '/login');
  });

  it('refuses an address without a token', async () => {
    await open('/verify-email');
    await title('The link does not work');
  });

  it('can be tried again when the service does not answer', async () => {
    let status = 500;
    await open('/verify-email#fake-token', { '/auth/verify-email': () => [status] });
    click('Confirm');
    expect(await screen.findByRole('alert')).toHaveTextContent('The service is not available');
    status = 204;
    click('Confirm');
    await title('Email confirmed');
  });

  it('sends the email again from the sign-in page', async () => {
    const { sent } = await open('/login', { '/auth/login': [403, { errors: [{ field: 'email', message: '' }] }] });
    fill(/^Email or username/, ' aru@example.org ');
    fill(/^Password/, 'secret123');
    fireEvent.submit(screen.getByLabelText(/^Password/).closest('form')!);
    fireEvent.click(await screen.findByRole('button', { name: 'Send the email again' }));
    expect(await screen.findByText(/the email is on its way/)).toBeInTheDocument();
    expect(sent('/auth/verify-email/request')).toEqual([{ email: 'aru@example.org' }]);
  });
});

describe('forgotten password', () => {
  it('asks for a link without revealing whether the account exists', async () => {
    const { sent } = await open('/login');
    fireEvent.click(screen.getByRole('link', { name: 'Forgot your password?' }));
    await title('Forgot your password?');
    fill(/^Email/, 'not-an-email');
    click('Send the link');
    expect(screen.getByText('Enter an email like name@example.kz.')).toBeInTheDocument();
    expect(sent('/auth/password-reset/request')).toEqual([]);
    fill(/^Email/, 'aru@example.org');
    click('Send the link');
    await title('Check your email');
    expect(screen.getByText(/If there is an account with the email aru@example.org/)).toBeInTheDocument();
    expect(sent('/auth/password-reset/request')).toEqual([{ email: 'aru@example.org' }]);
  });

  it('does not pretend that the link was sent when the service does not answer', async () => {
    await open('/forgot-password', { '/auth/password-reset/request': [500] });
    fill(/^Email/, 'aru@example.org');
    click('Send the link');
    expect(await screen.findByRole('alert')).toHaveTextContent('The service is not available');
    expect(screen.getByLabelText(/^Email/)).toHaveValue('aru@example.org');
  });

  const save = (password: string, repeat = password) => {
    fill(/^New password/, password);
    fill(/^Repeat new password/, repeat);
    click('Save password');
  };

  it('saves the new password', async () => {
    const { sent } = await open('/reset-password#fake-token');
    await title('Choose a new password');
    save('short', 'other');
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(sent('/auth/password-reset')).toEqual([]);
    save('MyOwnFakePass1');
    await title('Password changed');
    expect(sent('/auth/password-reset')).toEqual([{ token: 'fake-token', password: 'MyOwnFakePass1' }]);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/fake-token|FakePass/);
  });

  it('asks administrators for a longer password', async () => {
    await open('/reset-password#fake-token', { '/auth/password-reset': [422, { errors: [{ field: 'password', message: '' }] }] });
    save('MyPass123');
    expect(await screen.findByText(/Use 12 to 128 characters/)).toBeInTheDocument();
  });

  it('offers a new link when this one does not work', async () => {
    await open('/reset-password#used', { '/auth/password-reset': [404] });
    save('MyOwnFakePass1');
    await title('The link does not work');
    expect(mainLink('Request a new link')).toHaveAttribute('href', '/forgot-password');
  });
});
