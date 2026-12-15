import { describe, expect, it } from 'vitest';
import { kkDate, kkRelative, kkWeekday } from '../src/i18n/kazakhDates';

describe('Kazakh date fallback', () => {
  const d = new Date(2026, 9, 22, 15, 5);
  it('formats long and short dates', () => {
    expect(kkDate(d, { day: 'numeric', month: 'long', year: 'numeric' })).toBe('22 қазан 2026 ж.');
    expect(kkDate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })).toBe('22 қаз., 15:05');
  });
  it('names weekdays starting on Monday', () => {
    expect(kkWeekday(0)).toBe('дс');
    expect(kkWeekday(6)).toBe('жс');
  });
  it('formats relative time', () => {
    expect(kkRelative(-1, 'day')).toBe('кеше');
    expect(kkRelative(-3, 'day')).toBe('3 күн бұрын');
    expect(kkRelative(2, 'hour')).toBe('2 сағаттан кейін');
  });
});
