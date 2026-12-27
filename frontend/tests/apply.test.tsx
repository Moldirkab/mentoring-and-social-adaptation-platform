import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import type { UploadFn } from '../src/api/client';
import { MentorApi, MentorApiProvider } from '../src/api/mentorApi';
import type { MentorDocument, MentorMe } from '../src/api/mentorTypes';
import {
  availabilityToText, EMPTY_FORM, fromMe, normalisePhone, textToAvailability, toAnswers, toRegistration, validateForm, type MentorForm,
} from '../src/components/apply/form';
import { I18nProvider } from '../src/i18n/I18nProvider';

const VALID: MentorForm = {
  ...EMPTY_FORM,
  lastName: 'Testova', firstName: 'Aru', birthDate: '1990-05-17', phone: '8 701 123 45 67', city: 'almaty',
  isCitizen: true, isResident: true, maritalStatus: 'NOT_MARRIED', interests: ['it'], meetingFormat: 'BOTH', availability: ['0-evening'],
  motivation: 'I want to help young people.', email: 'aru@example.org', password: 'secret123', passwordRepeat: 'secret123', consent: true,
};

const ME: MentorMe = {
  user_id: 'u1', email: 'aru@example.org', role: 'MENTOR_CANDIDATE', first_name: 'Aru', last_name: 'Testova', patronymic: null,
  birth_date: '1990-05-17', phone: '+77011234567', city: 'Almaty', marital_status: 'NOT_MARRIED', motivation: VALID.motivation,
  experience: null, interests: ['it'], meeting_format: 'BOTH', availability: 'Mon evening', application_id: 'a1', status: 'DRAFT',
  is_citizen_kz: true, is_permanent_resident: true, separated_from_spouse: false, education_and_skills: null,
  submitted_at: null, consent_given_at: '2026-12-01T10:00:00Z', reviewed_at: null, review_comment: null, documents: [], missing_documents: ['MENTORSHIP_APPLICATION', 'ID_DOCUMENT', 'HEALTH_CERTIFICATE', 'NARCOLOGY_CERTIFICATE', 'PSYCHIATRIC_CERTIFICATE', 'CRIMINAL_RECORD_CERTIFICATE', 'INCOME_CERTIFICATE'],
};

const FILES: MentorDocument[] = ME.missing_documents.map((type, i) => ({
  id: `d${i}`, document_type: type, owner: 'APPLICANT', original_filename: `file-${i}.pdf`, content_type: 'application/pdf', size_bytes: 4, uploaded_at: '2026-12-01T10:00:00Z',
}));
const COMPLETE: MentorMe = { ...ME, documents: FILES, missing_documents: [] };

type Reply = [status: number, body: unknown];
/** Answers like the backend does; each test replaces only what it needs. Keys may start with a method. */
function backend(replies: Record<string, Reply | (() => Reply)> = {}) {
  const all: typeof replies = {
    '/mentors/register': [201, { user_id: 'u1', application_id: 'a1', email: ME.email, role: 'MENTOR_CANDIDATE', status: 'DRAFT', email_sent: true }],
    '/auth/login': [200, { access_token: 'token-1', token_type: 'bearer', expires_in: 900, must_change_password: false }],
    '/mentors/me': [200, ME],
    ...replies,
  };
  return vi.fn<typeof fetch>(async (url, init) => {
    const path = String(url).replace('/api/v1', '');
    const reply = all[`${init?.method} ${path}`] ?? all[path];
    const [status, body] = typeof reply === 'function' ? reply() : reply;
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  });
}

function renderApply(fetchFn: typeof fetch, uploadFn?: UploadFn) {
  render(
    <I18nProvider initialLang="en">
      <MentorApiProvider value={new MentorApi('/api/v1', fetchFn, uploadFn)}>
        <MemoryRouter initialEntries={['/apply']}><App /></MemoryRouter>
      </MentorApiProvider>
    </I18nProvider>,
  );
}

