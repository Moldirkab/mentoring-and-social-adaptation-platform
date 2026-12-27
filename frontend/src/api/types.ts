// Fixed vocabularies. They are stored as ids; their labels live in the locale files.

/** Roles of the Identity & Vetting service. */
export const ROLES = [
  'MENTEE_MINOR', 'MENTEE_GRADUATE', 'GRADUATE_CANDIDATE', 'MENTOR_CANDIDATE', 'MENTOR', 'NGO_COORDINATOR', 'ORPHANAGE_STAFF', 'GUARDIANSHIP_OFFICER', 'SYSTEM_ADMIN',
] as const;
export type Role = (typeof ROLES)[number];

export const CITIES = ['almaty', 'astana', 'shymkent', 'karaganda'] as const;
export type City = (typeof CITIES)[number];

export const INTERESTS = ['it', 'sport', 'art', 'music', 'cooking', 'languages', 'business', 'science', 'reading', 'nature'] as const;
export type Interest = (typeof INTERESTS)[number];

export const DAY_PARTS = ['morning', 'afternoon', 'evening'] as const;
export type DayPart = (typeof DAY_PARTS)[number];
/** Availability slot, e.g. "0-evening" = Monday evening (0 = Monday). */
export type Slot = `${0 | 1 | 2 | 3 | 4 | 5 | 6}-${DayPart}`;
