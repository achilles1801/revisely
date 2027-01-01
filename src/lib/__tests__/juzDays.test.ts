// The automatic juz a day by the mushaf's own ajzaʼ (SCHED-2): what an account marked for them gets, and that one without
// the mark keeps the days it had.
import { getPagesScheduledForDate, buildJuzCycleDays, juzKeyForPage, juzModeCycle, juzOfPageFor } from '../algorithm';
import { jumpTo, keepPlace } from '../jump';
import { getJuzForPage, getPagesForJuz } from '../quranData';
import type { User, UserPage } from '../../types';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const mem = (pages: number[]) =>
  pages.map((pageNumber) => ({ pageNumber, status: 'memorized', weaknessRating: 4, lastRevisedDate: null, totalRevisionCount: 0, skipCount: 0 }) as unknown as UserPage);
const WHOLE = mem(range(1, 604));
const day = (d: number) => new Date(2027, 0, d, 12);
const before = {
  id: 'u',
  createdAt: day(1).toISOString(),
  scheduleAnchorDate: day(1).toISOString(),
  scheduleMode: 'juz',
  dailyJuzCount: 1,
  dailyPageCapacity: 20,
  customPlan: null,
} as unknown as User;
const marked: User = { ...before, juzDays: { by: 'mushaf' } };

describe('[SCHED-2] juz a day on a marked account', () => {
  it('each of the 30 days is its juz, first page to last', () => {
    for (let j = 1; j <= 30; j++) expect([j, getPagesScheduledForDate(marked, day(j), WHOLE)]).toEqual([j, getPagesForJuz(j)]);
    expect(getPagesScheduledForDate(marked, day(21), WHOLE)).toEqual(range(402, 421));
  });

  it('the plan as Edit schedule lists it is the same days', () => {
    expect(buildJuzCycleDays(marked, WHOLE, day(21))[0]).toEqual(range(402, 421));
    expect(buildJuzCycleDays(marked, WHOLE, day(21))).toHaveLength(30);
  });

  it('a juz partly memorized is its memorized pages, and two a day are two whole ajzaʼ', () => {
    const some = mem([...range(396, 404), ...range(582, 604)]);
    // Al-'Ankabut (396–404): its last pages are Juz 21's.
    expect([1, 2, 3].map((d) => getPagesScheduledForDate(marked, day(d), some))).toEqual([range(396, 401), range(402, 404), range(582, 604)]);
    expect(getPagesScheduledForDate({ ...marked, dailyJuzCount: 2 }, day(11), WHOLE)).toEqual(range(402, 441));
  });

  it('Jump to a juz starts today on its first page, and tomorrow is the next', () => {
    const ctx = { revisionDate: day(5), memorized: WHOLE, logs: [] };
    for (const juz of range(1, 30)) {
      const r = jumpTo(marked, { kind: 'juz', juz }, ctx)!;
      expect([juz, r.startPage]).toEqual([juz, getPagesForJuz(juz)[0]]);
      expect(getPagesScheduledForDate(r.user, day(5), WHOLE)).toEqual(getPagesForJuz(juz));
      expect(getPagesScheduledForDate(r.user, day(6), WHOLE)).toEqual(getPagesForJuz((juz % 30) + 1));
    }
  });

  it('a page of a juz new to the pattern moves neither today nor tomorrow (SCHED-5)', () => {
    const had = mem([...range(402, 421), ...range(582, 604)]);
    const now = mem([...range(396, 421), ...range(582, 604)]);
    const user = { ...marked, scheduleAnchorDate: day(1).toISOString() };
    const kept = { ...user, ...keepPlace(user, day(1), had, now) } as User;
    expect(getPagesScheduledForDate(kept, day(1), now)).toEqual(range(402, 421));
    expect(getPagesScheduledForDate(kept, day(2), now)).toEqual(range(582, 604));
  });
});

describe('[SCHED-2] an account without the mark keeps the days it had', () => {
  it('absent, null, or anything that is not the mark', () => {
    const was = range(1, 30).map((j) => range(1, 604).filter((p) => juzKeyForPage(p) === j));
    expect(was[20]).toEqual(range(405, 427));
    for (const juzDays of [undefined, null, {}, { by: 'surah' }, true] as User['juzDays'][]) {
      const user = { ...before, juzDays };
      expect(range(1, 30).map((j) => getPagesScheduledForDate(user, day(j), WHOLE))).toEqual(was);
      expect(juzOfPageFor(user)).toBe(juzKeyForPage);
    }
    expect(juzOfPageFor(marked)).toBe(getJuzForPage);
  });

  it('the mark is nothing to a pages plan or a custom one', () => {
    const pages = { scheduleMode: 'pages' as const };
    const custom = { customPlan: { days: [[1, 2], [3]], cycleStartDate: '2027-01-01', direction: 'forward' as const } };
    for (const plan of [pages, custom]) {
      for (const d of [1, 2, 9]) {
        expect(getPagesScheduledForDate({ ...marked, ...plan }, day(d), WHOLE)).toEqual(getPagesScheduledForDate({ ...before, ...plan }, day(d), WHOLE));
      }
    }
  });

  it('both patterns have 30 days for the whole Qur’an', () => {
    expect(juzModeCycle(before, WHOLE)!.cycle).toHaveLength(30);
    expect(juzModeCycle(marked, WHOLE)!.cycle).toHaveLength(30);
  });
});
