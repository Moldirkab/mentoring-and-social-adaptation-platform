import { describe, expect, it, beforeEach } from 'vitest';
// @ts-expect-error plain ESM helper without type declarations
import { checkTranslations, loadLocales, placeholders } from '../scripts/i18n-lib.mjs';
import { formatMessage } from '../src/i18n/format';
import { detectInitialLanguage, STORAGE_KEY } from '../src/i18n/I18nProvider';

describe('translation dictionaries', () => {
  it('ru, kk and en have identical keys, matching placeholders, and cover every key used in the code', () => {
    expect(checkTranslations()).toEqual([]);
  });

  it('has no value left untranslated in kk or en (identical to ru) except names and codes', () => {
    const { ru, kk, en } = loadLocales();
    const allowed = new Set(['fields.email', 'nav.chat', 'chat.title', 'pairs.viewChat', 'interest.sport', 'interest.music', 'format.online',
      'city.almaty', 'city.astana', 'city.shymkent', 'actions.send', 'notification.application_submitted', 'nav.profile', 'profile.title', 'prototype.badge', 'fields.phone']);
    const same = Object.keys(ru).filter((k) => !allowed.has(k) && (kk[k] === ru[k] || en[k] === ru[k]));
    expect(same).toEqual([]);
  });

  it('extracts placeholders including plural variables', () => {
    expect(placeholders('{count, plural, one {# day} other {# days}} for {name}')).toEqual(['count', 'name']);
  });
});

describe('formatMessage', () => {
  const days = '{count, plural, one {# день} few {# дня} many {# дней} other {# дня}}';
  it('uses Russian plural forms', () => {
    expect(formatMessage(days, 'ru-RU', { count: 1 })).toBe('1 день');
    expect(formatMessage(days, 'ru-RU', { count: 3 })).toBe('3 дня');
    expect(formatMessage(days, 'ru-RU', { count: 14 })).toBe('14 дней');
    expect(formatMessage(days, 'ru-RU', { count: 21 })).toBe('21 день');
  });
  it('uses English plural forms and exact matches', () => {
    const msg = '{count, plural, =0 {none} one {# item} other {# items}}';
    expect(formatMessage(msg, 'en-GB', { count: 0 })).toBe('none');
    expect(formatMessage(msg, 'en-GB', { count: 1 })).toBe('1 item');
    expect(formatMessage(msg, 'en-GB', { count: 1200 })).toBe('1,200 items');
  });
  it('interpolates names without translating them', () => {
    expect(formatMessage('Сәлеметсіз бе, {name}!', 'kk-KZ', { name: 'Ерлан' })).toBe('Сәлеметсіз бе, Ерлан!');
  });
});

describe('initial language', () => {
  beforeEach(() => localStorage.clear());
  const setBrowser = (langs: string[]) => Object.defineProperty(navigator, 'languages', { value: langs, configurable: true });

  it('defaults to Russian when nothing is known', () => {
    setBrowser(['de-DE', 'fr']);
    expect(detectInitialLanguage()).toBe('ru');
  });
  it('uses a supported browser language', () => {
    setBrowser(['kk-KZ', 'ru']);
    expect(detectInitialLanguage()).toBe('kk');
  });
  it('prefers the saved choice over the browser', () => {
    setBrowser(['en-US']);
    localStorage.setItem(STORAGE_KEY, 'kk');
    expect(detectInitialLanguage()).toBe('kk');
  });
  it('ignores an invalid saved value', () => {
    setBrowser(['de']);
    localStorage.setItem(STORAGE_KEY, 'xx');
    expect(detectInitialLanguage()).toBe('ru');
  });
});
