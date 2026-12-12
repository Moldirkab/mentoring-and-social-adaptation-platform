// Mock implementation of the platform API.
//
// It keeps all data in this browser's localStorage and adds a short delay so
// loading states are visible. Nothing is sent to a server and no email is
// delivered. A REST client implementing the same `Api` interface replaces it
// once the backend (NestJS or FastAPI, not decided yet) exists.
import { createSeed, DEMO_PASSWORD, STORE_VERSION, type Store } from './seed';
import { recommendMentors, ageOn } from './matching';
import type {
  ApplicationStatus, Complaint, ComplaintCategory, ComplaintStatus, Goal, MatchResult, MatchWeights, Meeting, MeetingNote,
  MenteeProfile, MentorApplication, MentorProfile, Message, NewApplication, NewMeeting, Notification, NotificationKind,
  Pair, PairStatus, PairSummary, TrackId, User,
} from './types';

export class ApiError extends Error {
  constructor(public code: 'network' | 'invalid_credentials' | 'not_found' | 'forbidden' | 'conflict') {
    super(code);
  }
}

const STORE_KEY = 'msap.demo-data';
const ERRORS_KEY = 'msap.simulate-errors';
const INACTIVE_DAYS = 14;

export interface PairContext {
  pair: Pair;
  partner: { id: string; name: string; role: 'mentor' | 'mentee' };
  menteeId: string;
  mentorId: string;
}

export class MockApi {
  private store: Store;
  private latency: number;

  constructor(options: { latency?: number; store?: Store } = {}) {
    this.latency = options.latency ?? 350;
    this.store = options.store ?? this.load();
  }

  // ---------- infrastructure ----------

