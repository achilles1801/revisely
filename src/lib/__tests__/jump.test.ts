// "Jump to…": today starts at a juz, a surah or a page and the days after carry
// on from it, on every kind of schedule, keeping what today already holds.
import { describeStart, jumpablePages, jumpTo, keepPlace, targetStart, todayMark, todayStartPage, undoJump } from '../jump';
import { getPagesForDay, getPagesScheduledForDate, juzKeyForPage } from '../algorithm';
import { hasCarriedOver } from '../carryOver';
import type { RevisionLog, User, UserPage } from '../../types';
import { getPagesForJuz, getPagesForSurah } from '../quranData';
import { buildJuzPlanFromStart } from '../planBuilder';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const mem = (nums: number[]): UserPage[] =>
  nums.map((pageNumber) => ({
    pageNumber,
    status: 'memorized',
    dateMemorized: '2025-01-01',
    weaknessRating: 4,
    lastRevisedDate: null,
    totalRevisionCount: 0,
    skipCount: 0,
  }));

const baseUser: User = {
  id: 'u1',
  createdAt: '2026-01-01T12:00:00Z',
  smartTrackingEnabled: false,
  hasSeenSmartTrackingPreview: false,
  dailyPageCapacity: 10,
  scheduleMode: 'pages',
  dailyJuzCount: 1,
  reminderTime: '08:00',
  notificationsEnabled: true,
  currentMemorizationJuz: null,
  currentMemorizationPage: null,
  currentKhatamPage: 1,
  customPlan: null,
  savedPlans: [],
  streak: 0,
  lastRevisionDate: null,
  memorizedSurahs: [],
  fajrBoundaryEnabled: false,
  locationCoords: null,
  fajrCalculationMethod: 'NorthAmerica',
  scheduleAnchorDate: '2026-10-15T12:00:00',
};

const day = (d: number) => new Date(2026, 9, d);
const TODAY = day(17);
const TODAY_KEY = '2026-10-17';
const log = (date: string, assignedPages: number[], pagesRevised: number[]) =>
  ({ id: date, date, assignedPages, pagesRevised, pagesSkipped: [], weaknessUpdates: [], durationMinutes: 5 }) as unknown as RevisionLog;

// Juz 1 (pages 1–21) and juz 30 (582–604): 44 pages, 10 a day.
const JUZ_1_AND_30 = mem([...range(1, 21), ...range(582, 604)]);
const ctx = (memorized: UserPage[], logs: RevisionLog[] = [], revisionDate = TODAY) => ({ memorized, logs, revisionDate });
const on = (user: User, memorized: UserPage[], d: number) => getPagesScheduledForDate(user, day(d), memorized);

describe('the automatic schedule (pages a day)', () => {
  it('starts today at the juz, and the days after carry on from it', () => {
    // Before: day 2 since the anchor, today is [21, 582…590].
    expect(on(baseUser, JUZ_1_AND_30, 17)).toEqual([21, ...range(582, 590)]);
    const r = jumpTo(baseUser, { kind: 'juz', juz: 30 }, ctx(JUZ_1_AND_30))!;
    expect(r.startPage).toBe(582);
    expect(r.today).toBe(true);
    expect(on(r.user, JUZ_1_AND_30, 17)).toEqual(range(582, 591));
    expect(on(r.user, JUZ_1_AND_30, 18)).toEqual(range(592, 601));
    // Past the end of what's memorized it wraps to the start.
    expect(on(r.user, JUZ_1_AND_30, 19)).toEqual([602, 603, 604, ...range(1, 7)]);
    // The plan itself and its start stay as they were.
    expect(r.user.scheduleAnchorDate).toBe(baseUser.scheduleAnchorDate);
    expect(r.user.customPlan).toBeNull();
  });

  it('a page near the end wraps around to the start of the memorized pages', () => {
    const r = jumpTo(baseUser, { kind: 'page', page: 600 }, ctx(JUZ_1_AND_30))!;
    expect(on(r.user, JUZ_1_AND_30, 17)).toEqual([600, 601, 602, 603, 604, 1, 2, 3, 4, 5]);
    expect(on(r.user, JUZ_1_AND_30, 18)).toEqual(range(6, 15));
  });

  it('a partly memorized juz starts at its first memorized page; nothing memorized there: no jump', () => {
    const partial = mem([...range(225, 235), ...range(582, 604)]);
    const r = jumpTo(baseUser, { kind: 'juz', juz: 12 }, ctx(partial))!;
    expect(r.startPage).toBe(225);
    expect(on(r.user, partial, 17)[0]).toBe(225);
    expect(jumpTo(baseUser, { kind: 'juz', juz: 5 }, ctx(partial))).toBeNull();
    expect(jumpTo(baseUser, { kind: 'page', page: 222 }, ctx(partial))).toBeNull();
  });

  it('jumping again from a jumped schedule lands on the new start (the offset isn’t added up)', () => {
    const once = jumpTo(baseUser, { kind: 'juz', juz: 30 }, ctx(JUZ_1_AND_30))!.user;
    const twice = jumpTo(once, { kind: 'surah', surah: 2 }, ctx(JUZ_1_AND_30))!;
    expect(on(twice.user, JUZ_1_AND_30, 17)).toEqual(range(2, 11));
    expect(twice.user.scheduleShiftPages).toBeGreaterThanOrEqual(0);
    expect(twice.user.scheduleShiftPages).toBeLessThan(44);
  });
});

