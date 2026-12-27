// Kazakh date formatting for browsers whose Intl data has no Kazakh locale
// (for example some Chromium builds, which silently fall back to English).
// Formats follow CLDR "kk": 24-hour time, "22 қазан 2026 ж.".

const MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
const MONTHS_SHORT = ['қаң.', 'ақп.', 'нау.', 'сәу.', 'мам.', 'мау.', 'шіл.', 'там.', 'қыр.', 'қаз.', 'қар.', 'жел.'];
/** Monday first, as used by the availability grid. */
const WEEKDAYS_SHORT = ['дс', 'сс', 'ср', 'бс', 'жм', 'сб', 'жс'];

let cached: boolean | null = null;

/** True when the browser's Intl really formats Kazakh. */
export function intlSupportsKazakh(): boolean {
  if (cached === null) {
    try {
      cached = new Intl.DateTimeFormat('kk-KZ', { month: 'long' }).format(new Date(2024, 9, 15)).includes('қазан');
    } catch {
      cached = false;
    }
  }
  return cached;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function kkDate(d: Date, options: Intl.DateTimeFormatOptions): string {
  const parts: string[] = [];
  if (options.day) parts.push(String(d.getDate()));
  if (options.month) parts.push(options.month === 'long' ? MONTHS[d.getMonth()] : MONTHS_SHORT[d.getMonth()]);
  if (options.year) parts.push(`${d.getFullYear()} ж.`);
  let out = parts.join(' ');
  if (options.hour) out += `${out ? ', ' : ''}${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return out;
}

export function kkWeekday(mondayIndex: number): string {
  return WEEKDAYS_SHORT[mondayIndex];
}

export function kkRelative(value: number, unit: 'minute' | 'hour' | 'day'): string {
  if (unit === 'day' && value === 0) return 'бүгін';
  if (unit === 'day' && value === -1) return 'кеше';
  if (unit === 'day' && value === 1) return 'ертең';
  if (unit === 'minute' && value === 0) return 'қазір';
  const n = Math.abs(value);
  if (value < 0) return `${n} ${{ minute: 'минут', hour: 'сағат', day: 'күн' }[unit]} бұрын`;
  return `${n} ${{ minute: 'минуттан', hour: 'сағаттан', day: 'күннен' }[unit]} кейін`;
}
