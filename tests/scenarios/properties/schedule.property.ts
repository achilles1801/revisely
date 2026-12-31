// The schedule (algorithm.getPagesScheduledForDate and the plan builders): the
// sliding window from the anchor, custom plans, juz mode, and the editor's view
// of them, for random memorized sets, capacities, anchors and zones.

import fc from 'fast-check';
import {
  buildAutoBalancePlanDays,
  buildDefaultPlanDays,
  calendarDaysBetween,
  getPagesForDay,
  getPagesScheduledForDate,
  juzOfPageFor,
  scheduleStartDay,
  scheduleStartingByToday,
  scheduledDaysFrom,
  shiftScheduleAnchor,
} from '../../../src/lib/algorithm';
import { applyCarryOver, findLeftoverPages } from '../../../src/lib/carryOver';
import { jumpTo, keepPlace } from '../../../src/lib/jump';
import {
  buildBalancedPlanFromStart,
  buildJuzPlanFromStart,
  rotateCustomPlanToToday,
} from '../../../src/lib/planBuilder';
import { getJuzForPage } from '../../../src/lib/quranData';
import type { User } from '../../../src/types';
import { dayOf } from '../harness/clock';
import {
  ALL_ZONES,
  customPlan,
  dayAt,
  dayFromIndex,
  dayIndexArb,
  dstDays,
  instantArb,
  memorizedPages,
  memorizedSetArb,
  parseDay,
  planDaysArb,
  restoreZone,
  runs,
  session,
  timeOfDayArb,
  useZone,
  userWith,
  zoneArb,
} from './fixtures';

afterEach(() => restoreZone());

const DST_DAYS = new Map<string, string[]>();
beforeAll(() => {
  for (const zone of ALL_ZONES) {
    useZone(zone);
    DST_DAYS.set(zone, dstDays());
  }
  restoreZone();
});

const sortedUnique = (xs: readonly number[]) => [...new Set(xs)].sort((a, b) => a - b);
const isUnique = (xs: readonly number[]) => new Set(xs).size === xs.length;
const anchorDayOf = (user: User) => {
  const a = new Date(user.scheduleAnchorDate);
  return new Date(a.getFullYear(), a.getMonth(), a.getDate());
};
/** Juz a day on an account made before the mushaf's own ajzaʼ, and on one marked for them (SCHED-2). */
const juzDaysArb = fc.constantFrom<User['juzDays']>(undefined, null, { by: 'mushaf' });

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** The cycle's flat sequence read `k` pages earlier: what a shift of k does to it. */
const rotateBack = (flat: readonly number[], k: number) =>
  flat.map((_, i) => flat[(((i - k) % flat.length) + flat.length) % flat.length]);

// Anchors in early 2025, so every later day of 2025–2027 is on the schedule.
const earlyAnchorArb = fc.integer({ min: Date.UTC(2025, 0, 1), max: Date.UTC(2025, 2, 1) });

const slidingArb = fc.record({
  zone: zoneArb,
  pages: memorizedSetArb,
  capacity: fc.integer({ min: 1, max: 700 }),
  anchor: instantArb,
  shift: fc.oneof(fc.constant(0), fc.nat({ max: 2000 })),
});
type Sliding = { zone: string; pages: number[]; capacity: number; anchor: number; shift: number };
const slidingUser = (s: Sliding): User =>
  userWith({
    dailyPageCapacity: s.capacity,
    scheduleAnchorDate: new Date(s.anchor).toISOString(),
    scheduleShiftPages: s.shift,
  });

/** A day d ≥ the anchor's day: often a DST day of the zone (or next to one). */
function dayOnSchedule(zone: string, pick: number, from: Date): Date {
  const dst = DST_DAYS.get(zone)!;
  const candidates = dst.map(parseDay).filter((d) => d >= from);
  if (candidates.length > 0 && pick % 3 !== 0) return dayAt(candidates[pick % candidates.length], (pick % 5) - 2);
  return dayAt(from, pick % 900);
}