describe('today: what it already holds', () => {
  it('pages already revised today stay (done) and the new start’s pages follow', () => {
    const logs = [log(TODAY_KEY, [21, 582, 583], [21, 582])];
    const r = jumpTo(baseUser, { kind: 'juz', juz: 1 }, ctx(JUZ_1_AND_30, logs))!;
    expect(r.user.carryOver).toEqual({ day: TODAY_KEY, pages: [21, 582], skip: 0 });
    expect(getPagesForDay(r.user, TODAY, JUZ_1_AND_30)).toEqual([21, 582, ...range(1, 10)]);
  });

  it('pages carried into today and not revised are dropped: they were the old start’s, and the new start is today', () => {
    const carried = { ...baseUser, scheduleShiftPages: 1, carryOver: { day: TODAY_KEY, pages: [600], skip: 1 } };
    const r = jumpTo(carried, { kind: 'juz', juz: 1 }, ctx(JUZ_1_AND_30))!;
    expect(r.user.carryOver).toEqual({ day: TODAY_KEY, pages: [], skip: 0 });
    expect(getPagesForDay(r.user, TODAY, JUZ_1_AND_30)).toEqual(range(1, 10));
  });

  it('pages carried into today and revised today stay in it, first', () => {
    const carried = { ...baseUser, carryOver: { day: TODAY_KEY, pages: [600], skip: 0 } };
    const logs = [log(TODAY_KEY, [600], [600])];
    const r = jumpTo(carried, { kind: 'juz', juz: 1 }, ctx(JUZ_1_AND_30, logs))!;
    expect(r.user.carryOver).toEqual({ day: TODAY_KEY, pages: [600], skip: 0 });
    expect(getPagesForDay(r.user, TODAY, JUZ_1_AND_30)).toEqual([600, ...range(1, 10)]);
  });

  it('nothing revised today: yesterday’s carry-over is dropped, and today is marked carried so no leftovers come back in front of the start', () => {
    const stale = { ...baseUser, carryOver: { day: '2026-10-16', pages: [5], skip: 0 } };
    const r = jumpTo(stale, { kind: 'juz', juz: 30 }, ctx(JUZ_1_AND_30))!;
    expect(r.user.carryOver).toEqual({ day: TODAY_KEY, pages: [], skip: 0 });
    expect(hasCarriedOver(r.user, TODAY_KEY)).toBe(true);
    expect(getPagesForDay(r.user, TODAY, JUZ_1_AND_30)).not.toContain(5);
  });

  it('pages revised ahead for today from an earlier session are not kept in front of the new start', () => {
    const logs = [{ ...log('2026-10-16', [], []), ahead: { [TODAY_KEY]: [600] } }];
    const r = jumpTo(baseUser, { kind: 'juz', juz: 1 }, ctx(JUZ_1_AND_30, logs))!;
    expect(r.user.carryOver).toEqual({ day: TODAY_KEY, pages: [], skip: 0 });
    expect(getPagesForDay(r.user, TODAY, JUZ_1_AND_30)).not.toContain(600);
  });

  it('today is the revision (Fajr) day passed in, not the clock’s', () => {
    const logs = [log('2026-10-16', [1], [1])];
    // Before Fajr on Oct 17, the revision day is still Oct 16.
    const r = jumpTo(baseUser, { kind: 'juz', juz: 30 }, ctx(JUZ_1_AND_30, logs, day(16)))!;
    expect(r.user.carryOver).toEqual({ day: '2026-10-16', pages: [1], skip: 0 });
    expect(getPagesScheduledForDate(r.user, day(16), JUZ_1_AND_30)[0]).toBe(582);
  });
});

