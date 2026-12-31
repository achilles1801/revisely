// Moving an account to the mushaf's own ajzaʼ, and back (SCHED-2, lib/juzSwitch): today never moves, no page is missed,
// and a page comes twice at most once, for random surahs memorized, juz a day, days of the plan and pages added to today.

import fc from 'fast-check';
import { getPagesForDay, getPagesScheduledForDate, juzModeCycle, juzOfPageFor } from '../../../src/lib/algorithm';
import { applyCarryOver, catchUpDayOf, duePagesOf, insightsPagesOn } from '../../../src/lib/carryOver';
import { backFromMushafJuz, toMushafJuz } from '../../../src/lib/juzSwitch';
import { getPagesForSurah } from '../../../src/lib/quranData';
import type { User, UserPage } from '../../../src/types';
import { dayOf } from '../harness/clock';
import { dayAt, memorizedPages, runs, userWith } from './fixtures';

const START = new Date(2026, 9, 1);
const surahsArb = fc.oneof(
  { weight: 1, arbitrary: fc.constant(Array.from({ length: 114 }, (_, i) => i + 1)) },
  { weight: 6, arbitrary: fc.uniqueArray(fc.integer({ min: 1, max: 114 }), { minLength: 1, maxLength: 114 }) },
  // The end of the Qur'an, as most who have begun have it.
  { weight: 3, arbitrary: fc.integer({ min: 2, max: 113 }).map((from) => Array.from({ length: 115 - from }, (_, i) => from + i)) },
);
const planArb = fc.record({ surahs: surahsArb, perDay: fc.constantFrom(1, 1, 1, 2, 3), n: fc.nat({ max: 400 }), shift: fc.constantFrom(0, 0, 0, 3, 17, 44) });
type Plan = { surahs: number[]; perDay: number; n: number; shift: number };

const pagesOf = (surahs: number[]) => [...new Set(surahs.flatMap(getPagesForSurah))].sort((a, b) => a - b);
const accountOf = (p: Plan): User =>
  userWith({ scheduleMode: 'juz', dailyJuzCount: p.perDay, scheduleAnchorDate: '2026-10-01T12:00:00.000Z', createdAt: '2026-10-01T12:00:00.000Z', scheduleShiftPages: p.shift });

/** Everything today is to the user (lib/juzSwitch dayAsShown, read here from the parts). */
const today = (u: User, date: Date, mem: UserPage[]) => {
  const pages = getPagesForDay(u, date, mem);
  return { pages, due: duePagesOf(pages, u, dayOf(date), mem), extra: [...insightsPagesOn(u, dayOf(date))], missed: pages.map((x) => catchUpDayOf(u, dayOf(date), x)) };
};

/** The pages a move brings a second time: from the page its tomorrow starts on up to the one tomorrow had, in the plan's order. */
function comesTwice(before: User, after: User, date: Date, mem: UserPage[]): number[] {
  const order = mem.map((p) => p.pageNumber);
  const from = order.indexOf(getPagesScheduledForDate(after, dayAt(date, 1), mem)[0]);
  const to = order.indexOf(getPagesScheduledForDate(before, dayAt(date, 1), mem)[0]);
  return Array.from({ length: (to - from + order.length) % order.length }, (_, i) => order[(from + i) % order.length]);
}

/** Every page comes round in one cycle from tomorrow, in the plan's order from its start: none is passed over. */
function goesOnInOrder(u: User, date: Date, mem: UserPage[]) {
  const { juzList, juzPerDay, cycle } = juzModeCycle(u, mem)!;
  const order = mem.map((p) => p.pageNumber);
  const seq = Array.from({ length: cycle.length }, (_, i) => getPagesScheduledForDate(u, dayAt(date, 1 + i), mem)).flat();
  const at = order.indexOf(seq[0]);
  const turns = (cycle.length * juzPerDay) / juzList.length;
  expect(seq).toEqual(Array.from({ length: order.length * turns }, (_, i) => order[(at + i) % order.length]));
}

