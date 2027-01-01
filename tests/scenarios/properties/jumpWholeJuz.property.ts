// Jump to… on a plan made By Juz (BEHAVIOUR.md JUMP-1, SCHED-2): the days stay whole ajzaʼ, on random memorized pages,
// one to three juz a day, both directions, days off, an earlier shift, and a jump to any juz, surah or page.
import * as fc from 'fast-check';
import { getPagesForDay, ownScheduledPages } from '../../../src/lib/algorithm';
import { jumpTo, targetPages, todayMark, undoJump, type JumpTarget } from '../../../src/lib/jump';
import { buildJuzPlanFromStart } from '../../../src/lib/planBuilder';
import { dateToLocalISODay } from '../../../src/lib/schedulePlans';
import type { RevisionLog, User } from '../../../src/types';
import { memorizedPages, memorizedSetArb, runs } from './fixtures';

const TODAY = new Date(2026, 9, 17);
const dayAfter = (n: number) => new Date(2026, 9, 17 + n);

const planArb = fc
  .record({
    pages: memorizedSetArb,
    juzPerDay: fc.integer({ min: 1, max: 3 }),
    direction: fc.constantFrom('forward' as const, 'reverse' as const),
    /** Where days off go in. */
    off: fc.array(fc.nat({ max: 40 }), { maxLength: 4 }),
    /** How many days ago the plan began. */
    ago: fc.nat({ max: 70 }),
    shift: fc.oneof({ weight: 3, arbitrary: fc.constant(0) }, { weight: 1, arbitrary: fc.nat({ max: 50 }) }),
    target: fc.oneof(
      fc.record({ kind: fc.constant('juz' as const), juz: fc.integer({ min: 1, max: 30 }) }),
      fc.record({ kind: fc.constant('surah' as const), surah: fc.integer({ min: 1, max: 114 }) }),
      fc.record({ kind: fc.constant('page' as const), page: fc.integer({ min: 1, max: 604 }) }),
    ) as fc.Arbitrary<JumpTarget>,
    /** How many of today's pages are revised already. */
    done: fc.nat({ max: 6 }),
  })
  .map((s) => {
    const memorized = memorizedPages(s.pages);
    const days = buildJuzPlanFromStart(memorized, { juzPerDay: s.juzPerDay, direction: s.direction });
    for (const at of s.off) days.splice(at % (days.length + 1), 0, []);
    const user = {
      id: 'u', createdAt: '2026-01-01T12:00:00Z', dailyPageCapacity: 5, scheduleMode: 'pages', dailyJuzCount: 1, scheduleShiftPages: s.shift,
      customPlan: { days, cycleStartDate: dateToLocalISODay(dayAfter(-s.ago)), direction: s.direction },
    } as unknown as User;
    return { ...s, memorized, days, user };
  })
  .filter((s) => s.days.filter((d) => d.length > 0).length > 1);

describe('[JUMP-1] a plan made By Juz: a jump keeps its days whole', () => {
  it('today starts at the target, the days after are the plan’s own in order, days off keep their dates, and Undo puts it back', () => {
    fc.assert(
      fc.property(planArb, ({ user, memorized, days, target, done }) => {
        const revised = getPagesForDay(user, TODAY, memorized).slice(0, done);
        const logs = (revised.length ? [{ id: 'l', date: '2026-10-17', pagesRevised: revised, pagesSkipped: [], weaknessUpdates: [], durationMinutes: null }] : []) as RevisionLog[];
        const wanted = new Set(targetPages(target));
        const result = jumpTo(user, target, { revisionDate: TODAY, memorized, logs });
        if (!days.flat().some((p) => wanted.has(p))) return expect(result).toBeNull();
        const { user: after, startPage, today } = result!;
        const on = (n: number) => getPagesForDay(after, dayAfter(n), memorized);
        const offBefore = days.map((_, n) => getPagesForDay({ ...user, carryOver: null } as User, dayAfter(n), memorized).length === 0);

        // Today: what was revised, then from the target's page to the end of its day.
        const own = ownScheduledPages(after, TODAY, memorized);
        const its = days.find((d) => d.includes(startPage))!;
        expect(today).toBe(!offBefore[0]);
        if (today) {
          expect(wanted.has(startPage)).toBe(true);
          expect(own).toEqual(its.slice(its.indexOf(startPage)));
          expect(on(0)).toEqual([...revised, ...own.filter((p) => !revised.includes(p))]);
          expect(todayMark(after, TODAY, memorized)).toBe(startPage);
        } else {
          expect(on(0)).toEqual(revised);
        }

        // The days after: the plan's own days with pages, one after the other, from the one after today's.
        const withPages = days.filter((d) => d.length > 0);
        let next = withPages.indexOf(its) + (today ? 1 : 0);
        for (let n = 1; n <= days.length; n++) {
          const off = offBefore[n % days.length];
          expect(on(n)).toEqual(off ? [] : withPages[next++ % withPages.length]);
        }

        // Undo: every day as it was.
        const undone = undoJump(after, user);
        for (let n = -3; n <= days.length; n++) expect(getPagesForDay(undone, dayAfter(n), memorized)).toEqual(getPagesForDay(user, dayAfter(n), memorized));
      }),
      { numRuns: runs(500) },
    );
  });
});