describe('a custom plan', () => {
  // Pages 10–15 over four days, the third off.
  const plan = (cycleStartDate: string) => ({
    ...baseUser,
    customPlan: { days: [[10, 11], [12, 13], [], [14, 15]], cycleStartDate, direction: 'forward' as const },
  });
  const PLAN_PAGES = mem([...range(10, 15), 100]);

  it('starts today at the page; each day keeps its size, off days stay off', () => {
    const user = plan('2026-10-14'); // Oct 17 is day 3: [14, 15]
    const r = jumpTo(user, { kind: 'page', page: 10 }, ctx(PLAN_PAGES))!;
    expect(on(r.user, PLAN_PAGES, 17)).toEqual([10, 11]);
    expect(on(r.user, PLAN_PAGES, 18)).toEqual([12, 13]);
    expect(on(r.user, PLAN_PAGES, 19)).toEqual([14, 15]);
    expect(on(r.user, PLAN_PAGES, 20)).toEqual([]);
    expect(r.user.customPlan).toEqual(user.customPlan);
  });

  it('a plan that holds a juz in two places: today starts where most of it is, and the day stays in it', () => {
    // Juz 2 but its first pages, then Juz 1 with those: Al-Baqarah's days moved about, or pages added on a day of their own.
    const days = [range(30, 41), range(10, 21), range(22, 29), range(42, 55), range(56, 61)];
    const user = { ...baseUser, customPlan: { days, cycleStartDate: '2026-10-16', direction: 'forward' as const } };
    const memorized = mem(range(10, 61));
    const r = jumpTo(user, { kind: 'juz', juz: 2 }, ctx(memorized))!;
    expect(r.startPage).toBe(30);
    expect(getPagesForDay(r.user, TODAY, memorized)).toEqual(range(30, 41));
  });

  // The shape of the reports of Dec 30 2026, on a made-up plan: a juz a day, Al-Furqan's day after Juz 20's.
  describe('days out of mushaf order: Juz 19 and 20, then Al-Furqan, then Juz 21', () => {
    const days = [range(367, 385), range(386, 404), range(359, 366), range(405, 427)];
    const memorized = mem(range(359, 427));
    const from = (cycleStartDate: string): User => ({ ...baseUser, customPlan: { days, cycleStartDate, direction: 'forward' } });
    const plain = (s: string) => s.split('\u00A0').join(' ').split('\u2011').join('-');
    // Al-Furqan's day is today.
    const furqan = from('2026-10-15');
    // Today starts at 382, after an earlier jump to Juz 20.
    const juz20 = jumpTo(from('2026-10-16'), { kind: 'page', page: 382 }, ctx(memorized))!.user;

    it('Jump to Juz 19, three pages revised: 367, not Al-Furqan’s last five and then Juz 21', () => {
      const r = jumpTo(furqan, { kind: 'juz', juz: 19 }, ctx(memorized, [log(TODAY_KEY, range(359, 366), [359, 360, 361])]))!;
      expect(r.startPage).toBe(367);
      expect(getPagesForDay(r.user, TODAY, memorized)).toEqual([359, 360, 361, ...range(367, 374)]);
      expect(on(r.user, memorized, 18)[0]).toBe(375);
    });

    it('Jump to Juz 21, four pages revised: 405, not Juz 21’s first three and then Al-Furqan', () => {
      const r = jumpTo(juz20, { kind: 'juz', juz: 21 }, ctx(memorized, [log(TODAY_KEY, range(382, 400), range(382, 385))]))!;
      expect(r.startPage).toBe(405);
      expect(getPagesForDay(r.user, TODAY, memorized)).toEqual([...range(382, 385), ...range(405, 423)]);
    });

    it('the toast and the sheet’s “Today” name the place it starts', () => {
      const cases: [User, number, string][] = [[furqan, 19, "Ash-Shu'ara"], [juz20, 21, 'Ar-Rum, 2nd page']];
      for (const [user, juz, where] of cases) {
        const target = { kind: 'juz' as const, juz };
        const r = jumpTo(user, target, ctx(memorized))!;
        expect(plain(describeStart(target, r.startPage))).toBe(where);
        expect(todayStartPage(r.user, TODAY, memorized)).toBe(r.startPage);
      }
    });

    it('pages of the target revised today don’t move its start, and stay counted', () => {
      const target = { kind: 'juz' as const, juz: 19 };
      for (const revised of [[362, 363, 364, 365, 366], [367, 368], range(367, 381)]) {
        const r = jumpTo(furqan, target, ctx(memorized, [log(TODAY_KEY, revised, revised)]))!;
        expect(r.startPage).toBe(367);
        expect(getPagesForDay(r.user, TODAY, memorized).slice(0, revised.length)).toEqual(revised);
      }
    });

    it('a page starts at that page, wherever it is', () => {
      for (const page of [359, 362, 367, 402, 404, 405]) {
        expect(jumpTo(furqan, { kind: 'page', page }, ctx(memorized))!.startPage).toBe(page);
      }
    });
  });

  it('a surah in two places: where most of it is, and the first from today when they are even', () => {
    // Ash-Shu'ara is 367–376.
    const jumped = (days: number[][], cycleStartDate: string) =>
      jumpTo(
        { ...baseUser, customPlan: { days, cycleStartDate, direction: 'forward' } },
        { kind: 'surah', surah: 26 },
        ctx(mem(days.flat())),
      )!.startPage;
    // Its first three pages come first from today; its other seven are on another day.
    const uneven = [range(362, 369), range(396, 404), range(370, 376), range(405, 410)];
    for (const start of ['2026-10-17', '2026-10-16', '2026-10-15', '2026-10-14']) expect(jumped(uneven, start)).toBe(370);
    const even = [range(362, 371), range(396, 404), range(372, 376), range(405, 410)];
    expect(jumped(even, '2026-10-17')).toBe(367);
    expect(jumped(even, '2026-10-16')).toBe(372);
  });

  it('pages in mushaf order (the automatic schedule, most plans): every juz and surah starts at its first page, as before', () => {
    const seq = [...range(1, 21), ...range(77, 106), ...range(359, 604)];
    const have = new Set(seq);
    const targets = [
      ...Array.from({ length: 30 }, (_, i) => getPagesForJuz(i + 1)),
      ...Array.from({ length: 114 }, (_, i) => getPagesForSurah(i + 1)),
    ].filter((pages) => pages.some((p) => have.has(p)));
    for (const pages of targets) {
      const first = seq.indexOf(pages.find((p) => have.has(p))!);
      for (const from of [0, 40, 200]) expect(targetStart(seq, from, new Set(pages))).toBe(first);
    }
  });

  it('on an off day, the next revision day starts there', () => {
    const user = plan('2026-10-15'); // Oct 17 is day 2, off
    const r = jumpTo(user, { kind: 'page', page: 12 }, ctx(PLAN_PAGES))!;
    expect(r.today).toBe(false);
    expect(on(r.user, PLAN_PAGES, 17)).toEqual([]);
    expect(on(r.user, PLAN_PAGES, 18)).toEqual([12, 13]);
  });

  it('only what the plan goes through: a memorized page outside it can’t be jumped to', () => {
    const user = plan('2026-10-14');
    expect(jumpablePages(user, PLAN_PAGES)).toEqual(new Set(range(10, 15)));
    expect(jumpTo(user, { kind: 'page', page: 100 }, ctx(PLAN_PAGES))).toBeNull();
  });

  it('a plan in reverse enters a surah at its last page', () => {
    const juz30 = mem(range(582, 604));
    const desc = range(582, 604).reverse();
    const user = {
      ...baseUser,
      customPlan: { days: [desc.slice(0, 10), desc.slice(10, 20), desc.slice(20)], cycleStartDate: TODAY_KEY, direction: 'reverse' as const },
    };
    // An-Naba is pages 582–583: going down, the plan reaches it at 583.
    const r = jumpTo(user, { kind: 'surah', surah: 78 }, ctx(juz30))!;
    expect(r.startPage).toBe(583);
    expect(on(r.user, juz30, 17).slice(0, 3)).toEqual([583, 582, 604]);
  });
});

