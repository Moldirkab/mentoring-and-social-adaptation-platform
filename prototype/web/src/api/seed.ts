// Sample data for the prototype. Names and texts are fictional.
// Dates are relative to the moment the demo data is created, so the
// "inactive for 14+ days" rule (FR-11) always has something to show.
import type {
  Complaint, Goal, Meeting, MenteeProfile, MentorApplication, MentorProfile, Message, Notification, Pair, TrackId, User,
} from './types';
import { DEFAULT_WEIGHTS } from './matching';

export const DEMO_PASSWORD = 'prince2026';

export interface Store {
  version: number;
  users: User[];
  mentors: MentorProfile[];
  mentees: MenteeProfile[];
  applications: MentorApplication[];
  pairs: Pair[];
  messages: Message[];
  meetings: Meeting[];
  complaints: Complaint[];
  goals: Goal[];
  progress: Record<string, Partial<Record<TrackId, number[]>>>;
  notifications: Notification[];
  weights: typeof DEFAULT_WEIGHTS;
}

export const STORE_VERSION = 1;

export function createSeed(now = new Date()): Store {
  const ago = (days: number, hours = 0) => new Date(now.getTime() - (days * 24 + hours) * 3600_000).toISOString();
  const ahead = (days: number, hour = 18) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const yearsAgo = (years: number, extraDays = 40) => {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - years);
    d.setDate(d.getDate() - extraDays);
    return d.toISOString().slice(0, 10);
  };

  const user = (id: string, role: User['role'], name: string, email: string, city: User['city'], interests: User['interests'], about = ''): User => ({
    id, role, name, email, city, interests, about, language: null, emailNotifications: true,
  });

  const users: User[] = [
    user('c1', 'coordinator', 'Айгерим Сейткали', 'aigerim@demo.kz', 'almaty', [], 'Координатор программы наставничества фонда «Жарық».'),
    user('m1', 'mentor', 'Данияр Ахметов', 'daniyar@demo.kz', 'almaty', ['it', 'sport', 'business'], 'Backend-разработчик, люблю футбол и походы.'),
    user('m2', 'mentor', 'Елена Ким', 'elena@demo.kz', 'almaty', ['art', 'languages', 'reading']),
    user('m3', 'mentor', 'Асель Нурланова', 'asel@demo.kz', 'astana', ['business', 'languages', 'it']),
    user('m4', 'mentor', 'Марат Жумабаев', 'marat@demo.kz', 'almaty', ['sport', 'cooking', 'nature']),
    user('m5', 'mentor', 'Ольга Петрова', 'olga@demo.kz', 'almaty', ['music', 'art', 'reading']),
    user('m6', 'mentor', 'Тимур Исаев', 'timur@demo.kz', 'shymkent', ['it', 'science', 'sport']),
    user('m7', 'mentor', 'Жанна Оспанова', 'zhanna@demo.kz', 'almaty', ['cooking', 'business', 'nature']),
    user('m8', 'mentor', 'Руслан Беков', 'ruslan@demo.kz', 'karaganda', ['it', 'music', 'science']),
    user('e1', 'mentee', 'Ерлан Сапаров', 'erlan@demo.kz', 'almaty', ['it', 'sport', 'music'], 'Учусь на программиста в колледже.'),
    user('e2', 'mentee', 'Алия Касымова', 'aliya@demo.kz', 'almaty', ['art', 'languages']),
    user('e3', 'mentee', 'Нурсултан Омаров', 'nursultan@demo.kz', 'almaty', ['sport', 'cooking']),
    user('e4', 'mentee', 'Камила Ибраева', 'kamila@demo.kz', 'almaty', ['art', 'music', 'reading']),
    user('e5', 'mentee', 'Дина Абенова', 'dina@demo.kz', 'astana', ['business', 'languages', 'it']),
    user('e6', 'mentee', 'Санжар Тулегенов', 'sanzhar@demo.kz', 'almaty', ['it', 'science', 'sport']),
    user('e7', 'mentee', 'Мадина Ержанова', 'madina@demo.kz', 'almaty', ['music', 'cooking']),
  ];

  const mentor = (userId: string, gender: MentorProfile['gender'], formats: MentorProfile['formats'], availability: MentorProfile['availability'], pairLimit = 2): MentorProfile => {
    const u = users.find((x) => x.id === userId)!;
    return { userId, name: u.name, gender, city: u.city, interests: u.interests, formats, availability, pairLimit, about: u.about };
  };
  const mentors: MentorProfile[] = [
    mentor('m1', 'male', ['online', 'offline'], ['1-evening', '3-evening', '5-afternoon']),
    mentor('m2', 'female', ['offline'], ['2-evening', '5-morning', '5-afternoon']),
    mentor('m3', 'female', ['online'], ['0-evening', '3-evening', '6-afternoon']),
    mentor('m4', 'male', ['offline'], ['5-afternoon', '6-morning']),
    mentor('m5', 'female', ['online', 'offline'], ['1-evening', '4-evening', '6-afternoon']),
    mentor('m6', 'male', ['online'], ['0-evening', '2-evening', '5-afternoon']),
    mentor('m7', 'female', ['offline', 'online'], ['3-evening', '5-afternoon', '6-afternoon']),
    mentor('m8', 'male', ['online'], ['1-evening', '4-evening']),
  ];

  const mentee = (userId: string, age: number, availability: MenteeProfile['availability'], preferredFormat: MenteeProfile['preferredFormat'] = 'any', preferredMentorGender: MenteeProfile['preferredMentorGender'] = 'any'): MenteeProfile => {
    const u = users.find((x) => x.id === userId)!;
    return { userId, name: u.name, birthDate: yearsAgo(age), city: u.city, interests: u.interests, availability, preferredFormat, preferredMentorGender, guardianConsent: true };
  };
  const mentees: MenteeProfile[] = [
    mentee('e1', 19, ['1-evening', '5-afternoon']),
    mentee('e2', 17, ['2-evening', '5-afternoon'], 'offline', 'female'),
    mentee('e3', 21, ['5-afternoon', '6-morning']),
    mentee('e4', 16, ['1-evening', '4-evening', '6-afternoon'], 'any', 'female'),
    mentee('e5', 20, ['0-evening', '3-evening'], 'online'),
    mentee('e6', 18, ['1-evening', '3-evening', '5-afternoon'], 'any', 'male'),
    mentee('e7', 22, ['1-evening', '6-afternoon']),
  ];

  const applications: MentorApplication[] = [
    {
      id: 'a1', name: 'Гульнара Сарсенова', email: 'gulnara.s@example.kz', phone: '+7 701 555 12 34', city: 'almaty', gender: 'female',
      formats: ['offline', 'online'], interests: ['cooking', 'business', 'languages'], availability: ['2-evening', '5-afternoon'],
      experience: 'Восемь лет работаю бухгалтером, два года волонтёрила в продовольственном банке.',
      motivation: 'Хочу помочь выпускникам разобраться с личным бюджетом и первыми документами, как когда-то помогли мне.',
      certificateFileName: 'spravka_o_nesudimosti.pdf', status: 'submitted', submittedAt: ago(2, 3),
    },
    {
      id: 'a2', name: 'Arman Dzhaksybekov', email: 'arman.dz@example.com', phone: '+7 777 123 45 67', city: 'astana', gender: 'male',
      formats: ['online'], interests: ['it', 'science', 'languages'], availability: ['0-evening', '3-evening'],
      experience: 'Software engineer, mentored junior developers at work for three years.',
      motivation: 'I want to show teenagers that a career in IT is reachable and help them plan their first steps.',
      certificateFileName: 'certificate.jpg', status: 'submitted', submittedAt: ago(5, 1),
    },
    {
      id: 'a3', name: 'Сауле Мұхтарқызы', email: 'saule.m@example.kz', phone: '+7 702 987 65 43', city: 'almaty', gender: 'female',
      formats: ['offline'], interests: ['art', 'reading', 'nature'], availability: ['5-morning', '6-afternoon'],
      experience: 'Мектепте сурет пәнінің мұғалімі, жазғы лагерьде тәлімгер болғанмын.',
      motivation: 'Балалармен жұмыс істеу тәжірибем бар, жасөспірімдерге шығармашылық арқылы сенім беруге көмектескім келеді.',
      certificateFileName: 'anyqtama.pdf', status: 'submitted', submittedAt: ago(1, 6),
    },
    {
      id: 'a4', name: 'Игорь Лебедев', email: 'igor.l@example.kz', phone: '+7 705 111 22 33', city: 'karaganda', gender: 'male',
      formats: ['online'], interests: ['sport'], availability: ['6-morning'],
      experience: 'Тренер по боксу.', motivation: 'Хочу попробовать.',
      certificateFileName: 'scan.png', status: 'rejected', submittedAt: ago(12),
      decision: { comment: 'Справка нечитаема, просим загрузить скан заново.', by: 'Айгерим Сейткали', at: ago(10) },
    },
  ];

  const pairs: Pair[] = [
    { id: 'p1', mentorId: 'm1', menteeId: 'e1', status: 'active', createdAt: ago(60) },
    { id: 'p2', mentorId: 'm2', menteeId: 'e2', status: 'active', createdAt: ago(40) },
    { id: 'p3', mentorId: 'm4', menteeId: 'e3', status: 'active', createdAt: ago(50) },
    { id: 'p4', mentorId: 'm5', menteeId: 'e7', status: 'paused', createdAt: ago(90) },
  ];

  const msg = (id: string, pairId: string, senderId: string, text: string, at: string): Message => ({ id, pairId, senderId, text, sentAt: at, hidden: false });
  const messages: Message[] = [
    msg('x1', 'p1', 'm1', 'Привет, Ерлан! Как прошла неделя в колледже?', ago(4, 5)),
    msg('x2', 'p1', 'e1', 'Привет! Нормально, сдал проект по базам данных 🙂', ago(4, 4)),
    msg('x3', 'p1', 'm1', 'Отлично! В субботу можем разобрать, как составить резюме для стажировки.', ago(2, 6)),
    msg('x4', 'p1', 'e1', 'Давайте, я как раз хотел попробовать подать заявку.', ago(2, 5)),
    msg('x5', 'p2', 'e2', 'Елена, спасибо за книгу!', ago(5, 2)),
    msg('x6', 'p3', 'm4', 'Нурсултан, давай встретимся на следующей неделе.', ago(19, 1)),
  ];

  const meetings: Meeting[] = [
    {
      id: 'g1', pairId: 'p1', proposedBy: 'm1', startsAt: ago(10, -2), durationMin: 60, format: 'offline', location: 'Кофейня у колледжа', status: 'held',
      note: { topic: 'Планирование бюджета на месяц', outcome: 'Составили таблицу расходов, Ерлан ведёт её неделю.', concern: '', shared: true },
    },
    { id: 'g2', pairId: 'p1', proposedBy: 'm1', startsAt: ahead(3, 15), durationMin: 90, format: 'online', location: 'https://meet.example.org/erlan-daniyar', status: 'proposed' },
    { id: 'g5', pairId: 'p1', proposedBy: 'e1', startsAt: ago(1, 2), durationMin: 60, format: 'offline', location: 'Коворкинг «Орбита»', status: 'confirmed' },
    { id: 'g3', pairId: 'p2', proposedBy: 'e2', startsAt: ahead(1, 17), durationMin: 60, format: 'offline', location: 'Национальная библиотека', status: 'confirmed' },
    { id: 'g4', pairId: 'p3', proposedBy: 'm4', startsAt: ago(25), durationMin: 60, format: 'offline', location: 'Парк Горького', status: 'held' },
  ];

  const complaints: Complaint[] = [
    {
      id: 'k1', pairId: 'p3', authorId: 'e3', category: 'no_contact', text: 'Наставник давно не выходит на связь.', status: 'in_progress', createdAt: ago(3),
      notes: [{ text: 'Позвонила наставнику, жду ответа.', at: ago(2), by: 'Айгерим Сейткали' }],
    },
  ];

  const goals: Goal[] = [
    { id: 'o1', menteeId: 'e1', title: 'Найти стажировку на лето', dueDate: ahead(120).slice(0, 10), done: false, createdAt: ago(30) },
    { id: 'o2', menteeId: 'e1', title: 'Открыть накопительный счёт', dueDate: ahead(20).slice(0, 10), done: false, createdAt: ago(20) },
    { id: 'o3', menteeId: 'e1', title: 'Получить удостоверение личности', dueDate: null, done: true, createdAt: ago(55) },
  ];

  const note = (id: string, userId: string, kind: Notification['kind'], params: Record<string, string>, at: string, link: string, read = false): Notification => ({ id, userId, kind, params, createdAt: at, read, link });
  const notifications: Notification[] = [
    note('n1', 'e1', 'meeting_proposed', { name: 'Данияр Ахметов' }, ago(0, 5), '/meetings'),
    note('n2', 'e1', 'message_new', { name: 'Данияр Ахметов' }, ago(2, 6), '/chat', true),
    note('n3', 'm1', 'message_new', { name: 'Ерлан Сапаров' }, ago(2, 5), '/chat'),
    note('n4', 'c1', 'complaint_new', { name: 'Нурсултан Омаров' }, ago(3), '/complaints'),
    note('n5', 'c1', 'application_submitted', { name: 'Сауле Мұхтарқызы' }, ago(1, 6), '/applications'),
    note('n6', 'c1', 'application_submitted', { name: 'Гульнара Сарсенова' }, ago(2, 3), '/applications', true),
  ];

  return {
    version: STORE_VERSION, users, mentors, mentees, applications, pairs, messages, meetings, complaints, goals,
    progress: { e1: { finance: [0, 1], documents: [0, 1, 2, 3] } }, notifications, weights: { ...DEFAULT_WEIGHTS },
  };
}
