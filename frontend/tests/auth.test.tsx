import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import { ApiClient } from '../src/api/client';
import { MentorApi, MentorApiProvider } from '../src/api/mentorApi';
import type { Role } from '../src/api/types';
import { Protected } from '../src/components/routes';
import { I18nProvider } from '../src/i18n/I18nProvider';

const token = (role: string) => `header.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.signature`;

type Reply = [status: number, body?: unknown];
const login = (role: string, mustChange = false): Reply => [200, { access_token: token(role), token_type: 'bearer', expires_in: 900, must_change_password: mustChange }];

function backend(replies: Record<string, Reply>) {
  return vi.fn<typeof fetch>(async (url) => {
    const [status, body] = replies[String(url).replace('/api/v1', '')];
    return new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status });
  });
}

function open(path: string, api: MentorApi, page = <App />) {
  render(
    <I18nProvider initialLang="en">
      <MentorApiProvider value={api}><MemoryRouter initialEntries={[path]}>{page}</MemoryRouter></MentorApiProvider>
    </I18nProvider>,
  );
}
const start = (replies: Record<string, Reply>, path = '/login') => {
  const fetchFn = backend(replies);
  const api = new MentorApi('/api/v1', fetchFn);
  open(path, api);
  return { fetchFn, api };
};

const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const signIn = () => {
  fill(/^Email or username/, ' user@example.org ');
  fill(/^Password/, 'secret123');
  click('Sign in');
};
const signInPage = () => screen.findByRole('tab', { name: 'Sign in', selected: true });
const title = (text: string) => screen.findByRole('heading', { level: 1, name: text });

beforeEach(() => localStorage.clear());