describe('juz a day', () => {
  const JUZ_1_2_30 = mem([...range(1, 41), ...range(582, 604)]);
  const juzMode = { ...baseUser, scheduleMode: 'juz' as const, dailyJuzCount: 1 };

  it('today becomes the chosen juz, the next day the juz after it', () => {
    // Before: day 2 since the anchor → juz 30.
    expect(on(juzMode, JUZ_1_2_30, 17)).toEqual(range(582, 604));
    const r = jumpTo(juzMode, { kind: 'juz', juz: 1 }, ctx(JUZ_1_2_30))!;
    expect(on(r.user, JUZ_1_2_30, 17)).toEqual(range(1, 21));
    expect(on(r.user, JUZ_1_2_30, 18)).toEqual(range(22, 41));
    expect(r.user.scheduleShiftPages).toBe(0);
  });

  it('a surah or a page goes to its juz', () => {
    const r = jumpTo(juzMode, { kind: 'page', page: 30 }, ctx(JUZ_1_2_30))!;
    expect(on(r.user, JUZ_1_2_30, 17)).toEqual(range(22, 41));
  });

  it('two juz a day can’t land on every juz: then the pages move instead', () => {
    const four = mem([...range(1, 61), ...range(582, 604)]); // juz 1, 2, 3, 30
    const two = { ...juzMode, dailyJuzCount: 2 };
    const r = jumpTo(two, { kind: 'juz', juz: 2 }, ctx(four))!;
    expect(on(r.user, four, 17)[0]).toBe(22);
    expect(r.startPage).toBe(22);
  });
});