const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));
const step = (name: string) => expect(screen.getByRole('heading', { level: 2, name: new RegExp(`Step .*${name}`) })).toBeInTheDocument();

function fillPersonal() {
  fill(/^Last name/, VALID.lastName);
  fill(/^First name/, VALID.firstName);
  fill(/^Date of birth/, VALID.birthDate);
  fill(/^Phone/, VALID.phone);
  fill(/^City/, 'almaty');
  fireEvent.click(screen.getByLabelText(/I am a citizen/));
  fireEvent.click(screen.getByLabelText(/I live in Kazakhstan/));
  fill(/^Marital status/, 'NOT_MARRIED');
  next();
}
function fillUntilDocuments() {
  fillPersonal();
  fill(/^Email/, VALID.email);
  fill(/^Password/, VALID.password);
  fill(/^Repeat password/, VALID.password);
  fireEvent.click(screen.getByLabelText(/processing of my personal data/));
  next();
  fill(/^Why do you want/, VALID.motivation);
  fireEvent.click(screen.getByLabelText('IT and coding'));
  fill(/^Meeting format/, 'BOTH');
  fireEvent.click(screen.getByLabelText('Mon, evening'));
  next();
}

beforeEach(() => localStorage.clear());

describe('mentor form rules match the backend', () => {
  it('accepts a valid form and sends exactly the backend fields', () => {
    expect(validateForm(VALID)).toEqual({});
    expect(toRegistration(VALID)).toEqual({
      email: 'aru@example.org', password: 'secret123', first_name: 'Aru', last_name: 'Testova', patronymic: null, birth_date: '1990-05-17', separated_from_spouse: false, education_and_skills: null, personal_data_consent: true,
      phone: '+77011234567', city: 'Almaty', is_citizen_kz: true, is_permanent_resident: true, marital_status: 'NOT_MARRIED',
      motivation: VALID.motivation, experience: null, interests: ['it'], meeting_format: 'BOTH', availability: 'Mon evening',
    });
  });

  it.each<[Partial<MentorForm>, keyof MentorForm]>([
    [{ lastName: ' ' }, 'lastName'],
    [{ firstName: 'a'.repeat(101) }, 'firstName'],
    [{ birthDate: `${new Date().getFullYear() - 17}-01-01` }, 'birthDate'],
    [{ birthDate: '1900-01-01' }, 'birthDate'],
    [{ phone: '+1 202 555 01 00' }, 'phone'],
    [{ city: 'other', cityOther: '' }, 'cityOther'],
    [{ isCitizen: false }, 'isCitizen'],
    [{ motivation: 'Too short' }, 'motivation'],
    [{ experience: 'a'.repeat(2001) }, 'experience'],
    [{ education: 'a'.repeat(1001) }, 'education'],
    [{ password: 'пароль123', passwordRepeat: 'пароль123' }, 'password'],
    [{ passwordRepeat: 'other123' }, 'passwordRepeat'],
    [{ consent: false }, 'consent'],
  ])('rejects %o', (change, field) => {
    expect(Object.keys(validateForm({ ...VALID, ...change }))).toEqual([field]);
  });

  it('restores a saved draft without changing the answers', () => {
    const other = { ...ME, city: 'Taraz', marital_status: 'MARRIED' as const, separated_from_spouse: true, education_and_skills: 'Teacher' };
    for (const me of [ME, other]) {
      expect(toAnswers(fromMe(me))).toEqual(Object.fromEntries(Object.keys(toAnswers(VALID)).map((k) => [k, me[k as keyof MentorMe]])));
    }
    expect(fromMe(ME).password).toBe('');
  });

  it('normalises phones and keeps availability readable in both directions', () => {
    expect(normalisePhone('+7 (701) 123-45-67')).toBe('+77011234567');
    expect(normalisePhone('701 123 45 67')).toBeNull();
    const slots: MentorForm['availability'] = ['5-morning', '0-evening'];
    expect(availabilityToText(slots)).toBe('Mon evening, Sat morning');
    expect(textToAvailability('Mon evening, Sat morning')).toEqual(['0-evening', '5-morning']);
    expect(textToAvailability('Weekends after lunch')).toBeNull();
    const everything = Array.from({ length: 7 }, (_, d) => ['morning', 'afternoon', 'evening'].map((p) => `${d}-${p}`)).flat() as MentorForm['availability'];
    expect(availabilityToText(everything).length).toBeLessThanOrEqual(500);
  });
});

