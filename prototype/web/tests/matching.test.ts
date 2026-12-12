import { describe, expect, it } from 'vitest';
import { recommendMentors, passesHardFilters, containsContactDetails, ageOn, DEFAULT_WEIGHTS } from '../src/api/matching';
import { createSeed } from '../src/api/seed';

const seed = createSeed(new Date('2026-10-22T10:00:00Z'));
const mentee = (id: string) => seed.mentees.find((m) => m.userId === id)!;

describe('matching', () => {
  it('returns at most 5 candidates that pass the hard filters, best first', () => {
    const results = recommendMentors(mentee('e6'), seed.mentors, DEFAULT_WEIGHTS, seed.pairs);
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(5);
    for (const r of results) expect(passesHardFilters(mentee('e6'), r.mentor, seed.pairs)).toBe(true);
    const totals = results.map((r) => r.total);
    expect([...totals].sort((a, b) => b - a)).toEqual(totals);
  });

  it('excludes mentors who reached their pair limit', () => {
    const full = { ...seed.mentors[0], pairLimit: 1 };
    expect(passesHardFilters(mentee('e6'), full, seed.pairs)).toBe(false);
  });

  it('excludes mentors in another city who do not meet online', () => {
    const offlineElsewhere = { ...seed.mentors[0], city: 'karaganda' as const, formats: ['offline' as const] };
    expect(passesHardFilters(mentee('e6'), offlineElsewhere, [])).toBe(false);
  });

  it('changes the ranking when the coordinator changes the weights', () => {
    const byInterest = recommendMentors(mentee('e6'), seed.mentors, { interests: 100, city: 0, availability: 0, preferences: 0 }, seed.pairs);
    const byTime = recommendMentors(mentee('e6'), seed.mentors, { interests: 0, city: 0, availability: 100, preferences: 0 }, seed.pairs);
    expect(byInterest[0].criteria.interests).toBe(Math.max(...byInterest.map((r) => r.criteria.interests)));
    expect(byTime[0].criteria.availability).toBe(Math.max(...byTime.map((r) => r.criteria.availability)));
  });
});

describe('contact details warning', () => {
  it.each(['напиши мне +7 701 123 45 67', 'мой ник @erlan_2007', 'https://t.me/someone', 'wa.me/77011234567'])('flags "%s"', (text) => {
    expect(containsContactDetails(text)).toBe(true);
  });
  it('does not flag ordinary text', () => {
    expect(containsContactDetails('Встретимся в субботу в 15:00 у библиотеки, кабинет 204')).toBe(false);
  });
});

describe('age', () => {
  it('counts full years', () => {
    expect(ageOn('2008-10-23', new Date('2026-10-22'))).toBe(17);
    expect(ageOn('2008-10-22', new Date('2026-10-22'))).toBe(18);
  });
});