describe('[SCHED-1] [SCHED-5] [DAY-6] sliding-window schedule', () => {
  it('gives each day min(capacity, total) pages, all memorized, none twice', () => {
    fc.assert(
      fc.property(slidingArb, fc.nat({ max: 1200 }), timeOfDayArb, (s, n, [h, m]) => {
        useZone(s.zone);
        const user = slidingUser(s);
        const mem = memorizedPages(s.pages);
        const date = dayAt(anchorDayOf(user), n, h, m);
        const pages = getPagesScheduledForDate(user, date, mem);
        expect(pages.length).toBe(Math.min(s.capacity, s.pages.length));
        expect(isUnique(pages)).toBe(true);
        const set = new Set(s.pages);
        expect(pages.every((p) => set.has(p))).toBe(true);
      }),
      { numRuns: runs(300) },
    );
  });

  it('covers every memorized page within ceil(total / perDay) consecutive days', () => {
    fc.assert(
      fc.property(slidingArb, fc.nat({ max: 1200 }), (s0, n) => {
        // Keep a pass to at most 80 days, so a run stays quick.
        const s = { ...s0, capacity: Math.max(s0.capacity, Math.ceil(s0.pages.length / 80)) };
        useZone(s.zone);
        const user = slidingUser(s);
        const mem = memorizedPages(s.pages);
        const perDay = Math.min(s.capacity, s.pages.length);
        const days = scheduledDaysFrom(user, mem, dayAt(anchorDayOf(user), n), Math.ceil(s.pages.length / perDay));
        expect(sortedUnique(days.flat())).toEqual(sortedUnique(s.pages));
      }),
      { numRuns: runs(200) },
    );
  });

  it('continues day to day: each day starts where the day before ended (wrapping), across DST changes, in every zone', () => {
    fc.assert(
      fc.property(
        zoneArb,
        memorizedSetArb,
        fc.integer({ min: 1, max: 700 }),
        earlyAnchorArb,
        fc.nat({ max: 2000 }),
        fc.nat(),
        timeOfDayArb,
        (zone, pages, capacity, anchor, shift, pick, [h, m]) => {
          useZone(zone);
          const user = slidingUser({ zone, pages, capacity, anchor, shift });
          const mem = memorizedPages(pages);
          const sorted = sortedUnique(pages);
          const total = sorted.length;
          const perDay = Math.min(capacity, total);
          const start = dayOnSchedule(zone, pick, anchorDayOf(user));
          let prevPos: number | null = null;
          for (let i = 0; i < 8; i++) {
            const day = getPagesScheduledForDate(user, dayAt(start, i, h, m), mem);
            const pos = sorted.indexOf(day[0]);
            // The day is a run of the memorized pages in order, wrapping.
            expect(day).toEqual(Array.from({ length: perDay }, (_, k) => sorted[(pos + k) % total]));
            if (prevPos !== null) expect(pos).toBe((prevPos + perDay) % total);
            prevPos = pos;
          }
        },
      ),
      { numRuns: runs(300) },
    );
  });

  it('gives no pages before the anchor’s day, and pages from its first minute', () => {
    fc.assert(
      fc.property(slidingArb, fc.integer({ min: 1, max: 800 }), timeOfDayArb, (s, k, [h, m]) => {
        useZone(s.zone);
        const user = slidingUser(s);
        const mem = memorizedPages(s.pages);
        const anchorDay = anchorDayOf(user);
        expect(getPagesScheduledForDate(user, dayAt(anchorDay, -k, h, m), mem)).toEqual([]);
        expect(getPagesScheduledForDate(user, dayAt(anchorDay, -1, 23, 59), mem)).toEqual([]);
        expect(getPagesScheduledForDate(user, anchorDay, mem).length).toBeGreaterThan(0);
      }),
      { numRuns: runs(300) },
    );
  });

  it('is what the plan editor shows: buildDefaultPlanDays(today) = the live days from today', () => {
    fc.assert(
      fc.property(slidingArb, fc.nat({ max: 1200 }), timeOfDayArb, (s, n, [h, m]) => {
        useZone(s.zone);
        const user = slidingUser(s);
        const mem = memorizedPages(s.pages);
        const today = dayAt(anchorDayOf(user), n, h, m);
        const shown = buildDefaultPlanDays(user, mem, 'forward', today);
        expect(scheduledDaysFrom(user, mem, today, shown.length)).toEqual(shown);
      }),
      { numRuns: runs(200) },
    );
  });
});

