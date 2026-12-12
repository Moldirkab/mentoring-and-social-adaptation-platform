import { beforeEach, describe, expect, it } from 'vitest';
import { MockApi, ApiError } from '../src/api/mockApi';
import { createSeed } from '../src/api/seed';

let api: MockApi;
beforeEach(() => {
  localStorage.clear();
  api = new MockApi({ latency: 0, store: createSeed() });
});

describe('mock API', () => {
  it('rejects a wrong password', async () => {
    await expect(api.signIn('erlan@demo.kz', 'nope')).rejects.toBeInstanceOf(ApiError);
  });

  it('creating a pair notifies both participants and removes the mentee from the waiting list', async () => {
    const before = await api.listMenteesWithoutPair();
    expect(before.some((m) => m.userId === 'e6')).toBe(true);
    await api.createPair('e6', 'm6');
    const after = await api.listMenteesWithoutPair();
    expect(after.some((m) => m.userId === 'e6')).toBe(false);
    expect((await api.listNotifications('e6'))[0].kind).toBe('pair_created');
    expect((await api.listNotifications('m6'))[0].kind).toBe('pair_created');
    await expect(api.createPair('e6', 'm3')).rejects.toMatchObject({ code: 'conflict' });
  });

  it('approving an application adds the mentor to the catalogue', async () => {
    const count = (await api.listMentors()).length;
    await api.decideApplication('a1', 'approved', 'Документы в порядке', 'c1');
    expect((await api.listMentors()).length).toBe(count + 1);
    await expect(api.decideApplication('a1', 'rejected', 'again', 'c1')).rejects.toMatchObject({ code: 'conflict' });
  });

  it('a mentee can confirm a meeting the mentor proposed, but not their own', async () => {
    const m = await api.proposeMeeting({ pairId: 'p1', startsAt: new Date(Date.now() + 86400000).toISOString(), durationMin: 60, format: 'offline', location: 'Библиотека' }, 'm1');
    await expect(api.respondToMeeting(m.id, true, 'm1')).rejects.toMatchObject({ code: 'conflict' });
    expect((await api.respondToMeeting(m.id, true, 'e1')).status).toBe('confirmed');
  });

  it('a report reaches the coordinator as a safety notification', async () => {
    await api.reportProblem({ pairId: 'p1', authorId: 'e1', category: 'safety', text: '' });
    const n = await api.listNotifications('c1');
    expect(n[0].kind).toBe('complaint_new');
    expect((await api.listComplaints())[0].status).toBe('new');
  });

  it('flags pairs inactive for 14 days or more', async () => {
    const pairs = await api.listPairSummaries();
    const p3 = pairs.find((p) => p.pair.id === 'p3')!;
    const p1 = pairs.find((p) => p.pair.id === 'p1')!;
    expect(api.isInactive(p3.inactiveDays)).toBe(true);
    expect(api.isInactive(p1.inactiveDays)).toBe(false);
  });

  it('only pair members can send messages', async () => {
    await expect(api.sendMessage('p1', 'e2', 'hi')).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('fails every call while error simulation is on', async () => {
    api.setSimulateErrors(true);
    await expect(api.listApplications()).rejects.toMatchObject({ code: 'network' });
    api.setSimulateErrors(false);
  });

  it('persists writes to localStorage', async () => {
    await api.saveGoal('e1', { title: 'Сдать экзамен', dueDate: null });
    const reloaded = new MockApi({ latency: 0 });
    expect((await reloaded.listGoals('e1')).some((g) => g.title === 'Сдать экзамен')).toBe(true);
  });
});