describe('five-step registration', () => {
  it('creates a draft after step 3 and never sends documents or a submission by itself', async () => {
    const fetchFn = backend();
    renderApply(fetchFn);
    fillPersonal();
    step('Account details');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText(/^Last name/)).toHaveValue('Testova');
    expect(fetchFn).not.toHaveBeenCalled();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    // Same answers, filled again from the start.
    fireEvent.click(screen.getByLabelText(/I am a citizen/));
    fireEvent.click(screen.getByLabelText(/I live in Kazakhstan/));
    fillUntilDocuments();
    expect(await screen.findByText(/We sent a link to aru@example.org/)).toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await confirmAndSignIn();
    expect(await screen.findByText('0 of 7 uploaded')).toBeInTheDocument();
    step('Documents');
    expect(screen.queryByText("Spouse's consent")).not.toBeInTheDocument();
    expect(JSON.parse(String(fetchFn.mock.calls[0][1]!.body))).toEqual(toRegistration(VALID));
    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual(['/api/v1/mentors/register', '/api/v1/auth/login', '/api/v1/mentors/me']);

    next();
    expect(screen.getByText('Upload all required documents to continue.')).toBeInTheDocument();
    step('Documents');
    // No password, token or answers are written to the browser storage.
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/secret123|token-1|Testova/);
  });

  it('needs consent before the account is created', () => {
    renderApply(backend());
    fillPersonal();
    fill(/^Email/, VALID.email);
    fill(/^Password/, VALID.password);
    fill(/^Repeat password/, VALID.password);
    next();
    expect(screen.getByText('Please confirm your consent to continue.')).toBeInTheDocument();
    step('Account details');
  });

  it('returns to the account step when the email is taken', async () => {
    renderApply(backend({ '/mentors/register': [409, { detail: 'An account with this email already exists' }] }));
    fillUntilDocuments();
    expect(await screen.findByText(/An account with this email already exists/)).toBeInTheDocument();
    step('Account details');
  });

  it('opens the step with the field that the backend rejected', async () => {
    renderApply(backend({ '/mentors/register': [422, { detail: 'Validation failed', errors: [{ field: 'phone', message: 'bad' }] }] }));
    fillUntilDocuments();
    expect(await screen.findByText(/The server did not accept some of the data/)).toBeInTheDocument();
    step('Personal information');
    expect(screen.getByText(/Enter a Kazakhstan number/)).toBeInTheDocument();
  });

  it('does not pretend success when the server is not available', async () => {
    renderApply(vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')));
    fillUntilDocuments();
    expect(await screen.findByText(/The registration service is not available/)).toBeInTheDocument();
    step('Motivation and mentoring');
    expect(screen.getByLabelText(/^Why do you want/)).toHaveValue(VALID.motivation);
  });

  it('lets the applicant correct a wrong address without filling in the form again', async () => {
    const fetchFn = backend();
    renderApply(fetchFn);
    fillUntilDocuments();
    fireEvent.click(await screen.findByRole('button', { name: 'Wrong address' }));
    step('Account details');
    expect(screen.getByLabelText(/^Password/)).toHaveValue('');
    fill(/^Email/, 'right@example.org');
    fill(/^Password/, VALID.password);
    fill(/^Repeat password/, VALID.password);
    next();
    expect(screen.getByLabelText(/^Why do you want/)).toHaveValue(VALID.motivation);
    next();
    expect(await screen.findByText(/We sent a link to right@example.org/)).toBeInTheDocument();
    expect(JSON.parse(String(fetchFn.mock.calls.at(-1)![1]!.body))).toEqual({ ...toRegistration(VALID), email: 'right@example.org' });
  });

  it('says that the email was not sent, and sends it again', async () => {
    const fetchFn = backend({ '/mentors/register': [201, { email_sent: false }], '/auth/verify-email/request': [204, null] });
    renderApply(fetchFn);
    fillUntilDocuments();
    expect(await screen.findByRole('alert')).toHaveTextContent('the email to aru@example.org could not be sent');
    fireEvent.click(screen.getByRole('button', { name: 'Send the email again' }));
    expect(await screen.findByText(/the email is on its way/)).toBeInTheDocument();
    expect(JSON.parse(String(fetchFn.mock.calls.at(-1)![1]!.body))).toEqual({ email: 'aru@example.org' });
  });

  it('explains that the email is not confirmed yet', async () => {
    renderApply(backend({ '/auth/login': [403, { errors: [{ field: 'email', message: '' }] }] }));
    fillUntilDocuments();
    await confirmAndSignIn();
    expect(await screen.findByText(/Your email is not confirmed yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send the email again' })).toBeInTheDocument();
  });
});

/** The applicant opened the link in the email in another tab and came back. */
async function confirmAndSignIn() {
  fireEvent.click(await screen.findByRole('button', { name: 'I confirmed it, sign in' }));
  expect(screen.getByLabelText(/^Email/)).toHaveValue('aru@example.org');
  signInAgain();
}

async function signIn(fetchFn: typeof fetch, uploadFn?: UploadFn) {
  renderApply(fetchFn, uploadFn);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in to continue' }));
  fill(/^Email/, ME.email);
  signInAgain();
}
function signInAgain() {
  fill(/^Password/, 'secret123');
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

const pdf = (name = 'id.pdf') => new File(['%PDF'], name, { type: 'application/pdf' });
const saved = (id: string, name: string): MentorDocument => ({ ...FILES[1], id, original_filename: name });
const card = (name: string) => screen.getByRole('heading', { name: new RegExp(`^${name}`) }).closest('li')!;
/** Every file input is hidden, like in the browser; tests put files into it directly. */
const choose = (name: string, file: File) => fireEvent.change(card(name).querySelector('input[type=file]')!, { target: { files: [file] } });

describe('documents of a draft', () => {
  it('uploads a file right after it is chosen, with progress, and offers no second file', async () => {
    let progress!: (sent: number) => void;
    let finish!: (reply: { status: number; data: unknown }) => void;
    const uploadFn = vi.fn<UploadFn>((_url, _headers, _body, onProgress) => {
      progress = onProgress;
      return new Promise((resolve) => { finish = resolve; });
    });
    await signIn(backend(), uploadFn);
    await screen.findByText('0 of 7 uploaded');
    choose('Identity document', pdf());

    const row = card('Identity document');
    expect(within(row).getByText('Uploading')).toBeInTheDocument();
    act(() => progress(0.4));
    expect(within(row).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(within(row).queryByText('Uploaded')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    act(() => progress(1));
    expect(within(row).getByText('Checking the file…')).toBeInTheDocument();

    await act(async () => finish({ status: 201, data: saved('d1', 'id.pdf') }));
    expect(await screen.findByText('1 of 7 uploaded')).toBeInTheDocument();
    expect(within(row).getByText('Uploaded')).toBeInTheDocument();
    expect(within(row).getAllByRole('button').map((b) => b.textContent)).toEqual(['View', 'Download', 'Replace', 'Remove']);
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();

    const [url, headers, body] = uploadFn.mock.calls[0];
    expect(url).toBe('/api/v1/mentors/me/documents');
    expect(headers).toEqual({ Authorization: 'Bearer token-1' });
    expect(body.get('document_type')).toBe('ID_DOCUMENT');
  });

  it('does not send a file of a wrong type', async () => {
    const uploadFn = vi.fn<UploadFn>();
    await signIn(backend(), uploadFn);
    await screen.findByText('0 of 7 uploaded');
    choose('Identity document', new File(['text'], 'notes.txt', { type: 'text/plain' }));
    const row = card('Identity document');
    expect(within(row).getByText('Allowed formats: PDF, JPG or PNG.')).toBeInTheDocument();
    expect(within(row).getByText(/Selected, not uploaded: notes.txt/)).toBeInTheDocument();
    expect(within(row).getByText('Missing')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /^Try again/ })).not.toBeInTheDocument();
    expect(uploadFn).not.toHaveBeenCalled();
  });

  it('keeps the file after a failed upload and retries it', async () => {
    const uploadFn = vi.fn<UploadFn>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ status: 201, data: saved('d1', 'id.pdf') });
    await signIn(backend(), uploadFn);
    await screen.findByText('0 of 7 uploaded');
    choose('Identity document', pdf());
    fireEvent.click(await screen.findByRole('button', { name: 'Try again: Identity document' }));
    expect(await screen.findByText('1 of 7 uploaded')).toBeInTheDocument();
    expect(uploadFn).toHaveBeenCalledTimes(2);
  });

  it('does not upload twice when the server saved the file but the answer was lost', async () => {
    let calls = 0;
    const uploadFn = vi.fn<UploadFn>().mockRejectedValue(new Error('offline'));
    await signIn(backend({ '/mentors/me': () => [200, calls++ ? { ...ME, documents: [saved('d1', 'id.pdf')] } : ME] }), uploadFn);
    await screen.findByText('0 of 7 uploaded');
    choose('Identity document', pdf());
    fireEvent.click(await screen.findByRole('button', { name: 'Try again: Identity document' }));
    expect(await screen.findByText('1 of 7 uploaded')).toBeInTheDocument();
    expect(uploadFn).toHaveBeenCalledTimes(1);
  });

  const withId: MentorMe = { ...ME, documents: [saved('old', 'old.pdf')], missing_documents: ME.missing_documents.filter((d) => d !== 'ID_DOCUMENT') };

  it('replaces a file: the old one is deleted only after the new one is uploaded', async () => {
    const fetchFn = backend({ '/mentors/me': [200, withId], 'DELETE /mentors/me/documents/old': [204, null] });
    const deletes = () => fetchFn.mock.calls.filter(([, init]) => init?.method === 'DELETE').length;
    const uploadFn = vi.fn<UploadFn>()
      .mockResolvedValueOnce({ status: 503, data: {} })
      .mockImplementation(async () => {
        expect(deletes()).toBe(0);
        return { status: 201, data: saved('new', 'new.pdf') };
      });
    await signIn(fetchFn, uploadFn);
    fireEvent.click(await screen.findByRole('button', { name: 'Replace: old.pdf' }));
    choose('Identity document', pdf('new.pdf'));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again: Identity document' }));
    await waitFor(() => expect(screen.queryByText(/^old.pdf/)).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'View: new.pdf' })).toBeInTheDocument();
    expect(deletes()).toBe(1);
    expect(screen.getByText('1 of 7 uploaded')).toBeInTheDocument();
  });

  it('removes a file after confirmation', async () => {
    await signIn(backend({ '/mentors/me': [200, withId], 'DELETE /mentors/me/documents/old': [204, null] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove: old.pdf' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('0 of 7 uploaded')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose a file: Identity document' })).toBeInTheDocument();
  });

  it('views in a new tab and downloads separately', async () => {
    const link = (d: string): Reply => [200, { url: `https://files.test/id?${d}`, expires_in: 300 }];
    const fetchFn = backend({
      '/mentors/me': [200, withId],
      '/mentors/me/documents/old/link?disposition=inline': link('inline'),
      '/mentors/me/documents/old/link?disposition=attachment': link('attachment'),
    });
    const tab = { opener: window, location: { href: '' }, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    await signIn(fetchFn);
    fireEvent.click(await screen.findByRole('button', { name: 'View: old.pdf' }));
    await waitFor(() => expect(tab.location.href).toBe('https://files.test/id?inline'));
    expect(tab.opener).toBeNull();
    expect(document.querySelector('iframe')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Download: old.pdf' }));
    await waitFor(() => expect(document.querySelector('iframe')).toHaveAttribute('src', 'https://files.test/id?attachment'));
    expect(open).toHaveBeenCalledTimes(1);
    document.querySelector('iframe')!.remove();
    open.mockRestore();
  });

  it('explains a failed preview and offers the download', async () => {
    const tab = { opener: null, location: { href: '' }, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValueOnce(tab as unknown as Window).mockReturnValueOnce(null);
    await signIn(backend({ '/mentors/me': [200, withId], '/mentors/me/documents/old/link?disposition=inline': [503, {}] }));
    fireEvent.click(await screen.findByRole('button', { name: 'View: old.pdf' }));
    const alert = (await screen.findByText(/The preview could not be opened/)).closest<HTMLElement>('[role=alert]')!;
    expect(within(alert).getByRole('button', { name: 'Download' })).toBeInTheDocument();
    expect(tab.close).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'View: old.pdf' }));
    expect(screen.getByText(/The browser blocked the new tab/)).toBeInTheDocument();
    open.mockRestore();
  });

  it('puts optional documents of a separated applicant in a separate collapsed group', async () => {
    const spouse = ['SPOUSE_HEALTH_CERTIFICATE', 'SPOUSE_NARCOLOGY_CERTIFICATE', 'SPOUSE_PSYCHIATRIC_CERTIFICATE', 'SPOUSE_CRIMINAL_RECORD_CERTIFICATE'];
    await signIn(backend({ '/mentors/me': [200, { ...ME, marital_status: 'MARRIED', separated_from_spouse: true, missing_documents: [...ME.missing_documents, ...spouse] }] }));
    expect(await screen.findByText('0 of 11 uploaded')).toBeInTheDocument();
    const group = screen.getByText(/^Optional documents/).closest('details')!;
    expect(group.open).toBe(false);
    expect(group.querySelectorAll('li')).toHaveLength(1);
    expect(group).toHaveTextContent("Spouse's consent");
  });
});

