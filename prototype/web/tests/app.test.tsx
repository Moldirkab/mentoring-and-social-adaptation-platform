import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider, STORAGE_KEY } from '../src/i18n/I18nProvider';
import { AppStateProvider } from '../src/state/AppState';
import { MockApi } from '../src/api/mockApi';
import { createSeed } from '../src/api/seed';
import { App } from '../src/App';

function renderApp(path = '/', api = new MockApi({ latency: 0, store: createSeed() })) {
  const utils = render(
    <I18nProvider>
      <AppStateProvider api={api}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </AppStateProvider>
    </I18nProvider>,
  );
  return { ...utils, api };
}

async function switchLanguage(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: /Язык интерфейса|Интерфейс тілі|Interface language/ }));
  await user.click(screen.getByRole('menuitemradio', { name: new RegExp(name) }));
}

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, 'languages', { value: ['ru-RU'], configurable: true });
});

describe('language switching', () => {
  it('starts in Russian and switches the whole interface without losing typed input', async () => {
    const user = userEvent.setup();
    renderApp('/signin');
    expect(screen.getByRole('heading', { level: 1, name: 'Путеводная звезда' })).toBeInTheDocument();
    const email = screen.getByLabelText(/Email/);
    await user.type(email, 'someone@demo.kz');

    await switchLanguage(user, 'Қазақша');
    expect(screen.getByRole('heading', { level: 1, name: 'Темірқазық' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Кіру' }).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/Email/)).toHaveValue('someone@demo.kz');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('kk');
    expect(document.documentElement.lang).toBe('kk');
    expect(screen.getByRole('button', { name: /Интерфейс тілі/ })).toHaveTextContent('KZ');

    await switchLanguage(user, 'English');
    expect(screen.getByRole('heading', { level: 1, name: 'Guiding Star' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Interface language/ })).toHaveTextContent('EN');
  });

  it('keeps the chosen language after a reload', async () => {
    localStorage.setItem(STORAGE_KEY, 'en');
    renderApp('/signin');
    expect(screen.getByRole('heading', { level: 1, name: 'Guiding Star' })).toBeInTheDocument();
  });

  it('shows validation errors in the current language', async () => {
    const user = userEvent.setup();
    renderApp('/signin');
    await switchLanguage(user, 'English');
    await user.click(screen.getAllByRole('button', { name: 'Sign in' }).at(-1)!);
    expect(screen.getAllByText('Please fill in this field.').length).toBe(2);
  });
});

describe('main workflows', () => {
  it('a mentee signs in with a demo account, sends a chat message and sees it', async () => {
    const user = userEvent.setup();
    renderApp('/signin');
    const demo = screen.getByText(/Ерлан Сапаров/).closest('li')!;
    await user.click(within(demo).getByRole('button'));
    await user.click(screen.getAllByRole('button', { name: 'Войти' }).at(-1)!);
    expect(await screen.findByRole('heading', { level: 1, name: /Здравствуйте, Ерлан/ })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Чат' }));
    const box = await screen.findByPlaceholderText('Напишите сообщение…');
    await user.type(box, 'Спасибо за помощь с резюме!');
    await user.click(screen.getByRole('button', { name: 'Отправить' }));
    expect(await screen.findByText('Спасибо за помощь с резюме!')).toBeInTheDocument();
  });

  it('warns before sending contact details in chat', async () => {
    const user = userEvent.setup();
    localStorage.setItem('msap.session', 'e1');
    renderApp('/chat');
    const box = await screen.findByPlaceholderText('Напишите сообщение…');
    await user.type(box, 'Мой номер +7 701 123 45 67');
    await user.click(screen.getByRole('button', { name: 'Отправить' }));
    expect(await screen.findByText(/Похоже, в сообщении есть номер телефона/)).toBeInTheDocument();
  });

  it('a coordinator creates a pair from the recommendations after confirming', async () => {
    const user = userEvent.setup();
    localStorage.setItem('msap.session', 'c1');
    const { api } = renderApp('/matching?mentee=e6');
    const buttons = await screen.findAllByRole('button', { name: 'Создать пару' });
    await user.click(buttons[0]);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Создать пару' }));
    expect(await screen.findByText('Пара создана', { selector: 'strong' })).toBeInTheDocument();
    expect((await api.listMenteesWithoutPair()).some((m) => m.userId === 'e6')).toBe(false);
  });

  it('a coordinator cannot reject an application without a comment', async () => {
    const user = userEvent.setup();
    localStorage.setItem('msap.session', 'c1');
    renderApp('/applications');
    const review = await screen.findAllByRole('button', { name: 'Рассмотреть' });
    await user.click(review[0]);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Отклонить' }));
    expect(within(dialog).getByText('Добавьте комментарий (не короче 5 символов).')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Комментарий к решению/), 'Справка нечитаема');
    await user.click(within(dialog).getByRole('button', { name: 'Отклонить' }));
    await waitFor(() => expect(within(dialog).getByText('Справка нечитаема')).toBeInTheDocument());
  });

  it('the mentor application keeps entered data when the language changes and validates each step', async () => {
    const user = userEvent.setup();
    renderApp('/apply');
    await user.type(screen.getByLabelText(/Имя и фамилия/), 'Гульмира Ахметова');
    await switchLanguage(user, 'English');
    expect(screen.getByLabelText(/Full name/)).toHaveValue('Гульмира Ахметова');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Enter an email like name@example.kz.')).toBeInTheDocument();
  });

  it('blocks self-registration under 18 with an explanation', async () => {
    const user = userEvent.setup();
    renderApp('/signin');
    await user.click(screen.getByRole('tab', { name: 'Регистрация' }));
    await user.type(screen.getByLabelText(/Имя и фамилия/), 'Тест Тестов');
    await user.type(screen.getByLabelText(/^Email/), 'test@example.kz');
    const d = new Date();
    d.setFullYear(d.getFullYear() - 15);
    await user.type(screen.getByLabelText(/Дата рождения/), d.toISOString().slice(0, 10));
    await user.type(screen.getByLabelText(/^Пароль/), 'secret123');
    await user.type(screen.getByLabelText(/Повторите пароль/), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
    expect(screen.getByText(/Вам ещё нет 18 лет/)).toBeInTheDocument();
  });

  it('role-restricted pages are not available to other roles', async () => {
    localStorage.setItem('msap.session', 'e1');
    renderApp('/applications');
    expect(await screen.findByRole('heading', { name: 'Раздел недоступен' })).toBeInTheDocument();
  });
});
