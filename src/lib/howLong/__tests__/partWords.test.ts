import { i18n } from '../../../i18n';
import { daySaid, partLine, partOf, partTitle, restSaid } from '../partWords';
import { whole } from '../parts';
import type { DayTime, Usual } from '../times';

afterEach(async () => {
  await i18n.changeLanguage('en');
});
const usual = (o: Partial<Usual> = {}): Usual => ({ kind: 'revise', aPage: 2, anAyah: null, aDay: 38, pages: 20, of: 12, days: 12, ...o });
const set = { whole: whole(2, 20, 451, 23), perDay: 20, goal: null };
const day = (o: Partial<DayTime>): DayTime => ({ day: '2026-11-29', revise: { minutes: 0, pages: 0 }, read: { minutes: 0, pages: 0 }, memorize: { minutes: 0, pages: 0 }, revised: false, sittings: [], ayahs: 0, ...o });

it('[ACT-58] the number first, "about" only where it is a division', () => {
  expect(partTitle({ cut: 'juz', n: 25 })).toBe('Juz 25');
  expect(partTitle({ cut: 'surah', n: 18 })).toBe('Al\u2011Kahf');
  expect(partLine({ minutes: 44, about: false }, 'revise')).toBe('45 minutes to revise');
  expect(partLine({ minutes: 10, about: true }, 'read')).toBe('About 10 minutes to read');
  expect(partLine({ minutes: 130, about: true }, 'memorize')).toBe('About 2 hours 10 minutes to memorize');
});

it('[ACT-58] what it is of: all of it, part of it by name, and under a page the days alone', () => {
  expect(partOf({ cut: 'juz', n: 25, pages: 20, days: 3 })).toBe('20 pages, timed on 3 days');
  expect(partOf({ cut: 'juz', n: 25, pages: 7, days: 1 })).toBe('7 of its 20 pages, timed on 1 day');
  expect(partOf({ cut: 'juz', n: 30, pages: 23, days: 2 })).toBe('23 pages, timed on 2 days');
  expect(partOf({ cut: 'surah', n: 114, pages: 0.3, days: 1 })).toBe('Timed on 1 day');
});

it('[ACT-59] a day says its date, its minutes and the pages they went into; with none, only that', () => {
  expect(daySaid(day({ revise: { minutes: 43, pages: 20 }, revised: true }), 'revise')).toEqual({ title: 'Sunday 29 November', lines: ['43 minutes revising', '20 pages'] });
  expect(daySaid(day({ revised: true }), 'revise').lines).toEqual(['Logged by hand, with no minutes']);
  expect(daySaid(day({}), 'read').lines).toEqual(['Nothing that day']);
  expect(daySaid(day({ memorize: { minutes: 20, pages: 0.5 } }), 'memorize').lines).toEqual(['20 minutes memorizing']);
});

describe('[ACT-59] at rest, what everything they set takes', () => {
  it('the day’s pages and the round of them, with the schedule to change it by', () => {
    expect(restSaid('revise', usual(), set)).toEqual({ title: 'About 40 minutes', lines: ['for your 20 pages a day', 'All 451 pages: about 15 hours, over 23 days'], action: 'schedule' });
    expect(restSaid('revise', usual(), { ...set, whole: whole(2, 1, 1, 1), perDay: 1 })).toMatchObject({ title: 'About 2 minutes', lines: ['for your 1 page a day'] });
  });
  it('the memorizing goal, in an amount or in minutes; with none, a usual day', () => {
    const u = usual({ kind: 'memorize', aPage: 40, aDay: 22 });
    expect(restSaid('memorize', u, { ...set, goal: { kind: 'pages', n: 0.5 } })).toEqual({ title: 'About 20 minutes', lines: ['for half a page, your goal'], action: 'goal' });
    expect(restSaid('memorize', u, { ...set, goal: { kind: 'minutes', n: 20 } })).toEqual({ title: '20 minutes', lines: ['is your goal', 'Usually about half a page.'], action: 'goal' });
    expect(restSaid('memorize', u, set)).toEqual({ title: 'About 20 minutes', lines: ['on a day you memorize'], action: 'goal' });
  });
  it('until a page’s time is known, a usual day; reading has nothing to set; with no minutes, nothing', () => {
    expect(restSaid('revise', usual({ aPage: null }), { ...set, whole: null })).toEqual({ title: 'About 40 minutes', lines: ['on a day you revise'], action: 'schedule' });
    expect(restSaid('read', usual({ kind: 'read' }), set)).toEqual({ title: 'About 40 minutes', lines: ['on a day you read'], action: null });
    expect(restSaid('read', usual({ kind: 'read', aDay: null }), set)).toBeNull();
    expect(restSaid('memorize', usual({ kind: 'memorize', aPage: null, aDay: null }), { ...set, goal: { kind: 'pages', n: 0.5 } })).toBeNull();
  });
});

it('in Arabic, with its own forms and digits', async () => {
  await i18n.changeLanguage('ar');
  expect(partLine({ minutes: 10, about: true }, 'revise')).toMatch(/^نحو .*للمراجعة$/);
  expect(partOf({ cut: 'juz', n: 25, pages: 20, days: 2 })).toBe('٢٠ صفحة، وقتها من يومين');
  expect(partOf({ cut: 'juz', n: 25, pages: 7, days: 3 })).toBe('٧ من ٢٠ صفحة، وقتها من ٣ أيام');
});