const customArb = fc
  .record({ zone: zoneArb, pages: memorizedSetArb, start: dayIndexArb, shift: fc.oneof(fc.constant(0), fc.nat({ max: 2000 })) })
  .chain((r) => planDaysArb(r.pages.slice(0, 60)).map((days) => ({ ...r, days })));
type Custom = { zone: string; pages: number[]; start: number; shift: number; days: number[][] };
const customUser = (c: Custom): User =>
  userWith({ customPlan: customPlan(c.days, dayOf(dayFromIndex(c.start))), scheduleShiftPages: c.shift });

/** A plan holding each page at most once (some days off). */
const distinctPlanArb = fc
  .record({
    pages: fc.uniqueArray(fc.integer({ min: 1, max: 604 }), { minLength: 1, maxLength: 60 }),
    cuts: fc.array(fc.nat({ max: 60 }), { maxLength: 12 }),
    start: dayIndexArb,
  })
  .map(({ pages, cuts, start }) => {
    const points = [...cuts.map((c) => c % (pages.length + 1)), pages.length].sort((a, b) => a - b);
    const days: number[][] = [];
    let from = 0;
    for (const to of points) {
      days.push(pages.slice(from, to));
      from = to;
    }
    return { days, start };
  });

describe('[SCHED-3] [SCHED-6] custom plan', () => {
  it('loops with period days.length from its start, and gives nothing before it', () => {
    fc.assert(
      fc.property(customArb, fc.nat({ max: 900 }), fc.integer({ min: 1, max: 400 }), timeOfDayArb, (c, j, k, [h, m]) => {
        useZone(c.zone);
        const user = customUser(c);
        const mem = memorizedPages(c.pages);
        const start = parseDay(user.customPlan!.cycleStartDate);
        const n = c.days.length;
        expect(getPagesScheduledForDate(user, dayAt(start, j + n, h, m), mem)).toEqual(
          getPagesScheduledForDate(user, dayAt(start, j), mem),
        );
        expect(getPagesScheduledForDate(user, dayAt(start, -k, h, m), mem)).toEqual([]);
      }),
      { numRuns: runs(300) },
    );
  });

  it('with no shift, day j is days[j mod n]', () => {
    fc.assert(
      fc.property(customArb, fc.nat({ max: 900 }), timeOfDayArb, (c, j, [h, m]) => {
        useZone(c.zone);
        const user = customUser({ ...c, shift: 0 });
        const start = parseDay(user.customPlan!.cycleStartDate);
        expect(getPagesScheduledForDate(user, dayAt(start, j, h, m), memorizedPages(c.pages))).toEqual(
          c.days[j % c.days.length],
        );
      }),
      { numRuns: runs(300) },
    );
  });

  it('with a shift of k keeps every day’s size', () => {
    fc.assert(
      fc.property(customArb, fc.nat({ max: 50 }), (c, cycles) => {
        useZone(c.zone);
        const user = customUser(c);
        const mem = memorizedPages(c.pages);
        const n = c.days.length;
        const first = dayAt(parseDay(user.customPlan!.cycleStartDate), cycles * n);
        const cycle = scheduledDaysFrom(user, mem, first, n);
        expect(cycle.map((d) => d.length)).toEqual(c.days.map((d) => d.length));
      }),
      { numRuns: runs(300) },
    );
  });

  it('with a shift of k, one cycle reads the plan’s pages k earlier when the plan holds each page once', () => {
    fc.assert(
      fc.property(distinctPlanArb, fc.nat({ max: 2000 }), fc.nat({ max: 50 }), zoneArb, ({ days, start }, shift, cycles, zone) => {
        useZone(zone);
        const user = userWith({ customPlan: customPlan(days, dayOf(dayFromIndex(start))), scheduleShiftPages: shift });
        const mem = memorizedPages(days.flat());
        const n = days.length;
        // Any whole cycle from the start (cycles later) reads the same.
        const first = dayAt(parseDay(user.customPlan!.cycleStartDate), cycles * n);
        const flat = days.flat();
        expect(scheduledDaysFrom(user, mem, first, n).flat()).toEqual(flat.length ? rotateBack(flat, shift) : []);
      }),
      { numRuns: runs(300) },
    );
  });

  it('with a shift, never puts a page twice on one day when the plan holds each page once', () => {
    fc.assert(
      fc.property(distinctPlanArb, fc.nat({ max: 2000 }), fc.nat({ max: 400 }), zoneArb, ({ days, start }, shift, j, zone) => {
        useZone(zone);
        const user = userWith({ customPlan: customPlan(days, dayOf(dayFromIndex(start))), scheduleShiftPages: shift });
        const pages = getPagesScheduledForDate(user, dayAt(parseDay(user.customPlan!.cycleStartDate), j), memorizedPages(days.flat()));
        expect(isUnique(pages)).toBe(true);
      }),
      { numRuns: runs(300) },
    );
  });

  // Was a known bug (fixed Nov 2026, algorithm.shiftedCycleDay): a shift reads
  // each day as a window over the plan's flat page sequence. When the plan has a
  // page on two neighbouring days (a page shared by the surah ending one day and
  // the surah starting the next), a shifted window could cover both copies, and
  // that day held the page twice: [[1,2],[2,3]] with shift 1 gave day 1 [2, 2].
  // The window now takes the page once and goes on to the next page.
  it('with a shift, never puts a page twice on one day (plans may repeat a page on different days)', () => {
    fc.assert(
      fc.property(customArb, fc.nat({ max: 900 }), (c, j) => {
        useZone(c.zone);
        const user = customUser(c);
        const pages = getPagesScheduledForDate(user, dayAt(parseDay(user.customPlan!.cycleStartDate), j), memorizedPages(c.pages));
        expect(isUnique(pages)).toBe(true);
      }),
      {
        numRuns: runs(300),
        examples: [[{ zone: 'UTC', pages: [1, 2, 3], start: 0, shift: 1, days: [[1, 2], [2, 3]] }, 1]],
      },
    );
  });

  it('with a shift, a day reads the plan’s pages in order from k pages earlier, each page once', () => {
    fc.assert(
      fc.property(customArb, fc.nat({ max: 900 }), (c, j) => {
        useZone(c.zone);
        const user = customUser(c);
        const n = c.days.length;
        const idx = j % n;
        const day = c.days[idx];
        const pages = getPagesScheduledForDate(user, dayAt(parseDay(user.customPlan!.cycleStartDate), j), memorizedPages(c.pages));
        if (day.length === 0 || c.shift === 0) return;
        // By hand: the plan's pages in order, from k before this day's first, each taken once.
        const flat = c.days.flat();
        let pos = 0;
        for (let i = 0; i < idx; i++) pos += c.days[i].length;
        const expected: number[] = [];
        for (let i = 0; expected.length < day.length && i < flat.length; i++) {
          const p = flat[(((pos - c.shift + i) % flat.length) + flat.length) % flat.length];
          if (!expected.includes(p)) expected.push(p);
        }
        expect(pages).toEqual(expected);
      }),
      { numRuns: runs(300) },
    );
  });

  it('example: one leftover carried with Keep daily amount; a cycle later no day shows page 582 twice', () => {
    const plan = customPlan([[1, 2, 3], [580, 581, 582], [582, 583, 584]], '2026-10-15');
    const user = userWith({ customPlan: plan });
    const mem = memorizedPages([1, 2, 3, 580, 581, 582, 583, 584]);
    // Oct 16 = [580, 581, 582], only 580 revised; Oct 17 carries [581] (582 is on Oct 17 already).
    const oct17 = new Date(2026, 9, 17);
    const log = session('2026-10-16', [580], { assignedPages: [580, 581, 582] });
    const leftovers = findLeftoverPages([log], '2026-10-17', getPagesForDay(user, oct17, mem), new Set(mem.map((p) => p.pageNumber)));
    expect(leftovers).toEqual([581]);
    const carried = applyCarryOver(user, mem, leftovers, oct17);
    // Oct 20 is the same plan day as Oct 17, a cycle later.
    const oct20 = getPagesForDay(carried, new Date(2026, 9, 20), mem);
    expect(oct20).toEqual([...new Set(oct20)]);
    // Window [582, 582, 583] takes 582 once and goes on to 584.
    expect(oct20).toEqual([582, 583, 584]);
  });

  it('opens in the editor on today’s day: rotateCustomPlanToToday = the live days from today', () => {
    fc.assert(
      fc.property(customArb, fc.nat({ max: 900 }), timeOfDayArb, (c, j, [h, m]) => {
        useZone(c.zone);
        const user = customUser({ ...c, shift: 0 });
        const today = dayAt(parseDay(user.customPlan!.cycleStartDate), j, h, m);
        const shown = rotateCustomPlanToToday(user.customPlan!, today);
        expect(scheduledDaysFrom(user, memorizedPages(c.pages), today, shown.length)).toEqual(shown);
      }),
      { numRuns: runs(300) },
    );
  });
});