describe('undo, and what the sheet shows', () => {
  it('Undo puts the schedule back (and clears a carry-over the jump made)', () => {
    const logs = [log(TODAY_KEY, [21], [21])];
    const r = jumpTo(baseUser, { kind: 'juz', juz: 30 }, ctx(JUZ_1_AND_30, logs))!;
    const undone = undoJump(r.user, baseUser);
    expect(undone.carryOver).toBeNull();
    expect(undone.scheduleShiftPages).toBe(0);
    expect(on(undone, JUZ_1_AND_30, 17)).toEqual(on(baseUser, JUZ_1_AND_30, 17));
  });

  it('where today starts, and the toast’s words', () => {
    expect(todayStartPage(baseUser, TODAY, JUZ_1_AND_30)).toBe(21);
    // Surahs and juz first, never the page.
    const plain = (t: string) => t.split('\u00A0').join(' ').split('\u2011').join('-');
    expect(plain(describeStart({ kind: 'juz', juz: 30 }, 582))).toBe('Juz 30');
    expect(plain(describeStart({ kind: 'juz', juz: 12 }, 225))).toBe('Hud, 5th page');
    expect(plain(describeStart({ kind: 'page', page: 600 }, 600))).toBe("Al-Qari'ah");
    expect(plain(describeStart({ kind: 'surah', surah: 78 }, 583))).toBe('An-Naba, last page');
    expect(plain(describeStart({ kind: 'surah', surah: 18 }, 293))).toBe('Al-Kahf');
    expect(plain(describeStart({ kind: 'surah', surah: 18 }, 300))).toBe('Al-Kahf, 8th page');
  });

  // A user report, Dec 30 2026: a plan with a juz in two places started today at the smaller one, a few pages before another juz.
  it('targetStart: a target in two places starts where most of it follows, wherever it is read from', () => {
    const seq = [11, 12, 13, 14, 15, 16, 17, 18, 9, 10, 20, 21, 22];
    const target = new Set(range(9, 18));
    for (let from = 0; from < seq.length; from++) expect(targetStart(seq, from, target)).toBe(0);
    // A page of another juz in the middle of it: from its start, not after that page.
    for (const from of [0, 5, 9]) expect(targetStart([1, 2, 3, 99, 4, 5, 6, 7, 50, 51, 52], from, new Set(range(1, 7)))).toBe(0);
    // Even: the first from here. A page the plan holds twice counts once.
    const even = [1, 2, 50, 51, 52, 3, 4, 60, 61, 62];
    expect(targetStart(even, 3, new Set([1, 2, 3, 4]))).toBe(5);
    expect(targetStart(even, 0, new Set([1, 2, 3, 4]))).toBe(0);
    expect(targetStart([3, 3, 3, 50, 51, 1, 2, 60], 0, new Set([1, 2, 3]))).toBe(5);
  });

  it('targetStart: where a cycle reads into a target, from a given place', () => {
    expect(targetStart([1, 2, 3, 4, 5], 0, new Set([3, 4]))).toBe(2);
    expect(targetStart([4, 5, 1, 2, 3], 3, new Set([3, 4]))).toBe(4);
    expect(targetStart([1, 2], 1, new Set([1, 2]))).toBe(0);
    expect(targetStart([1, 2], 0, new Set([9]))).toBeNull();
  });
});

