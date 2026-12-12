import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import ru from '../locales/ru.json';
import kk from '../locales/kk.json';
import en from '../locales/en.json';
import { formatMessage, type Params } from './format';
import { intlSupportsKazakh, kkDate, kkRelative, kkWeekday } from './kazakhDates';

export const LANGUAGES = [
  { code: 'ru', short: 'RU', name: 'Русский', intl: 'ru-RU' },
  { code: 'kk', short: 'KZ', name: 'Қазақша', intl: 'kk-KZ' },
  { code: 'en', short: 'EN', name: 'English', intl: 'en-GB' },
] as const;

export type Lang = (typeof LANGUAGES)[number]['code'];
export type MessageKey = keyof typeof ru;

const DICTIONARIES: Record<Lang, Record<string, string>> = { ru, kk, en };
export const STORAGE_KEY = 'msap.lang';
const DEFAULT_LANG: Lang = 'ru';

function isLang(value: unknown): value is Lang {
  return LANGUAGES.some((l) => l.code === value);
}

/** Saved choice first, then a supported browser language, otherwise Russian. */
export function detectInitialLanguage(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage blocked: fall through */
  }
  const browser = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  for (const tag of browser) {
    const base = tag?.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return DEFAULT_LANG;
}

interface I18nValue {
  lang: Lang;
  intlLocale: string;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, params?: Params) => string;
  formatDate: (value: string | Date, options?: Intl.DateTimeFormatOptions) => string;
  formatDateTime: (value: string | Date) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatRelative: (value: string | Date) => string;
  weekdayName: (index: number) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children, initialLang }: { children: ReactNode; initialLang?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => initialLang ?? detectInitialLanguage());
  const intlLocale = LANGUAGES.find((l) => l.code === lang)!.intl;

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* the choice still applies for this visit */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18nValue>(() => {
    const dict = DICTIONARIES[lang];
    const t = (key: MessageKey, params?: Params) => {
      const message = dict[key] ?? DICTIONARIES.ru[key];
      if (message === undefined) {
        if (import.meta.env.DEV) console.warn(`Missing translation key: ${key}`);
        return key;
      }
      return formatMessage(message, intlLocale, params);
    };
    const toDate = (v: string | Date) => (v instanceof Date ? v : new Date(v));
    // Kazakh dates fall back to our own formatter when the browser lacks Kazakh Intl data.
    const kkFallback = lang === 'kk' && !intlSupportsKazakh();
    const dateTimeOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
    const relative = (n: number, unit: 'minute' | 'hour' | 'day') =>
      kkFallback ? kkRelative(n, unit) : new Intl.RelativeTimeFormat(intlLocale, { numeric: 'auto' }).format(n, unit);
    return {
      lang,
      intlLocale,
      setLang,
      t,
      formatDate: (v, options = { day: 'numeric', month: 'long', year: 'numeric' }) =>
        kkFallback ? kkDate(toDate(v), options) : new Intl.DateTimeFormat(intlLocale, options).format(toDate(v)),
      formatDateTime: (v) =>
        kkFallback ? kkDate(toDate(v), dateTimeOptions) : new Intl.DateTimeFormat(intlLocale, dateTimeOptions).format(toDate(v)),
      formatNumber: (v, options) => new Intl.NumberFormat(intlLocale, options).format(v),
      formatRelative: (v) => {
        const minutes = Math.round((toDate(v).getTime() - Date.now()) / 60000);
        if (Math.abs(minutes) < 60) return relative(minutes, 'minute');
        const hours = Math.round(minutes / 60);
        if (Math.abs(hours) < 24) return relative(hours, 'hour');
        return relative(Math.round(hours / 24), 'day');
      },
      // 0 = Monday. 2024-01-01 was a Monday.
      weekdayName: (index) =>
        kkFallback ? kkWeekday(index) : new Intl.DateTimeFormat(intlLocale, { weekday: 'short' }).format(new Date(2024, 0, 1 + index)),
    };
  }, [lang, intlLocale, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
