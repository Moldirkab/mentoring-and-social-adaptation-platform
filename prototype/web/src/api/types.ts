// Domain types follow docs/DATABASE_DESIGN.md (proposed logical model).
// Fixed vocabularies are stored as ids; their labels live in the locale files.

export const ROLES = ['mentee', 'mentor', 'coordinator'] as const;
export type Role = (typeof ROLES)[number];

export const CITIES = ['almaty', 'astana', 'shymkent', 'karaganda'] as const;
export type City = (typeof CITIES)[number];

export const INTERESTS = ['it', 'sport', 'art', 'music', 'cooking', 'languages', 'business', 'science', 'reading', 'nature'] as const;
export type Interest = (typeof INTERESTS)[number];

export const FORMATS = ['online', 'offline'] as const;
export type MeetingFormat = (typeof FORMATS)[number];

export const DAY_PARTS = ['morning', 'afternoon', 'evening'] as const;
export type DayPart = (typeof DAY_PARTS)[number];
/** Availability slot, e.g. "0-evening" = Monday evening (0 = Monday). */
export type Slot = `${0 | 1 | 2 | 3 | 4 | 5 | 6}-${DayPart}`;

export const APPLICATION_STATUSES = ['submitted', 'approved', 'rejected'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const PAIR_STATUSES = ['active', 'paused', 'ended'] as const;
export type PairStatus = (typeof PAIR_STATUSES)[number];

export const MEETING_STATUSES = ['proposed', 'confirmed', 'held', 'cancelled', 'missed'] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export const COMPLAINT_STATUSES = ['new', 'in_progress', 'resolved'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const COMPLAINT_CATEGORIES = ['safety', 'behaviour', 'no_contact', 'other'] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const TRACKS = ['finance', 'housing', 'documents', 'work'] as const;
export type TrackId = (typeof TRACKS)[number];
export const LESSONS_PER_TRACK = 4;

export const NOTIFICATION_KINDS = [
  'pair_created', 'pair_paused', 'pair_ended', 'meeting_proposed', 'meeting_confirmed', 'meeting_declined',
  'meeting_cancelled', 'application_submitted', 'application_approved', 'application_rejected',
  'complaint_new', 'message_new', 'note_concern',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
/** Safety notifications cannot be switched off (FR-12). */
export const SAFETY_KINDS: NotificationKind[] = ['complaint_new', 'note_concern'];

export type Gender = 'female' | 'male';
export type Lang = 'ru' | 'kk' | 'en';

export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
  city: City;
  about: string;
  interests: Interest[];
  language: Lang | null;
  emailNotifications: boolean;
}

export interface MentorProfile {
  userId: string;
  name: string;
  gender: Gender;
  city: City;
  interests: Interest[];
  formats: MeetingFormat[];
  availability: Slot[];
  pairLimit: number;
  about: string;
}

export interface MenteeProfile {
  userId: string;
  name: string;
  birthDate: string;
  city: City;
  interests: Interest[];
  availability: Slot[];
  preferredFormat: MeetingFormat | 'any';
  preferredMentorGender: Gender | 'any';
  guardianConsent: boolean;
}

export interface MentorApplication {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: City;
  gender: Gender;
  formats: MeetingFormat[];
  interests: Interest[];
  availability: Slot[];
  experience: string;
  motivation: string;
  certificateFileName: string;
  status: ApplicationStatus;
  submittedAt: string;
  decision?: { comment: string; by: string; at: string };
}

export interface Pair {
  id: string;
  mentorId: string;
  menteeId: string;
  status: PairStatus;
  createdAt: string;
  endedReason?: string;
}

export interface Message {
  id: string;
  pairId: string;
  senderId: string;
  text: string;
  sentAt: string;
  hidden: boolean;
}

export interface MeetingNote {
  topic: string;
  outcome: string;
  concern: string;
  shared: boolean;
}

export interface Meeting {
  id: string;
  pairId: string;
  proposedBy: string;
  startsAt: string;
  durationMin: number;
  format: MeetingFormat;
  location: string;
  status: MeetingStatus;
  note?: MeetingNote;
  feedback?: { rating: number; comment: string };
}

export interface Complaint {
  id: string;
  pairId: string | null;
  authorId: string;
  category: ComplaintCategory;
  text: string;
  status: ComplaintStatus;
  createdAt: string;
  notes: { text: string; at: string; by: string }[];
}

export interface Goal {
  id: string;
  menteeId: string;
  title: string;
  dueDate: string | null;
  done: boolean;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  kind: NotificationKind;
  params: Record<string, string>;
  createdAt: string;
  read: boolean;
  link: string;
}

export interface MatchWeights {
  interests: number;
  city: number;
  availability: number;
  preferences: number;
}

export interface MatchCriterionScores {
  interests: number;
  city: number;
  availability: number;
  preferences: number;
}

export interface MatchResult {
  mentor: MentorProfile;
  total: number;
  criteria: MatchCriterionScores;
  sharedInterests: Interest[];
  activePairs: number;
}

export interface PairSummary {
  pair: Pair;
  mentorName: string;
  menteeName: string;
  lastContact: string | null;
  inactiveDays: number | null;
  openComplaints: number;
}

export interface NewApplication extends Omit<MentorApplication, 'id' | 'status' | 'submittedAt' | 'decision'> {}

export interface NewMeeting {
  pairId: string;
  startsAt: string;
  durationMin: number;
  format: MeetingFormat;
  location: string;
}