// Majd, Dec 13 2026: page 285 partly memorized at 01:07 moved the automatic plan back a page, so the day he had finished
// began on yesterday's last page and tomorrow on a page he had revised that evening (SCHED-5).
describe('[SCHED-5] keepPlace: a page newly memorized joins the plan without moving today', () => {
  const partly = (pageNumber: number): UserPage => ({ ...mem([pageNumber])[0], status: 'in_progress', verses: [1] } as UserPage);
  const before = mem([...range(1, 8), ...range(305, 341), ...range(562, 604)]);
  const after = [...before, partly(285)];
  const user: User = { ...baseUser, scheduleAnchorDate: '2026-10-01T12:00:00', scheduleShiftPages: 0 };

  it('today and the days after start where they did; the new page comes round in its turn', () => {
    const today = on(user, before, 17);
    const tomorrow = on(user, before, 18);
    // Without it, every day after the new page slides back: today begins on pages revised yesterday.
    expect(on(user, after, 17)[0]).toBeLessThan(today[0]);
    expect(on(user, before, 16)).toContain(on(user, after, 17)[0]);
    const fields = keepPlace(user, TODAY, before, after);
    expect(fields).not.toBeNull();
    const kept = { ...user, ...fields };
    expect(on(kept, after, 17)).toEqual(today);
    expect(on(kept, after, 18)).toEqual(tomorrow);
    // A cycle on, 285 is revised like any page.
    const all = range(1, 30).flatMap((d) => on(kept, after, d));
    expect(all).toContain(285);
  });

  it('a change among today’s own pages: today keeps its pages by a carry-over, and tomorrow its start', () => {
    const today = on(user, before, 17);
    const tomorrow = on(user, before, 18);
    const withoutFirst = before.filter((p) => p.pageNumber !== today[0]);
    const unmarked = keepPlace(user, TODAY, before, withoutFirst)!;
    expect(unmarked.carryOver).toEqual({ day: TODAY_KEY, pages: today.slice(1), skip: 10 });
    const u = { ...user, ...unmarked };
    expect(getPagesForDay(u, TODAY, withoutFirst)).toEqual(today.slice(1));
    expect(on(u, withoutFirst, 18)).toEqual(tomorrow);
    // One memorized between today's pages (a gap in them): today as it was, tomorrow as it was.
    const gap = before.filter((p) => p.pageNumber !== today[3]);
    const gapToday = on(user, gap, 17);
    const filled = keepPlace(user, TODAY, gap, before)!;
    const f = { ...user, ...filled };
    expect(getPagesForDay(f, TODAY, before)).toEqual(gapToday);
    expect(on(f, before, 18)[0]).toBe(on(user, gap, 18)[0]);
  });

  // Found Dec 30 2026: 21 pages a day, 359–366 then 405–417, eight of them revised, and the surahs between
  // (367–404) marked memorized one after the other. The second mark let go of tomorrow's start, and Jump to… said today
  // starts in Juz 19, where none of the day's pages were.
  describe('pages between today’s own, memorized in more than one save', () => {
    const gap = mem([...range(359, 366), ...range(405, 604)]);
    const start = { ...baseUser, dailyPageCapacity: 21, scheduleAnchorDate: '2026-10-01T12:00:00' };
    const plan: User = { ...start, ...jumpTo(start, { kind: 'page', page: 359 }, { revisionDate: TODAY, memorized: gap, logs: [] })!.user };
    const day = [...range(359, 366), ...range(405, 417)];
    const mark = (u: User, was: UserPage[], pages: number[]) => {
      const now = [...was, ...mem(pages.filter((p) => !was.some((m) => m.pageNumber === p)))].sort((a, b) => a.pageNumber - b.pageNumber);
      return { user: { ...u, ...keepPlace(u, TODAY, was, now) } as User, pages: now };
    };

    it.each([
      ['by surah', [range(367, 376), range(377, 385), range(385, 396), range(396, 404)]],
      ['by juz', [range(362, 381), range(382, 401), range(402, 421)]],
      ['at once', [range(367, 404)]],
      ['the later surah first', [range(396, 404), range(367, 376), range(377, 396)]],
    ])('%s: today keeps its pages and tomorrow its start, after every save', (_how, saves) => {
      for (const carryOver of [null, plan.carryOver]) {
        let at = { user: { ...plan, carryOver } as User, pages: gap };
        expect(getPagesForDay(at.user, TODAY, at.pages)).toEqual(day);
        expect(on(at.user, at.pages, 18)[0]).toBe(418);
        for (const save of saves) {
          at = mark(at.user, at.pages, save);
          expect(getPagesForDay(at.user, TODAY, at.pages)).toEqual(day);
          expect(on(at.user, at.pages, 18)[0]).toBe(418);
        }
        // Where the day starts, not the plan's place under the pages it keeps.
        expect(todayMark(at.user, TODAY, at.pages)).toBe(359);
      }
    });

    it('after a jump on a day part done: the pages revised, then the new start’s, stay', () => {
      const logs = [{ id: 'l', date: TODAY_KEY, pagesRevised: range(359, 366), pagesSkipped: [], weaknessUpdates: [], durationMinutes: null }] as RevisionLog[];
      const jumped = jumpTo(plan, { kind: 'page', page: 405 }, { revisionDate: TODAY, memorized: gap, logs })!.user;
      const today = [...range(359, 366), ...range(405, 425)];
      expect(getPagesForDay(jumped, TODAY, gap)).toEqual(today);
      const without = gap.filter((p) => p.pageNumber !== 410);
      const u = { ...jumped, ...keepPlace(jumped, TODAY, gap, without) };
      expect(getPagesForDay(u, TODAY, without)).toEqual(today.filter((p) => p !== 410));
      expect(on(u, without, 18)[0]).toBe(426);
    });

    it('pages put first tomorrow from Insights stay on tomorrow', () => {
      const next = { day: '2026-10-18', pages: [500, 501], source: 'insights' as const };
      const at = mark({ ...plan, carryOver: { ...next, skip: 0 } }, gap, range(367, 376));
      expect(getPagesForDay(at.user, TODAY, at.pages)).toEqual(day);
      expect(getPagesForDay(at.user, new Date(2026, 9, 18), at.pages).slice(0, 3)).toEqual([500, 501, 418]);
      const again = mark(at.user, at.pages, range(377, 404));
      expect(getPagesForDay(again.user, new Date(2026, 9, 18), again.pages).slice(0, 3)).toEqual([500, 501, 418]);
    });

    it('leftovers added to today stay as they were, each with the day it was missed', () => {
      const carryOver = { day: TODAY_KEY, pages: [600, 601], skip: 2, from: { 600: '2026-10-16', 601: '2026-10-16' } };
      const at = mark({ ...plan, carryOver }, gap, range(367, 376));
      expect(at.user.carryOver).toEqual(carryOver);
    });
  });

  it('nothing moves when today’s start is the same, on a custom plan, or with nothing memorized before', () => {
    expect(keepPlace(user, TODAY, before, before)).toBeNull();
    const custom = { ...user, customPlan: { days: [range(1, 8), range(305, 341)], cycleStartDate: TODAY_KEY, direction: 'forward' as const } };
    expect(keepPlace(custom, TODAY, before, after)).toBeNull();
    expect(keepPlace(user, TODAY, [], after)).toBeNull();
  });

  // Found Dec 30 2026: its days are counted from the first juz with memorized pages, so a page of a new juz made today another one.
  describe('juz a day', () => {
    // Juz 28 (542–561), 29 (562–581) and 30 (582–604), from Oct 16: the 17th is Juz 29.
    const juzUser: User = { ...baseUser, scheduleMode: 'juz', dailyJuzCount: 1, scheduleAnchorDate: '2026-10-16T12:00:00' };
    const three = mem(range(542, 604));
    const change = (u: User, was: UserPage[], now: UserPage[]) => ({ ...u, ...keepPlace(u, TODAY, was, now) });
    const withPages = (pages: number[]) => mem([...pages, ...range(542, 604)].sort((a, b) => a - b));

    it('a page of an earlier juz: today and tomorrow keep their juz, and the new one comes round after the last', () => {
      const four = withPages([300]);
      expect(on(juzUser, four, 17)).toEqual(range(542, 561)); // Without it: Juz 28 again.
      const kept = change(juzUser, three, four);
      expect(kept.carryOver).toBeUndefined();
      expect([16, 17, 18, 19, 20].map((d) => on(kept, four, d)[0])).toEqual([542, 562, 582, 300, 542]);
      // And again the same day.
      const five = withPages([200, 300]);
      const twice = change(kept, four, five);
      expect([17, 18, 19, 20, 21].map((d) => on(twice, five, d)[0])).toEqual([562, 582, 200, 300, 542]);
      // Unmarked, both go and nothing else moves.
      const back = change(twice, five, three);
      expect([17, 18, 19].map((d) => on(back, three, d)[0])).toEqual([562, 582, 542]);
    });

    it('a page of today’s own juz is one of its pages; nothing moves', () => {
      const partial = mem([...range(542, 561), ...range(570, 604)]);
      expect(keepPlace(juzUser, TODAY, partial, three)).toBeNull();
      expect(on(juzUser, three, 17)).toEqual(range(562, 581));
    });

    it('today’s juz unmarked whole: today is left with nothing, and tomorrow is still Juz 30', () => {
      const two = mem([...range(542, 561), ...range(582, 604)]);
      const kept = change(juzUser, three, two);
      expect(getPagesForDay(kept, TODAY, two)).toEqual([]);
      expect([18, 19].map((d) => on(kept, two, d)[0])).toEqual([582, 542]);
    });

    it('two juz a day: a juz memorized between today’s two waits its turn', () => {
      const juz = (list: number[]) => mem(range(1, 604).filter((p) => list.includes(juzKeyForPage(p))));
      const two = { ...juzUser, dailyJuzCount: 2 };
      const was = juz([5, 17, 28, 29, 30]);
      const now = juz([5, 14, 17, 28, 29, 30]);
      // The 17th: Juz 28 and 29. The next: Juz 30 and 5.
      expect([...new Set(on(two, was, 17).map(juzKeyForPage))]).toEqual([28, 29]);
      const kept = change(two, was, now);
      expect(getPagesForDay(kept, TODAY, now)).toEqual(on(two, was, 17));
      expect(on(kept, now, 18)[0]).toBe(582);
    });

    it('today held by a carry-over, then the pages as they were again: no page joins today', () => {
      const was = mem(range(1, 604).filter((p) => [2, 10, 11].includes(juzKeyForPage(p))));
      const now = [...mem([1]), ...was];
      const user = { ...juzUser, dailyJuzCount: 2, scheduleShiftPages: 21, scheduleAnchorDate: '2026-09-16T12:00:00' };
      const today = on(user, was, 17);
      const marked = change(user, was, now);
      expect(getPagesForDay(marked, TODAY, now)).toEqual(today);
      expect(getPagesForDay(change(marked, now, was), TODAY, was)).toEqual(today);
    });

    it('days moved within their juz by leftovers keep the page they start on', () => {
      const shifted = { ...juzUser, scheduleShiftPages: 7 };
      expect(on(shifted, three, 17)[0]).toBe(555);
      const four = withPages([300]);
      const kept = change(shifted, three, four);
      expect(getPagesForDay(kept, TODAY, four)).toEqual(on(shifted, three, 17));
      expect(on(kept, four, 18)[0]).toBe(on(shifted, three, 18)[0]);
    });
  });
});