describe('sign-in', () => {
  it.each<[Role, string]>([
    ['GUARDIANSHIP_OFFICER', 'Guardianship officer'],
    ['MENTEE_MINOR', 'Mentee'],
  ])('opens the welcome page for %s', async (role, label) => {
    const { fetchFn } = start({ '/auth/login': login(role) });
    signIn();
    await title('Welcome!');
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(JSON.parse(String(fetchFn.mock.calls[0][1]?.body))).toEqual({ email: 'user@example.org', password: 'secret123' });
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/token|signature|secret/);
  });

  it('opens the application of a mentor applicant without a second sign-in', async () => {
    const { fetchFn } = start({ '/auth/login': login('MENTOR_CANDIDATE'), '/mentors/me': [503] });
    signIn();
    await title('Mentor application');
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(2));
    expect(new Headers(fetchFn.mock.calls[1][1]?.headers).get('Authorization')).toBe(`Bearer ${token('MENTOR_CANDIDATE')}`);
  });

  it('asks for both fields before sending anything', () => {
    const { fetchFn } = start({});
    click('Sign in');
    expect(screen.getAllByText('Please fill in this field.')).toHaveLength(2);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it.each<[string, Reply, string]>([
    ['wrong password or suspended account', [401], 'Incorrect email or password.'],
    ['expired temporary password', [403], 'Your temporary password has expired. Ask the person who created your account for a new one.'],
    ['email not confirmed', [403, { errors: [{ field: 'email', message: '' }] }], 'Your email is not confirmed yet. Open the link that we sent to it.'],
    ['service error', [500], 'The service is not available. Check your connection and try again.'],
  ])('explains: %s', async (_name, reply, message) => {
    start({ '/auth/login': reply });
    signIn();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  it('shows and hides the password', () => {
    start({});
    const field = screen.getByLabelText(/^Password/);
    expect(field).toHaveAttribute('type', 'password');
    click('Show: Password');
    expect(field).toHaveAttribute('type', 'text');
    click('Hide: Password');
    expect(field).toHaveAttribute('type', 'password');
  });

  it('offers mentor registration on the second tab', async () => {
    start({});
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Sign in' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Register' })).toHaveFocus();
    expect(screen.queryByLabelText(/^Password/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Start the application' }));
    await title('Mentor application');
  });

  it('leads graduates to their page from both places', async () => {
    start({});
    fireEvent.click(screen.getByRole('link', { name: 'I am a graduate' }));
    await title('Graduate registration');
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Register' }));
    fireEvent.click(screen.getByRole('link', { name: 'Register as a graduate' }));
    await title('Graduate registration');
  });

  it('signs out', async () => {
    const { api } = start({ '/auth/login': login('GUARDIANSHIP_OFFICER') });
    signIn();
    await title('Welcome!');
    click('Sign out');
    await signInPage();
    expect(api.getState()).toEqual({ session: null, expired: false });
  });
});

describe('temporary password', () => {
  const set = (current: string, next: string, repeat = next) => {
    fill(/^Temporary password/, current);
    fill(/^New password/, next);
    fill(/^Repeat new password/, repeat);
    click('Save password');
  };

  it('must be replaced before anything else', async () => {
    const { fetchFn } = start({ '/auth/login': login('GUARDIANSHIP_OFFICER', true), '/auth/change-password': [204] });
    signIn();
    await title('Set your password');
    set('Temp1234', 'mine12345', 'other1234');
    expect(screen.getByText('The passwords do not match.')).toBeInTheDocument();
    set('Temp1234', 'Temp1234');
    expect(screen.getByText('The new password must be different from the temporary one.')).toBeInTheDocument();
    set('Temp1234', 'short1');
    expect(screen.getByText('Use 8 to 128 characters with at least one Latin letter and one digit.')).toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledTimes(1);

    set('Temp1234', 'mine12345');
    await title('Welcome!');
    expect(JSON.parse(String(fetchFn.mock.calls[1][1]?.body))).toEqual({ current_password: 'Temp1234', new_password: 'mine12345' });
  });

  it('needs 12 characters for an administrator', async () => {
    start({ '/auth/login': login('SYSTEM_ADMIN', true) });
    signIn();
    await title('Set your password');
    set('Temp1234', 'mine1234567');
    expect(screen.getByText('Use 12 to 128 characters with at least one Latin letter and one digit.')).toBeInTheDocument();
  });

  it('reports a wrong temporary password', async () => {
    start({ '/auth/login': login('GUARDIANSHIP_OFFICER', true), '/auth/change-password': [422, { errors: [{ field: 'current_password', message: '' }] }] });
    signIn();
    await title('Set your password');
    set('Wrong1234', 'mine12345');
    expect(await screen.findByText('The temporary password is incorrect.')).toBeInTheDocument();
  });

  it('returns to sign-in when the session has ended', async () => {
    start({ '/auth/login': login('GUARDIANSHIP_OFFICER', true), '/auth/change-password': [401] });
    signIn();
    await title('Set your password');
    set('Temp1234', 'mine12345');
    await signInPage();
    expect(screen.getByText('Your session has ended. Sign in again to continue.')).toBeInTheDocument();
  });
});

describe('protected pages', () => {
  it.each(['/home', '/set-password'])('%s asks a visitor to sign in', async (path) => {
    start({}, path);
    await signInPage();
  });

  const signedIn = async (role: Role, mustChange = false) => {
    const api = new MentorApi('/api/v1', backend({ '/auth/login': login(role, mustChange) }));
    await api.signIn('user', 'secret123');
    return api;
  };

  it.each(['/home', '/apply', '/', '/login'])('%s opens the password page while the password is temporary', async (path) => {
    open(path, await signedIn('GUARDIANSHIP_OFFICER', true));
    await title('Set your password');
  });

  it('keeps other roles out of the mentor application', async () => {
    open('/apply', await signedIn('GUARDIANSHIP_OFFICER'));
    await title('Welcome!');
  });

  it('shows a page only to its roles', async () => {
    const page = <Protected roles={['SYSTEM_ADMIN']}><p>Secret page</p></Protected>;
    open('/', await signedIn('GUARDIANSHIP_OFFICER'), page);
    expect(screen.queryByText('Secret page')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Section not available');
  });

  it('forgets the session when the service refuses the token', async () => {
    const api = new ApiClient('/api/v1', backend({ '/auth/login': login('SYSTEM_ADMIN'), '/any': [401] }));
    await api.signIn('user', 'secret123');
    await act(() => expect(api.request('/any')).rejects.toMatchObject({ code: 'session_expired' }));
    expect(api.getState()).toEqual({ session: null, expired: true });
  });
});