describe('review and submission', () => {
  it('submits a complete draft once and shows the confirmation', async () => {
    const submitted: MentorMe = { ...COMPLETE, status: 'PENDING', submitted_at: '2026-12-02T10:00:00Z' };
    const fetchFn = backend({ '/mentors/me': [200, COMPLETE], '/mentors/me/submit': [200, submitted] });
    await signIn(fetchFn);
    const submit = await screen.findByRole('button', { name: 'Submit application' });
    fireEvent.click(submit);
    expect(screen.getByText('Confirm that everything is correct.')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/I confirm that my answers/));
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(await screen.findByRole('heading', { name: 'Application submitted' })).toBeInTheDocument();
    expect(screen.queryByText(/^Fill in the form/)).not.toBeInTheDocument();
    expect(screen.getByText('Under review')).toBeInTheDocument();
    expect(screen.getByText(/You do not have mentor access until/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Choose a file|Replace)/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
    expect(fetchFn.mock.calls.filter(([url]) => String(url).endsWith('/submit'))).toHaveLength(1);
  });

  it('edits a section, saves it and returns to the review', async () => {
    const fetchFn = backend({ '/mentors/me': [200, COMPLETE], 'PUT /mentors/me': [200, { ...COMPLETE, city: 'Astana' }] });
    await signIn(fetchFn);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit: Personal information' }));
    fill(/^City/, 'astana');
    fireEvent.click(screen.getByRole('button', { name: 'Save and return to review' }));
    await waitFor(() => step('Review and submit'));
    expect(screen.getByText('Astana')).toBeInTheDocument();
    const [, init] = fetchFn.mock.calls.at(-1)!;
    expect(JSON.parse(String(init!.body))).toEqual({ ...toAnswers(VALID), city: 'Astana' });
  });

  it('warns before the spouse documents are deleted', async () => {
    const married: MentorMe = {
      ...COMPLETE, marital_status: 'MARRIED', separated_from_spouse: false,
      documents: [...FILES, { ...FILES[0], id: 's1', document_type: 'SPOUSE_CONSENT', owner: 'SPOUSE' }],
    };
    const fetchFn = backend({ '/mentors/me': [200, married], 'PUT /mentors/me': [200, COMPLETE] });
    await signIn(fetchFn);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit: Personal information' }));
    fill(/^Marital status/, 'NOT_MARRIED');
    fireEvent.click(screen.getByRole('button', { name: 'Save and return to review' }));
    expect(fetchFn.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete and save' }));
    await waitFor(() => step('Review and submit'));
  });

  it('does not submit when the server finds a missing document', async () => {
    let calls = 0;
    await signIn(backend({
      '/mentors/me': () => [200, calls++ ? { ...COMPLETE, documents: FILES.slice(1), missing_documents: ['MENTORSHIP_APPLICATION'] } : COMPLETE],
      '/mentors/me/submit': [422, { detail: 'Required documents are missing', errors: [{ field: 'MENTORSHIP_APPLICATION', message: 'x' }] }],
    }));
    fireEvent.click(await screen.findByLabelText(/I confirm that my answers/));
    fireEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(await screen.findByText(/1 required document is missing/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit application' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Go to documents' }));
    step('Documents');
  });

  it('keeps unsaved answers when the session ends', async () => {
    let calls = 0;
    await signIn(backend({ '/mentors/me': [200, COMPLETE], 'PUT /mentors/me': () => (calls++ ? [200, { ...COMPLETE, city: 'Astana' }] : [401, {}]) }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit: Personal information' }));
    fill(/^City/, 'astana');
    fireEvent.click(screen.getByRole('button', { name: 'Save and return to review' }));
    expect(await screen.findByText('Your session has ended. Sign in again to continue.')).toBeInTheDocument();
    signInAgain();
    expect(await screen.findByLabelText(/^City/)).toHaveValue('astana');
  });
});

describe('submitted application', () => {
  it.each([['PENDING', 'Under review'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected'], ['SUSPENDED', 'Suspended']])('shows the status %s read-only', async (status, label) => {
    await signIn(backend({ '/mentors/me': [200, { ...ME, status }] }));
    expect(await screen.findByText(label)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Choose a file/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit application' })).not.toBeInTheDocument();
  });

  it('shows the comment of a rejection and lets the mentor correct and resubmit', async () => {
    const rejected: MentorMe = { ...COMPLETE, status: 'REJECTED', review_comment: 'The certificate is out of date.' };
    const fetchFn = backend({ 'GET /mentors/me': [200, rejected], 'PUT /mentors/me': [200, rejected], '/mentors/me/submit': [200, { ...rejected, status: 'PENDING' }] });
    await signIn(fetchFn);
    expect(await screen.findByText('The certificate is out of date.')).toBeInTheDocument();
    const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    press('Correct and resubmit');
    expect(screen.getByLabelText(/^First name/)).toHaveValue('Aru');
    press('Next');
    await screen.findByRole('heading', { name: /Step 2 of 5/ });
    press('Next');
    await screen.findByRole('heading', { name: /Step 3 of 5/ });
    press('Next');
    await screen.findByRole('heading', { name: /Step 4 of 5/ });
    expect(screen.getAllByRole('button', { name: /^Replace/ })).toHaveLength(FILES.length);
    press('Next');
    fireEvent.click(screen.getByRole('checkbox'));
    press('Submit application');
    expect(await screen.findByText('Under review')).toBeInTheDocument();
    expect(screen.queryByText('The certificate is out of date.')).not.toBeInTheDocument();
  });

  it('reports a wrong password', async () => {
    await signIn(backend({ '/auth/login': [401, { detail: 'Invalid email or password' }] }));
    expect(await screen.findByText('Incorrect email or password.')).toBeInTheDocument();
  });
});