describe('[SCHED-5] moving the schedule', () => {
  it('shiftScheduleAnchor(δ) moves every day’s pages δ days later (automatic and custom), DST or not', () => {
    fc.assert(
      fc.property(
        fc.oneof(slidingArb.map((s) => ({ s, c: null })), customArb.map((c) => ({ s: null, c }))),
        fc.integer({ min: -60, max: 60 }),
        fc.integer({ min: -30, max: 900 }),
        timeOfDayArb,
        ({ s, c }, delta, j, [h, m]) => {
          const zone = (s ?? c)!.zone;
          useZone(zone);
          const user = s ? slidingUser(s) : customUser(c!);
          const mem = memorizedPages((s ?? c)!.pages);
          const moved = shiftScheduleAnchor(user, delta);
          const day = dayAt(scheduleStartDay(user), j, h, m);
          expect(getPagesScheduledForDate(moved, dayAt(day, delta, h, m), mem)).toEqual(
            getPagesScheduledForDate(user, day, mem),
          );
          expect(calendarDaysBetween(scheduleStartDay(user), scheduleStartDay(moved))).toBe(delta);
        },
      ),
      { numRuns: runs(300) },
    );
  });

  it('scheduleStartingByToday starts a future schedule today, and leaves a started one alone', () => {
    fc.assert(
      fc.property(slidingArb, fc.integer({ min: -400, max: 400 }), timeOfDayArb, (s, n, [h, m]) => {
        useZone(s.zone);
        const user = slidingUser(s);
        const mem = memorizedPages(s.pages);
        const today = dayAt(anchorDayOf(user), n, h, m);
        const moved = scheduleStartingByToday(user, today);
        if (n >= 0) {
          expect(moved).toBeNull();
        } else {
          expect(moved).not.toBeNull();
          expect(calendarDaysBetween(scheduleStartDay(moved!), today)).toBe(0);
          expect(getPagesScheduledForDate(moved!, today, mem).length).toBeGreaterThan(0);
        }
      }),
      { numRuns: runs(300) },
    );
  });
});

