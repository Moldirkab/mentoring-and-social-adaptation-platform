// Weighted, explainable mentor recommendation (FR-05, FR-23, FR-24).
// Pure functions so the ranking can be unit-tested and later moved to the server.
import type { MatchResult, MatchWeights, MenteeProfile, MentorProfile, Pair } from './types';

export const DEFAULT_WEIGHTS: MatchWeights = { interests: 40, city: 20, availability: 25, preferences: 15 };
export const TOP_N = 5;

export function activePairCount(mentorId: string, pairs: Pair[]): number {
  return pairs.filter((p) => p.mentorId === mentorId && p.status !== 'ended').length;
}

/** Hard filters from FR-23. Every mentor passed in is already approved and in the same organisation. */
export function passesHardFilters(mentee: MenteeProfile, mentor: MentorProfile, pairs: Pair[]): boolean {
  const reachable = mentor.city === mentee.city || (mentor.formats.includes('online') && mentee.preferredFormat !== 'offline');
  const overlap = mentor.availability.some((s) => mentee.availability.includes(s));
  return reachable && overlap && activePairCount(mentor.userId, pairs) < mentor.pairLimit;
}

export function scoreMentor(mentee: MenteeProfile, mentor: MentorProfile, weights: MatchWeights, pairs: Pair[]): MatchResult {
  const shared = mentee.interests.filter((i) => mentor.interests.includes(i));
  const interests = mentee.interests.length ? shared.length / mentee.interests.length : 0;
  const city = mentor.city === mentee.city ? 1 : 0.5;
  const overlap = mentee.availability.filter((s) => mentor.availability.includes(s)).length;
  const availability = mentee.availability.length ? Math.min(1, overlap / Math.min(3, mentee.availability.length)) : 0;
  const formatOk = mentee.preferredFormat === 'any' || mentor.formats.includes(mentee.preferredFormat);
  const genderOk = mentee.preferredMentorGender === 'any' || mentee.preferredMentorGender === mentor.gender;
  const preferences = (Number(formatOk) + Number(genderOk)) / 2;

  const criteria = { interests, city, availability, preferences };
  const weightSum = weights.interests + weights.city + weights.availability + weights.preferences;
  const total = weightSum
    ? (weights.interests * interests + weights.city * city + weights.availability * availability + weights.preferences * preferences) / weightSum
    : 0;
  return { mentor, total, criteria, sharedInterests: shared, activePairs: activePairCount(mentor.userId, pairs) };
}

export function recommendMentors(
  mentee: MenteeProfile,
  mentors: MentorProfile[],
  weights: MatchWeights,
  pairs: Pair[],
  limit = TOP_N,
): MatchResult[] {
  return mentors
    .filter((m) => passesHardFilters(mentee, m, pairs))
    .map((m) => scoreMentor(mentee, m, weights, pairs))
    .sort((a, b) => b.total - a.total || a.mentor.name.localeCompare(b.mentor.name))
    .slice(0, limit);
}

/** Phone numbers, messenger handles and links in chat (FR-27). */
export function containsContactDetails(text: string): boolean {
  const phone = /(\+?\d[\d\s\-()]{8,}\d)/;
  const handle = /(^|\s)@[a-z0-9_]{3,}/i;
  const link = /(https?:\/\/|www\.|t\.me\/|wa\.me\/)/i;
  return phone.test(text) || handle.test(text) || link.test(text);
}

export function ageOn(birthDate: string, today = new Date()): number {
  const b = new Date(birthDate);
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}