it('[SCHED-2] the move: today is as it was, tomorrow starts on its real juz, and no page is missed', () => {
  let moved = 0;
  let mostWhole = 0;
  let mostOffset = 0;
  fc.assert(
    fc.property(planArb, (p) => {
      const mem = memorizedPages(pagesOf(p.surahs));
      const user = accountOf(p);
      const date = dayAt(START, p.n);
      const move = toMushafJuz(user, date, mem)!;
      expect(move).not.toBeNull();
      const after = { ...user, ...move } as User;
      expect(after.juzDays).toEqual({ by: 'mushaf', since: dayOf(date), before: { anchor: user.scheduleAnchorDate, shift: p.shift } });
      expect(today(after, date, mem)).toEqual(today(user, date, mem));
      if (!move.scheduleAnchorDate) {
        // Nothing of theirs crosses a juz: no day changes.
        for (let i = 0; i < 40; i++) expect(getPagesForDay(after, dayAt(date, i), mem)).toEqual(getPagesForDay(user, dayAt(date, i), mem));
        return;
      }
      moved++;
      const juzOf = juzOfPageFor(after);
      // Each day from tomorrow is whole ajzaʼ.
      for (let i = 1; i <= 31; i++) {
        const pages = getPagesForDay(after, dayAt(date, i), mem);
        const ajza = new Set(pages.map(juzOf));
        expect([...pages].sort((a, b) => a - b)).toEqual(mem.map((x) => x.pageNumber).filter((x) => ajza.has(juzOf(x))));
      }
      goesOnInOrder(after, date, mem);
      const twice = comesTwice(user, after, date, mem);
      if (p.perDay === 1) {
        // Only the start of tomorrow's own juz.
        expect(new Set(twice.map(juzOf)).size).toBeLessThanOrEqual(1);
        if (p.shift === 0) mostWhole = Math.max(mostWhole, twice.length);
        else mostOffset = Math.max(mostOffset, twice.length);
      }
    }),
    { numRuns: runs(1500) },
  );
  expect(moved).toBeGreaterThan(300);
  // With no page offset, 15 at most; an account whose plan was pushed back mid-juz ("Keep daily amount"), under a juz.
  expect(mostWhole).toBeLessThanOrEqual(15);
  expect(mostOffset).toBeLessThan(23);
  if (process.env.JUZ_SWITCH_FIGURES) console.log({ moved, mostWhole, mostOffset });
});

it('[SCHED-2] a day with missed pages, or pages from Insights, added to it: today as it was, or the move waits', () => {
  let waited = 0;
  let went = 0;
  fc.assert(
    fc.property(
      planArb,
      fc.constantFrom<User['carryOverMode']>('shift', 'add'),
      fc.array(fc.nat({ max: 603 }), { minLength: 1, maxLength: 40 }),
      fc.boolean(),
      fc.boolean(),
      (p, carryOverMode, picks, insights, later) => {
        const mem = memorizedPages(pagesOf(p.surahs));
        const date = dayAt(START, p.n);
        const leftovers = [...new Set(picks.map((i) => mem[i % mem.length].pageNumber))];
        const next = later ? { day: dayOf(dayAt(date, 1)), pages: leftovers.slice(0, 5), source: 'insights' as const } : null;
        const plain: User = { ...accountOf(p), carryOverMode, ...(insights ? { carryOver: { day: dayOf(date), pages: leftovers, skip: 0, source: 'insights' as const, ...(next ? { next } : {}) } } : {}) };
        const user = insights ? plain : applyCarryOver(plain, mem, leftovers, date, Object.fromEntries(leftovers.map((x) => [String(x), dayOf(dayAt(date, -1))])));
        const move = toMushafJuz(user, date, mem);
        if (!move) {
          waited++;
          return;
        }
        went++;
        const after = { ...user, ...move } as User;
        expect(today(after, date, mem)).toEqual(today(user, date, mem));
        // Pages put on tomorrow stay on it.
        if (insights && next) expect(getPagesForDay(after, dayAt(date, 1), mem).slice(0, next.pages.length)).toEqual(next.pages);
      },
    ),
    { numRuns: runs(600) },
  );
  expect(waited).toBeGreaterThan(20);
  expect(went).toBeGreaterThan(20);
});

it('[SCHED-2] put back: the same day exactly as it was; later, today as it is and no page missed', () => {
  fc.assert(
    fc.property(planArb, fc.integer({ min: 1, max: 60 }), (p, later) => {
      const mem = memorizedPages(pagesOf(p.surahs));
      const user = accountOf(p);
      const date = dayAt(START, p.n);
      const after = { ...user, ...toMushafJuz(user, date, mem)! } as User;
      const sameDay = { ...after, ...backFromMushafJuz(after, date, mem)! } as User;
      expect(sameDay.juzDays).toBeNull();
      for (let i = 0; i < 40; i++) expect(getPagesForDay(sameDay, dayAt(date, i), mem)).toEqual(getPagesForDay(user, dayAt(date, i), mem));

      const then = dayAt(date, later);
      const back = { ...after, ...backFromMushafJuz(after, then, mem)! } as User;
      expect(back.juzDays).toBeNull();
      expect(today(back, then, mem)).toEqual(today(after, then, mem));
      if (back.scheduleAnchorDate !== after.scheduleAnchorDate) goesOnInOrder(back, then, mem);
    }),
    { numRuns: runs(400) },
  );
});

it('[SCHED-2] the whole Qur’an, on every day of it: 15 pages at most come twice (Juz 3’s day, Al-Baqarah and Ali ʿImran)', () => {
  const mem = memorizedPages(Array.from({ length: 604 }, (_, i) => i + 1));
  const user = accountOf({ surahs: [], perDay: 1, n: 0, shift: 0 });
  const twice = Array.from({ length: 30 }, (_, i) => {
    const date = dayAt(START, i);
    return comesTwice(user, { ...user, ...toMushafJuz(user, date, mem)! } as User, date, mem).length;
  });
  expect(twice).toEqual([0, 0, 15, 0, 0, 6, 9, 15, 5, 6, 14, 7, 0, 0, 3, 0, 0, 5, 4, 3, 6, 4, 6, 1, 1, 2, 0, 0, 0, 0]);
});