// Found Dec 30 2026: the second time pages between today's own were marked memorized on one day, tomorrow lost its
// start and began on pages revised today. Any run of marks and unmarks on one day keeps both.
describe('[SCHED-5] pages memorized or unmarked through one day', () => {
  const changeArb = fc.record({ from: fc.integer({ min: 1, max: 604 }), size: fc.integer({ min: 1, max: 40 }), mark: fc.boolean() });

  it('today keeps its pages (those still memorized) and tomorrow its start, however many times', () => {
    let kept = 0;
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 604 }), { minLength: 90, maxLength: 400 }),
        fc.integer({ min: 1, max: 25 }),
        fc.nat({ max: 700 }),
        fc.option(fc.record({ page: fc.nat({ max: 1000 }), revised: fc.nat({ max: 25 }) }), { nil: null }),
        fc.array(changeArb, { minLength: 1, maxLength: 6 }),
        (start, capacity, n, jump, changes) => {
          let numbers = sortedUnique(start);
          let user = userWith({ dailyPageCapacity: capacity, scheduleAnchorDate: '2025-01-01T12:00:00.000Z' });
          const today = dayAt(new Date(2025, 0, 1), n);
          const tomorrow = dayAt(today, 1);
          if (jump) {
            const held = getPagesForDay(user, today, memorizedPages(numbers));
            const logs = [session(dayOf(today), held.slice(0, jump.revised), { assignedPages: held })];
            const page = numbers[jump.page % numbers.length];
            user = jumpTo(user, { kind: 'page', page }, { revisionDate: today, memorized: memorizedPages(numbers), logs })!.user;
          }
          const held = new Set<number>();
          for (const change of changes) {
            const mem = memorizedPages(numbers);
            const had = getPagesForDay(user, today, mem);
            for (const p of had) held.add(p);
            const starts = getPagesScheduledForDate(user, tomorrow, mem)[0];
            const range = Array.from({ length: change.size }, (_, i) => change.from + i).filter((p) => p <= 604);
            const added = change.mark ? range.filter((p) => !numbers.includes(p)) : [];
            // Tomorrow's first page and one of today's stay memorized, and a few days' worth in all.
            const removed = change.mark ? [] : range.filter((p) => p !== starts && p !== had[0]);
            const next = sortedUnique([...numbers.filter((p) => !removed.includes(p)), ...added]);
            if (next.length < capacity * 3) continue;
            const after = memorizedPages(next);
            const fields = keepPlace(user, today, mem, after);
            if (fields?.carryOver) kept++;
            user = { ...user, ...(fields ?? {}) };
            numbers = next;
            // One of today's own unmarked and marked again may come back to it; no other page joins.
            const again = (p: number) => held.has(p) && added.includes(p);
            expect(getPagesForDay(user, today, after).filter((p) => !again(p))).toEqual(had.filter((p) => next.includes(p)));
            // A page memorized right before tomorrow's first is tomorrow's, in its turn.
            const now = getPagesScheduledForDate(user, tomorrow, after)[0];
            if (now !== starts) expect(added).toContain(now);
          }
        },
      ),
      { numRuns: runs(300) },
    );
    expect(kept).toBeGreaterThan(20);
  });

  // Found Dec 30 2026: the days of juz a day are counted from the first juz with memorized pages, so a page of a new juz
  // turned today into another juz.
  it('juz a day: today keeps its juz and tomorrow its start, however many times', () => {
    let moved = 0;
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 30 }), { minLength: 2, maxLength: 30 }),
        fc.integer({ min: 1, max: 3 }),
        fc.nat({ max: 700 }),
        fc.option(fc.nat({ max: 60 }), { nil: 0 }),
        fc.array(changeArb, { minLength: 1, maxLength: 6 }),
        juzDaysArb,
        (ajza, juzPerDay, n, shift, changes, juzDays) => {
          const juzOf = juzOfPageFor({ juzDays });
          let numbers = Array.from({ length: 604 }, (_, i) => i + 1).filter((p) => ajza.includes(juzOf(p)));
          let user = userWith({
            scheduleMode: 'juz',
            juzDays,
            dailyJuzCount: juzPerDay,
            scheduleShiftPages: shift,
            scheduleAnchorDate: '2025-01-01T12:00:00.000Z',
          });
          const today = dayAt(new Date(2025, 0, 1), n);
          const tomorrow = dayAt(today, 1);
          const held = new Set<number>();
          for (const change of changes) {
            const mem = memorizedPages(numbers);
            const had = getPagesForDay(user, today, mem);
            for (const p of had) held.add(p);
            const starts = getPagesScheduledForDate(user, tomorrow, mem)[0];
            const range = Array.from({ length: change.size }, (_, i) => change.from + i).filter((p) => p <= 604);
            const added = change.mark ? range.filter((p) => !numbers.includes(p)) : [];
            const removed = change.mark ? [] : range.filter((p) => p !== starts && p !== had[0]);
            const next = sortedUnique([...numbers.filter((p) => !removed.includes(p)), ...added]);
            // More juz than a day takes, so tomorrow isn't today again.
            if (new Set(next.map(juzOf)).size <= juzPerDay || new Set(numbers.map(juzOf)).size <= juzPerDay) continue;
            const after = memorizedPages(next);
            const fields = keepPlace(user, today, mem, after);
            if (fields?.scheduleAnchorDate) moved++;
            user = { ...user, ...(fields ?? {}) };
            numbers = next;
            // Today's pages stay; one memorized in today's own juz is one of its pages (SCHED-2), and no other joins.
            const now = getPagesForDay(user, today, after);
            const todays = new Set(had.map(juzOf));
            const joined = (p: number) => added.includes(p) && (held.has(p) || todays.has(juzOf(p)));
            expect(now.filter((p) => !joined(p))).toEqual(had.filter((p) => next.includes(p)));
            // Tomorrow is the same juz; or one just memorized that comes between today's and it, in its turn.
            const first = getPagesScheduledForDate(user, tomorrow, after)[0];
            if (juzOf(first) !== juzOf(starts)) expect(added).toContain(first);
            // The start is never later than it was: the days before are still read from the plan.
            expect(calendarDaysBetween(new Date(user.scheduleAnchorDate), today)).toBeGreaterThanOrEqual(n);
          }
        },
      ),
      { numRuns: runs(300) },
    );
    expect(moved).toBeGreaterThan(20);
  });
});

