import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../src/App';
import { I18nProvider } from '../src/i18n/I18nProvider';

beforeEach(() => localStorage.clear());

function renderApp(path: string) {
  render(<I18nProvider initialLang="ru"><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></I18nProvider>);
}

describe('app shell', () => {
  it('opens sign-in from the start page, with a link to mentor registration', async () => {
    const user = userEvent.setup();
    renderApp('/');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Путеводная звезда');
    await user.click(screen.getByRole('link', { name: 'Стать наставником' }));
    expect(screen.getByLabelText(/^Фамилия/)).toBeInTheDocument();
  });

  it('shows a not-found page for an unknown address', () => {
    renderApp('/unknown');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Такой планеты нет');
  });

  it('keeps entered data and errors when the language changes', async () => {
    const user = userEvent.setup();
    renderApp('/apply');
    await user.type(screen.getByLabelText(/^Фамилия/), 'Ахметова');
    await user.click(screen.getByRole('button', { name: /Язык/ }));
    await user.click(screen.getByRole('menuitemradio', { name: /English/ }));
    expect(screen.getByLabelText(/^Last name/)).toHaveValue('Ахметова');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Enter a Kazakhstan number, for example +7 701 123 45 67.')).toBeInTheDocument();
  });
});