  private load(): Store {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Store;
        if (parsed.version === STORE_VERSION) return parsed;
      }
    } catch {
      /* corrupt or blocked storage: start from the sample data */
    }
    return createSeed();
  }

  private persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.store));
    } catch {
      /* changes stay in memory for this visit */
    }
  }

  get simulateErrors(): boolean {
    try {
      return localStorage.getItem(ERRORS_KEY) === '1';
    } catch {
      return false;
    }
  }

  setSimulateErrors(on: boolean) {
    try {
      if (on) localStorage.setItem(ERRORS_KEY, '1');
      else localStorage.removeItem(ERRORS_KEY);
    } catch {
      /* ignore */
    }
  }

  private async call<T>(fn: () => T, { write = false } = {}): Promise<T> {
    if (this.latency) await new Promise((r) => setTimeout(r, this.latency * (0.6 + Math.random() * 0.8)));
    if (this.simulateErrors) throw new ApiError('network');
    const result = fn();
    if (write) this.persist();
    return structuredClone(result);
  }

  private id(prefix: string) {
    return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }

  private notify(userId: string, kind: NotificationKind, params: Record<string, string>, link: string) {
    this.store.notifications.unshift({ id: this.id('n'), userId, kind, params, createdAt: new Date().toISOString(), read: false, link });
  }

  private userName(id: string) {
    return this.store.users.find((u) => u.id === id)?.name ?? '—';
  }

  private coordinators() {
    return this.store.users.filter((u) => u.role === 'coordinator');
  }

  resetDemoData() {
    this.store = createSeed();
    this.persist();
  }

  // ---------- accounts ----------

  signIn(email: string, password: string): Promise<User> {
    return this.call(() => {
      const user = this.store.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!user || password !== DEMO_PASSWORD) throw new ApiError('invalid_credentials');
      return user;
    });
  }

  getUser(id: string): Promise<User> {
    return this.call(() => {
      const user = this.store.users.find((u) => u.id === id);
      if (!user) throw new ApiError('not_found');
      return user;
    });
  }

  updateProfile(id: string, patch: Partial<Pick<User, 'name' | 'city' | 'about' | 'interests' | 'language' | 'emailNotifications'>>): Promise<User> {
    return this.call(() => {
      const user = this.store.users.find((u) => u.id === id);
      if (!user) throw new ApiError('not_found');
      Object.assign(user, patch);
      const mentee = this.store.mentees.find((m) => m.userId === id);
      if (mentee) Object.assign(mentee, { name: user.name, city: user.city, interests: user.interests });
      const mentor = this.store.mentors.find((m) => m.userId === id);
      if (mentor) Object.assign(mentor, { name: user.name, city: user.city, interests: user.interests, about: user.about });
      return user;
    }, { write: true });
  }

  /** Language sync with the profile. Runs without the artificial delay or error simulation. */
  saveLanguagePreference(id: string, language: User['language']) {
    const user = this.store.users.find((u) => u.id === id);
    if (user) {
      user.language = language;
      this.persist();
    }
  }

  // ---------- mentor applications (FR-03, FR-04) ----------

  listApplications(): Promise<MentorApplication[]> {
    return this.call(() => this.store.applications);
  }

  submitApplication(input: NewApplication): Promise<MentorApplication> {
    return this.call(() => {
      const duplicate = this.store.applications.some(
        (a) => a.email.toLowerCase() === input.email.toLowerCase() && a.status === 'submitted',
      );
      if (duplicate) throw new ApiError('conflict');
      const application: MentorApplication = { ...input, id: this.id('a'), status: 'submitted', submittedAt: new Date().toISOString() };
      this.store.applications.unshift(application);
      for (const c of this.coordinators()) this.notify(c.id, 'application_submitted', { name: input.name }, '/applications');
      return application;
    }, { write: true });
  }

  decideApplication(id: string, status: Exclude<ApplicationStatus, 'submitted'>, comment: string, byUserId: string): Promise<MentorApplication> {
    return this.call(() => {
      const app = this.store.applications.find((a) => a.id === id);
      if (!app) throw new ApiError('not_found');
      if (app.status !== 'submitted') throw new ApiError('conflict');
      app.status = status;
      app.decision = { comment, by: this.userName(byUserId), at: new Date().toISOString() };
      if (status === 'approved') {
        const userId = this.id('m');
        this.store.users.push({
          id: userId, role: 'mentor', name: app.name, email: app.email, city: app.city, interests: app.interests,
          about: app.experience, language: null, emailNotifications: true,
        });
        this.store.mentors.push({
          userId, name: app.name, gender: app.gender, city: app.city, interests: app.interests, formats: app.formats,
          availability: app.availability, pairLimit: 2, about: app.experience,
        });
      }
      return app;
    }, { write: true });
  }

  // ---------- matching and pairs (FR-05, FR-06, FR-11, FR-21..FR-24) ----------

  listMentors(): Promise<(MentorProfile & { activePairs: number })[]> {
    return this.call(() =>
      this.store.mentors.map((m) => ({
        ...m,
        activePairs: this.store.pairs.filter((p) => p.mentorId === m.userId && p.status !== 'ended').length,
      })),
    );
  }

  listMenteesWithoutPair(): Promise<(MenteeProfile & { age: number })[]> {
    return this.call(() =>
      this.store.mentees
        .filter((m) => !this.store.pairs.some((p) => p.menteeId === m.userId && p.status !== 'ended'))
        .map((m) => ({ ...m, age: ageOn(m.birthDate) })),
    );
  }

  getWeights(): Promise<MatchWeights> {
    return this.call(() => this.store.weights);
  }

  saveWeights(weights: MatchWeights): Promise<MatchWeights> {
    return this.call(() => {
      this.store.weights = { ...weights };
      return this.store.weights;
    }, { write: true });
  }

  recommend(menteeId: string, weights: MatchWeights): Promise<MatchResult[]> {
    return this.call(() => {
      const mentee = this.store.mentees.find((m) => m.userId === menteeId);
      if (!mentee) throw new ApiError('not_found');
      return recommendMentors(mentee, this.store.mentors, weights, this.store.pairs);
    });
  }

  createPair(menteeId: string, mentorId: string): Promise<Pair> {
    return this.call(() => {
      if (this.store.pairs.some((p) => p.menteeId === menteeId && p.status !== 'ended')) throw new ApiError('conflict');
      const pair: Pair = { id: this.id('p'), menteeId, mentorId, status: 'active', createdAt: new Date().toISOString() };
      this.store.pairs.push(pair);
      this.notify(menteeId, 'pair_created', { name: this.userName(mentorId) }, '/chat');
      this.notify(mentorId, 'pair_created', { name: this.userName(menteeId) }, '/chat');
      return pair;
    }, { write: true });
  }

  setPairStatus(pairId: string, status: PairStatus, reason = ''): Promise<Pair> {
    return this.call(() => {
      const pair = this.store.pairs.find((p) => p.id === pairId);
      if (!pair) throw new ApiError('not_found');
      if (pair.status === 'ended') throw new ApiError('conflict');
      pair.status = status;
      if (status === 'ended') pair.endedReason = reason;
      const kind: NotificationKind | null = status === 'paused' ? 'pair_paused' : status === 'ended' ? 'pair_ended' : null;
      if (kind) {
        this.notify(pair.menteeId, kind, { name: this.userName(pair.mentorId) }, '/');
        this.notify(pair.mentorId, kind, { name: this.userName(pair.menteeId) }, '/');
      }
      return pair;
    }, { write: true });
  }

  listPairSummaries(): Promise<PairSummary[]> {
    return this.call(() =>
      this.store.pairs.map((pair) => {
        const times = [
          ...this.store.messages.filter((m) => m.pairId === pair.id).map((m) => m.sentAt),
          ...this.store.meetings.filter((m) => m.pairId === pair.id && m.status === 'held').map((m) => m.startsAt),
        ].sort();
        const lastContact = times.at(-1) ?? null;
        const inactiveDays = lastContact ? Math.floor((Date.now() - new Date(lastContact).getTime()) / 86_400_000) : null;
        return {
          pair,
          mentorName: this.userName(pair.mentorId),
          menteeName: this.userName(pair.menteeId),
          lastContact,
          inactiveDays,
          openComplaints: this.store.complaints.filter((c) => c.pairId === pair.id && c.status !== 'resolved').length,
        };
      }),
    );
  }

  /** The pair a mentee or mentor currently takes part in (mentors may have several; the newest is used). */
  getPairForUser(userId: string): Promise<PairContext | null> {
    return this.call(() => {
      const pairs = this.store.pairs
        .filter((p) => (p.menteeId === userId || p.mentorId === userId) && p.status !== 'ended')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const pair = pairs[0];
      if (!pair) return null;
      const partnerId = pair.menteeId === userId ? pair.mentorId : pair.menteeId;
      return {
        pair,
        partner: { id: partnerId, name: this.userName(partnerId), role: pair.menteeId === userId ? 'mentor' : 'mentee' },
        menteeId: pair.menteeId,
        mentorId: pair.mentorId,
      } satisfies PairContext;
    });
  }

  isInactive(days: number | null) {
    return days !== null && days >= INACTIVE_DAYS;
  }

  // ---------- chat (FR-07, FR-08, FR-25, FR-26) ----------

  listMessages(pairId: string): Promise<Message[]> {
    return this.call(() => this.store.messages.filter((m) => m.pairId === pairId).sort((a, b) => a.sentAt.localeCompare(b.sentAt)));
  }

  sendMessage(pairId: string, senderId: string, text: string): Promise<Message> {
    return this.call(() => {
      const pair = this.store.pairs.find((p) => p.id === pairId);
      if (!pair || (pair.menteeId !== senderId && pair.mentorId !== senderId)) throw new ApiError('forbidden');
      if (pair.status !== 'active') throw new ApiError('conflict');
      const message: Message = { id: this.id('x'), pairId, senderId, text, sentAt: new Date().toISOString(), hidden: false };
      this.store.messages.push(message);
      const to = pair.menteeId === senderId ? pair.mentorId : pair.menteeId;
      this.notify(to, 'message_new', { name: this.userName(senderId) }, '/chat');
      return message;
    }, { write: true });
  }

  setMessageHidden(messageId: string, hidden: boolean): Promise<Message> {
    return this.call(() => {
      const m = this.store.messages.find((x) => x.id === messageId);
      if (!m) throw new ApiError('not_found');
      m.hidden = hidden;
      return m;
    }, { write: true });
  }

  userNames(): Promise<Record<string, string>> {
    return this.call(() => Object.fromEntries(this.store.users.map((u) => [u.id, u.name])));
  }

  // ---------- complaints ----------

  reportProblem(input: { pairId: string | null; authorId: string; category: ComplaintCategory; text: string }): Promise<Complaint> {
    return this.call(() => {
      const complaint: Complaint = { ...input, id: this.id('k'), status: 'new', createdAt: new Date().toISOString(), notes: [] };
      this.store.complaints.unshift(complaint);
      for (const c of this.coordinators()) this.notify(c.id, 'complaint_new', { name: this.userName(input.authorId) }, '/complaints');
      return complaint;
    }, { write: true });
  }

  listComplaints(): Promise<(Complaint & { authorName: string; pairLabel: string | null })[]> {
    return this.call(() =>
      this.store.complaints.map((c) => {
        const pair = this.store.pairs.find((p) => p.id === c.pairId);
        return {
          ...c,
          authorName: this.userName(c.authorId),
          pairLabel: pair ? `${this.userName(pair.mentorId)} — ${this.userName(pair.menteeId)}` : null,
        };
      }),
    );
  }

  updateComplaint(id: string, status: ComplaintStatus, note: string, byUserId: string): Promise<Complaint> {
    return this.call(() => {
      const c = this.store.complaints.find((x) => x.id === id);
      if (!c) throw new ApiError('not_found');
      c.status = status;
      if (note.trim()) c.notes.push({ text: note.trim(), at: new Date().toISOString(), by: this.userName(byUserId) });
      return c;
    }, { write: true });
  }

  // ---------- meetings (FR-09, FR-29..FR-31) ----------

  listMeetings(pairId: string): Promise<Meeting[]> {
    return this.call(() => this.store.meetings.filter((m) => m.pairId === pairId).sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
  }

  proposeMeeting(input: NewMeeting, byUserId: string): Promise<Meeting> {
    return this.call(() => {
      const pair = this.store.pairs.find((p) => p.id === input.pairId);
      if (!pair || pair.status !== 'active') throw new ApiError('conflict');
      const meeting: Meeting = { ...input, id: this.id('g'), proposedBy: byUserId, status: 'proposed' };
      this.store.meetings.push(meeting);
      const to = pair.menteeId === byUserId ? pair.mentorId : pair.menteeId;
      this.notify(to, 'meeting_proposed', { name: this.userName(byUserId) }, '/meetings');
      return meeting;
    }, { write: true });
  }

  private meetingAndPair(id: string) {
    const meeting = this.store.meetings.find((m) => m.id === id);
    const pair = meeting && this.store.pairs.find((p) => p.id === meeting.pairId);
    if (!meeting || !pair) throw new ApiError('not_found');
    return { meeting, pair };
  }

  respondToMeeting(id: string, accept: boolean, byUserId: string): Promise<Meeting> {
    return this.call(() => {
      const { meeting } = this.meetingAndPair(id);
      if (meeting.status !== 'proposed' || meeting.proposedBy === byUserId) throw new ApiError('conflict');
      meeting.status = accept ? 'confirmed' : 'cancelled';
      this.notify(meeting.proposedBy, accept ? 'meeting_confirmed' : 'meeting_declined', { name: this.userName(byUserId) }, '/meetings');
      return meeting;
    }, { write: true });
  }

  cancelMeeting(id: string, byUserId: string): Promise<Meeting> {
    return this.call(() => {
      const { meeting, pair } = this.meetingAndPair(id);
      if (!['proposed', 'confirmed'].includes(meeting.status)) throw new ApiError('conflict');
      meeting.status = 'cancelled';
      const to = pair.menteeId === byUserId ? pair.mentorId : pair.menteeId;
      this.notify(to, 'meeting_cancelled', { name: this.userName(byUserId) }, '/meetings');
      return meeting;
    }, { write: true });
  }

  recordMeetingOutcome(id: string, held: boolean, note: MeetingNote | null): Promise<Meeting> {
    return this.call(() => {
      const { meeting } = this.meetingAndPair(id);
      if (meeting.status !== 'confirmed') throw new ApiError('conflict');
      meeting.status = held ? 'held' : 'missed';
      if (note) meeting.note = note;
      if (note?.concern.trim()) {
        for (const c of this.coordinators()) this.notify(c.id, 'note_concern', { name: this.userName(meeting.proposedBy) }, '/pairs');
      }
      return meeting;
    }, { write: true });
  }

  leaveFeedback(id: string, rating: number, comment: string): Promise<Meeting> {
    return this.call(() => {
      const { meeting } = this.meetingAndPair(id);
      if (meeting.status !== 'held') throw new ApiError('conflict');
      meeting.feedback = { rating, comment };
      return meeting;
    }, { write: true });
  }

  // ---------- goals and skill tracks (FR-10) ----------

  listGoals(menteeId: string): Promise<Goal[]> {
    return this.call(() => this.store.goals.filter((g) => g.menteeId === menteeId));
  }

  saveGoal(menteeId: string, input: { id?: string; title: string; dueDate: string | null }): Promise<Goal> {
    return this.call(() => {
      if (input.id) {
        const g = this.store.goals.find((x) => x.id === input.id && x.menteeId === menteeId);
        if (!g) throw new ApiError('not_found');
        g.title = input.title;
        g.dueDate = input.dueDate;
        return g;
      }
      const goal: Goal = { id: this.id('o'), menteeId, title: input.title, dueDate: input.dueDate, done: false, createdAt: new Date().toISOString() };
      this.store.goals.push(goal);
      return goal;
    }, { write: true });
  }

  setGoalDone(id: string, done: boolean): Promise<Goal> {
    return this.call(() => {
      const g = this.store.goals.find((x) => x.id === id);
      if (!g) throw new ApiError('not_found');
      g.done = done;
      return g;
    }, { write: true });
  }

  deleteGoal(id: string): Promise<void> {
    return this.call(() => {
      this.store.goals = this.store.goals.filter((g) => g.id !== id);
    }, { write: true });
  }

  getTrackProgress(menteeId: string): Promise<Partial<Record<TrackId, number[]>>> {
    return this.call(() => this.store.progress[menteeId] ?? {});
  }

  setLessonDone(menteeId: string, track: TrackId, lesson: number, done: boolean): Promise<Partial<Record<TrackId, number[]>>> {
    return this.call(() => {
      const progress = (this.store.progress[menteeId] ??= {});
      const set = new Set(progress[track] ?? []);
      if (done) set.add(lesson);
      else set.delete(lesson);
      progress[track] = [...set].sort();
      return progress;
    }, { write: true });
  }

  // ---------- notifications (FR-12, FR-32) ----------

  listNotifications(userId: string): Promise<Notification[]> {
    return this.call(() =>
      this.store.notifications.filter((n) => n.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }

  /** Unread count for the header badge. Reads directly, without delay, so the badge never flickers. */
  unreadCount(userId: string): number {
    return this.store.notifications.filter((n) => n.userId === userId && !n.read).length;
  }

  markNotificationsRead(userId: string, ids: string[] | 'all'): Promise<void> {
    return this.call(() => {
      for (const n of this.store.notifications) {
        if (n.userId === userId && (ids === 'all' || ids.includes(n.id))) n.read = true;
      }
    }, { write: true });
  }
}

export type Api = MockApi;