describe('[SCHED-2] juz mode', () => {
  const juzArb = fc.record({
    zone: zoneArb,
    pages: memorizedSetArb,
    juzPerDay: fc.integer({ min: 1, max: 31 }),
    anchor: instantArb,
    juzDays: juzDaysArb,
  });
  type Juz = { zone: string; pages: number[]; juzPerDay: number; anchor: number; juzDays: User['juzDays'] };
  const juzUser = (j: Juz, shift = 0): User =>
    userWith({
      scheduleMode: 'juz',
      juzDays: j.juzDays,
      dailyJuzCount: j.juzPerDay,
      scheduleAnchorDate: new Date(j.anchor).toISOString(),
      scheduleShiftPages: shift,
    });

  it('gives each day exactly the memorized pages of that day’s juz slot, and every juz comes round', () => {
    fc.assert(
      fc.property(juzArb, fc.nat({ max: 1000 }), timeOfDayArb, (j, n, [h, m]) => {
        useZone(j.zone);
        const user = juzUser(j);
        const mem = memorizedPages(j.pages);
        const juzOf = juzOfPageFor(user);
        const juzList = sortedUnique(j.pages.map(juzOf));
        const L = juzList.length;
        const per = Math.max(1, Math.min(j.juzPerDay, L));
        const first = dayAt(anchorDayOf(user), n, h, m);
        const seen = new Map<number, number>();
        const cycleLength = L / gcd(L, per);
        for (let i = 0; i < cycleLength; i++) {
          const slot = Array.from({ length: per }, (_, t) => juzList[((n + i) * per + t) % L]);
          const pages = getPagesScheduledForDate(user, dayAt(first, i, h, m), mem);
          expect(isUnique(pages)).toBe(true);
          expect(pages.every((p) => slot.includes(juzOf(p)))).toBe(true);
          expect(sortedUnique(pages)).toEqual(sortedUnique(j.pages.filter((p) => slot.includes(juzOf(p)))));
          for (const juz of slot) seen.set(juz, (seen.get(juz) ?? 0) + 1);
        }
        // Over one cycle every juz holding memorized pages comes round, each equally often.
        expect([...seen.keys()].sort((a, b) => a - b)).toEqual(juzList);
        expect(new Set(seen.values()).size).toBe(1);
        expect(seen.get(juzList[0])).toBe(per / gcd(L, per));
      }),
      { numRuns: runs(80) },
    );
  });

  it('with a shift of k keeps every day’s size, and one cycle reads its pages k earlier', () => {
    fc.assert(
      fc.property(juzArb, fc.nat({ max: 3000 }), fc.nat({ max: 20 }), (j, shift, cycles) => {
        useZone(j.zone);
        const mem = memorizedPages(j.pages);
        const plain = juzUser(j);
        const shifted = juzUser(j, shift);
        const juzList = sortedUnique(j.pages.map(juzOfPageFor(j)));
        const per = Math.max(1, Math.min(j.juzPerDay, juzList.length));
        const cycleLength = juzList.length / gcd(juzList.length, per);
        const first = dayAt(anchorDayOf(plain), cycles * cycleLength);
        const before = scheduledDaysFrom(plain, mem, first, cycleLength);
        const after = scheduledDaysFrom(shifted, mem, first, cycleLength);
        expect(after.map((d) => d.length)).toEqual(before.map((d) => d.length));
        expect(after.flat()).toEqual(rotateBack(before.flat(), shift));
        // A juz's pages come round once per turn of the juz list, so no shifted day repeats a page.
        expect(after.every(isUnique)).toBe(true);
      }),
      { numRuns: runs(40) },
    );
  });
});