// A plan made By Juz has days of whole ajzaʼ, and a jump keeps them whole (Majd, Dec 30 2026). Before, the days kept their
// sizes over moved pages: after Jump to Juz 21, 402-420, then 421-443.
describe('[JUMP-1] a plan of whole ajzaʼ: the days stay whole after a jump', () => {
  const DAY = new Date(2026, 9, 17);
  const KEY = '2026-10-17';
  const all = mem(range(1, 604));
  const planUser = (days: number[][], fields: Partial<User> = {}): User =>
    ({
      id: 'u', createdAt: '2026-10-01T12:00:00Z', dailyPageCapacity: 5, scheduleMode: 'pages', dailyJuzCount: 1, scheduleShiftPages: 0,
      customPlan: { days, cycleStartDate: '2026-10-15', direction: 'forward' }, ...fields,
    }) as unknown as User;
  const dayOn = (u: User, n: number, pages = all) => getPagesForDay(u, new Date(2026, 9, 17 + n), pages);
  const jump = (u: User, target: Parameters<typeof jumpTo>[1], logs: RevisionLog[] = [], memorized = all) => jumpTo(u, target, { revisionDate: DAY, memorized, logs })!;
  // Juz 1 on Oct 15, so today is Juz 3.
  const juzADay = planUser(buildJuzPlanFromStart(all));

  it('to a juz: that juz today, then the next ones whole, round to the juz before it', () => {
    const { user, startPage, today } = jump(juzADay, { kind: 'juz', juz: 21 });
    expect({ startPage, today }).toEqual({ startPage: 402, today: true });
    expect(dayOn(user, 0)).toEqual(range(402, 421));
    expect(dayOn(user, 1)).toEqual(range(422, 441));
    expect(dayOn(user, 9)).toEqual(range(582, 604));
    expect(dayOn(user, 10)).toEqual(range(1, 21));
    expect(dayOn(user, 29)).toEqual(range(382, 401));
    expect(dayOn(user, 30)).toEqual(range(402, 421));
    expect(user.scheduleShiftPages).toBe(0);
  });

  it('to a page inside a juz: from it to the end of its juz, marked as today, and whole days after', () => {
    const { user, startPage } = jump(juzADay, { kind: 'page', page: 410 });
    expect(startPage).toBe(410);
    expect(dayOn(user, 0)).toEqual(range(410, 421));
    expect(todayMark(user, DAY, all)).toBe(410);
    expect(dayOn(user, 1)).toEqual(range(422, 441));
    expect(dayOn(user, 30)).toEqual(range(402, 421));
  });

  it('to a surah that crosses two ajzaʼ: its part today, the rest with the next juz', () => {
    const { user } = jump(juzADay, { kind: 'surah', surah: 29 });
    expect(dayOn(user, 0)).toEqual(range(396, 401));
    expect(dayOn(user, 1)).toEqual(range(402, 421));
  });

  it('two juz a day: to the second of a day, that juz today and whole days after', () => {
    const two = planUser(buildJuzPlanFromStart(all, { juzPerDay: 2 }));
    const { user } = jump(two, { kind: 'juz', juz: 22 });
    expect(dayOn(user, 0)).toEqual(range(422, 441));
    expect(dayOn(user, 1)).toEqual(range(442, 481));
    expect(dayOn(user, 15)).toEqual(range(402, 441));
  });

  it('in reverse: the days go back a juz at a time', () => {
    const back = planUser(buildJuzPlanFromStart(all, { direction: 'reverse' }));
    const { user } = jump(back, { kind: 'juz', juz: 21 });
    expect(dayOn(user, 0)).toEqual(range(402, 421));
    expect(dayOn(user, 1)).toEqual(range(382, 401));
  });

  it('days off keep their dates; on one, the next day is the chosen juz, whole', () => {
    // Oct 15 Juz 1, 16 Juz 2, 17 off, 18 Juz 3, 19 Juz 4.
    const [a, b, c, d] = [1, 2, 3, 4].map((j) => getPagesForJuz(j));
    const off = planUser([a, b, [], c, d]);
    const { user, startPage, today } = jump(off, { kind: 'page', page: 30 });
    expect({ startPage, today }).toEqual({ startPage: 22, today: false });
    expect(user.customPlan!.days).toEqual([d, a, [], b, c]);
    expect([0, 1, 2, 3, 4, 5].map((n) => dayOn(user, n)[0] ?? null)).toEqual([null, 22, 42, 62, 1, null]);
  });

  it('a day part done: the pages revised stay first and counted, then the chosen juz; Undo puts the plan back', () => {
    const logs = [{ id: 'l', date: KEY, pagesRevised: range(42, 45), pagesSkipped: [], weaknessUpdates: [], durationMinutes: null }] as RevisionLog[];
    const { user } = jump(juzADay, { kind: 'page', page: 410 }, logs);
    expect(dayOn(user, 0)).toEqual([...range(42, 45), ...range(410, 421)]);
    expect(todayMark(user, DAY, all)).toBe(410);
    const undone = undoJump(user, juzADay);
    for (let n = -2; n < 30; n++) expect(dayOn(undone, n)).toEqual(dayOn(juzADay, n));
  });

  it('a plan already moved off its days (an earlier jump, or Keep daily amount) is put back on them', () => {
    const { user } = jump({ ...juzADay, scheduleShiftPages: 7 }, { kind: 'juz', juz: 21 });
    expect(dayOn(user, 0)).toEqual(range(402, 421));
    expect(dayOn(user, 1)).toEqual(range(422, 441));
  });

  it('a few scattered surahs, a juz with one page among them', () => {
    const few = mem([...range(293, 304), 403, ...range(562, 564)]);
    const { user } = jump(planUser(buildJuzPlanFromStart(few)), { kind: 'juz', juz: 21 }, [], few);
    expect([0, 1, 2, 3].map((n) => dayOn(user, n, few))).toEqual([[403], range(562, 564), range(293, 301), range(302, 304)]);
  });

  it('a plan of one day keeps all its pages, from the page chosen and round', () => {
    const one = planUser([getPagesForJuz(30)]);
    const { user } = jump(one, { kind: 'page', page: 590 });
    expect(dayOn(user, 0)).toEqual([...range(590, 604), ...range(582, 589)]);
  });

  it('a plan whose days aren’t whole ajzaʼ keeps each day’s size, as before', () => {
    // Juz 21 on two days: made before the boundaries were the mushaf's.
    const old = planUser([range(382, 404), range(405, 421), range(422, 441)]);
    const { user } = jump(old, { kind: 'juz', juz: 21 });
    expect(user.customPlan).toEqual(old.customPlan);
    expect(dayOn(user, 0)).toEqual(range(402, 421));
    expect(dayOn(user, 1)).toEqual([...range(422, 441), ...range(382, 384)]);
  });
});