describe('[SCHED-4] plan builders, forward and reverse', () => {
  it('balanced from a start page: both directions hold every memorized page once, in days of at most the quota', () => {
    fc.assert(
      fc.property(memorizedSetArb, fc.integer({ min: 1, max: 700 }), fc.option(fc.integer({ min: 1, max: 604 })), (pages, perDay, startPage) => {
        const forward = buildBalancedPlanFromStart(pages, { pagesPerDay: perDay, startPage, direction: 'forward' });
        const reverse = buildBalancedPlanFromStart(pages, { pagesPerDay: perDay, startPage, direction: 'reverse' });
        for (const plan of [forward, reverse]) {
          expect(isUnique(plan.flat())).toBe(true);
          expect(sortedUnique(plan.flat())).toEqual(sortedUnique(pages));
          expect(plan.every((d) => d.length >= 1 && d.length <= perDay)).toBe(true);
          const sizes = plan.map((d) => d.length);
          expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        }
        expect(reverse.length).toBe(forward.length);
      }),
      { numRuns: runs(300) },
    );
  });

  it('by juz: both directions hold the same pages, each once', () => {
    fc.assert(
      fc.property(memorizedSetArb, fc.integer({ min: 1, max: 30 }), fc.option(fc.integer({ min: 1, max: 604 })), (pages, juzPerDay, startPage) => {
        const mem = memorizedPages(pages);
        const forward = buildJuzPlanFromStart(mem, { juzPerDay, startPage, direction: 'forward' });
        const reverse = buildJuzPlanFromStart(mem, { juzPerDay, startPage, direction: 'reverse' });
        expect(isUnique(forward.flat())).toBe(true);
        expect(isUnique(reverse.flat())).toBe(true);
        expect(sortedUnique(forward.flat())).toEqual(sortedUnique(pages));
        expect(sortedUnique(reverse.flat())).toEqual(sortedUnique(pages));
        expect(reverse.length).toBe(forward.length);
      }),
      { numRuns: runs(300) },
    );
  });

  it('[SCHED-2] by juz: each day is whole ajzaʼ of the mushaf, and today is the juz of the page picked', () => {
    fc.assert(
      fc.property(memorizedSetArb, fc.integer({ min: 1, max: 5 }), fc.nat(), fc.constantFrom('forward' as const, 'reverse' as const), (pages, juzPerDay, at, direction) => {
        const mem = memorizedPages(pages);
        const startPage = pages[at % pages.length];
        const days = buildJuzPlanFromStart(mem, { juzPerDay, startPage, direction });
        const juzOfDay = days.map((d) => [...new Set(d.map(getJuzForPage))]);
        // No juz is on two days, so every day holds all of its juz' memorized pages.
        expect(isUnique(juzOfDay.flat())).toBe(true);
        expect(juzOfDay.every((j, i) => j.length === juzPerDay || i === days.length - 1)).toBe(true);
        expect(juzOfDay[0][0]).toBe(getJuzForPage(startPage));
      }),
      { numRuns: runs(300) },
    );
  });

  it('auto-balance and the default plan: both directions cover the same pages in the same number of days', () => {
    fc.assert(
      fc.property(slidingArb, fc.nat({ max: 600 }), (s, n) => {
        useZone(s.zone);
        const user = slidingUser({ ...s, shift: 0 });
        const mem = memorizedPages(s.pages);
        const today = dayAt(anchorDayOf(user), n);
        for (const build of [
          (dir: 'forward' | 'reverse') => buildAutoBalancePlanDays(user, mem, dir),
          (dir: 'forward' | 'reverse') => buildDefaultPlanDays(user, mem, dir, today),
        ]) {
          const forward = build('forward');
          const reverse = build('reverse');
          expect(sortedUnique(reverse.flat())).toEqual(sortedUnique(forward.flat()));
          expect(sortedUnique(forward.flat())).toEqual(sortedUnique(s.pages));
          expect(reverse.map((d) => d.length)).toEqual(forward.map((d) => d.length));
        }
      }),
      { numRuns: runs(200) },
    );
  });
});
