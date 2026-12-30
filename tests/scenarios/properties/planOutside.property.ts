// Memorized pages a custom plan doesn't hold, and adding them where they belong in the mushaf (MEM-6, lib/planBuilder).

import fc from 'fast-check';
import { addPagesToPlan, buildBalancedPlanFromStart, pagesOutsidePlan } from '../../../src/lib/planBuilder';
import { getPagesForDay, getPagesScheduledForDate } from '../../../src/lib/algorithm';
import { alsoTomorrow, comesUpIn, todayHoldsOtherPages, tomorrowCount } from '../../../src/lib/addedToPlan';
import { applyCarryOver, duePagesOf, rollCarryOver } from '../../../src/lib/carryOver';
import { jumpTo } from '../../../src/lib/jump';
import { liveCustomPlanDays } from '../../../src/lib/planBuilder';
import { userWithNewSchedule } from '../../../src/lib/planChange';
import type { User, UserPage } from '../../../src/types';
import { runs } from './fixtures';

const page = fc.integer({ min: 1, max: 604 });
const how = fc.constantFrom<'join' | 'own'>('join', 'own');
const direction = fc.constantFrom<'forward' | 'reverse'>('forward', 'reverse');
const biggest = (days: number[][]) => Math.max(0, ...days.map((d) => d.length));

/** Whether a cycle goes once through the mushaf: it turns back at most once, all the way round. */
const inOrder = (days: number[][], dir: 'forward' | 'reverse') => {
  const flat = days.flat();
  return flat.filter((p, i) => (dir === 'reverse' ? flat[(i + 1) % flat.length] > p : flat[(i + 1) % flat.length] < p)).length <= 1;
};

describe('pages outside a custom plan (MEM-6)', () => {
  it('[MEM-6] lists exactly the memorized pages no day holds; added either way, none is left, none is lost and none is twice', () => {
    fc.assert(
      fc.property(fc.array(fc.uniqueArray(page, { maxLength: 12 }), { maxLength: 10 }), fc.uniqueArray(page, { maxLength: 40 }), how, direction, (days, memorized, way, dir) => {
        const outside = pagesOutsidePlan(days, memorized);
        const planned = new Set(days.flat());
        expect(outside).toEqual([...memorized].filter((p) => !planned.has(p)).sort((a, b) => a - b));
        const after = addPagesToPlan(days, outside, way, dir);
        const sorted = (ps: number[]) => [...ps].sort((a, b) => a - b);
        expect(sorted(after.days.flat())).toEqual(sorted([...days.flat(), ...outside]));
        if (outside.length === 0) return expect(after.days).toEqual(days);
        // Today's own pages stay in today's day, in their order; what joined it waits for its next turn.
        if (days.length > 0) expect(after.days[0].filter((p) => !after.fromNextTurn.includes(p))).toEqual(days[0].filter((p) => !after.fromNextTurn.includes(p)));
      }),
      { numRuns: runs(500) },
    );
  });

  it('[MEM-6] a plan in mushaf order stays in order, and no new day is bigger than its biggest', () => {
    fc.assert(
      fc.property(fc.uniqueArray(page, { minLength: 6, maxLength: 300 }), fc.integer({ min: 1, max: 25 }), page, fc.double({ min: 0.05, max: 0.95, noNaN: true }), how, direction, (memorized, perDay, start, share, way, dir) => {
        const added = memorized.filter((_, i) => i / memorized.length >= share);
        const planned = memorized.filter((p) => !added.includes(p));
        const days = buildBalancedPlanFromStart(planned, { pagesPerDay: perDay, startPage: start, direction: dir });
        if (days.length === 0) return;
        const after = addPagesToPlan(days, added, way, dir);
        expect(inOrder(after.days, dir)).toBe(true);
        // Today takes no page while another day will do.
        if (way === 'own' && after.fromNextTurn.length === 0) expect(biggest(after.days)).toBeLessThanOrEqual(biggest(days));
      }),
      { numRuns: runs(500) },
    );
  });

  it('[MEM-6] saved, today is exactly as it was, started or not; the days after are the plan’s; today’s day has them at its next turn', () => {
    fc.assert(
      fc.property(fc.uniqueArray(page, { minLength: 12, maxLength: 120 }), fc.integer({ min: 2, max: 12 }), page, fc.uniqueArray(page, { minLength: 1, maxLength: 20 }), how, fc.nat(12), (planned, perDay, start, extra, way, done) => {
        const days = buildBalancedPlanFromStart(planned, { pagesPerDay: perDay, startPage: start });
        const memorized = [...new Set([...planned, ...extra])].sort((a, b) => a - b).map((pageNumber) => ({ pageNumber, status: 'memorized' }) as UserPage);
        const outside = pagesOutsidePlan(days, memorized.map((p) => p.pageNumber));
        const today = new Date(2026, 10, 25);
        const day = (n: number) => new Date(2026, 10, 25 + n);
        const user = { id: 'u', dailyPageCapacity: perDay, customPlan: { days, direction: 'forward', cycleStartDate: '2026-11-25' } } as unknown as User;
        const before = getPagesForDay(user, today, memorized);
        const logs = [{ id: '2026-11-25', date: '2026-11-25', pagesRevised: before.slice(0, done), pagesSkipped: [] }] as never;
        const after = addPagesToPlan(days, outside, way);
        const saved = userWithNewSchedule(user, { customPlan: { ...user.customPlan!, days: after.days } }, { revisionDate: today, memorized, logs, newPlan: false, fromNextTurn: after.fromNextTurn });
        expect(getPagesForDay(saved, today, memorized)).toEqual(before);
        for (let n = 1; n < after.days.length; n++) expect(getPagesForDay(saved, day(n), memorized)).toEqual(after.days[n]);
        expect(getPagesScheduledForDate(saved, day(after.days.length), memorized)).toEqual(after.days[0]);
      }),
      { numRuns: runs(300) },
    );
  });

  it('[MEM-6] also tomorrow: they go first tomorrow, once, on top of its own pages; today, the days after and the plan are as without it', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(page, { minLength: 12, maxLength: 120 }),
        fc.integer({ min: 2, max: 12 }),
        page,
        fc.uniqueArray(page, { minLength: 1, maxLength: 20 }),
        how,
        fc.nat(40), // leftovers of the days before, added to today (more than a day holds: some wait)
        fc.constantFrom<'shift' | 'add'>('shift', 'add'),
        fc.boolean(), // tomorrow a rest day
        fc.constantFrom('nothing', 'jump', 'new plan', 'added again'),
        (planned, perDay, start, extra, way, left, mode, rest, then) => {
          const built = buildBalancedPlanFromStart(planned, { pagesPerDay: perDay, startPage: start });
          const days = rest ? [built[0], [], ...built.slice(1)] : built;
          const memorized = [...new Set([...planned, ...extra])].sort((a, b) => a - b).map((pageNumber) => ({ pageNumber, status: 'memorized' }) as UserPage);
          const today = new Date(2026, 10, 25);
          const day = (n: number) => new Date(2026, 10, 25 + n);
          const context = { revisionDate: today, memorized };
          const plain = { id: 'u', dailyPageCapacity: perDay, carryOverMode: mode, customPlan: { days, direction: 'forward', cycleStartDate: '2026-11-25' } } as unknown as User;
          const missed = planned.filter((p) => !days[0].includes(p)).slice(0, left);
          const from = Object.fromEntries(missed.map((p) => [String(p), '2026-11-24']));
          const user = applyCarryOver(plain, memorized, missed, today, from);
          const shown = liveCustomPlanDays(user, memorized, today);
          const outside = pagesOutsidePlan(shown, memorized.map((p) => p.pageNumber));
          const after = addPagesToPlan(shown, outside, way, 'forward', todayHoldsOtherPages(user, today) ? 'after' : 'join');
          const save = (u: User, next: number[][], nextTurn: number[]) =>
            userWithNewSchedule(u, { customPlan: { ...u.customPlan!, days: next, cycleStartDate: '2026-11-25' } }, { revisionDate: today, memorized, logs: [], newPlan: false, fromNextTurn: nextTurn });
          const saved = save(user, after.days, after.fromNextTurn);
          const also = alsoTomorrow(saved, outside, context);

          // Today, and what makes it done, exactly as before Add; the leftovers keep the day each was missed.
          const before = getPagesForDay(user, today, memorized);
          expect(getPagesForDay(also, today, memorized)).toEqual(before);
          if (missed.length > 0) {
            expect(duePagesOf(before, also, '2026-11-25', memorized)).toEqual(duePagesOf(before, user, '2026-11-25', memorized));
            expect(also.carryOver?.from).toEqual(user.carryOver?.from);
          }
          // Tomorrow: every added page that doesn't come today, once, then its own; as many as the sheet says.
          const now = new Set(getPagesForDay(saved, today, memorized));
          const own = getPagesForDay(saved, day(1), memorized);
          const tomorrow = getPagesForDay(also, day(1), memorized);
          expect(new Set(tomorrow)).toEqual(new Set([...outside.filter((p) => !now.has(p)), ...own]));
          expect(tomorrow.length).toBe(new Set(tomorrow).size);
          expect(tomorrow.length).toBe(tomorrowCount(also, context));
          expect(also.customPlan).toEqual(saved.customPlan);
          for (let n = 2; n < after.days.length + 2; n++) expect(getPagesForDay(also, day(n), memorized)).toEqual(getPagesForDay(saved, day(n), memorized));
          const up = comesUpIn(saved, outside, context);
          if (outside.length > 0) expect(outside.some((p) => getPagesForDay(saved, day(up!.first), memorized).includes(p))).toBe(true);
          else expect(up).toBeNull();

          // Before tomorrow comes: a jump, a new plan, or pages added again. They still go first tomorrow, once.
          const waiting = outside.filter((p) => !now.has(p) && !own.includes(p));
          const all = memorized.map((p) => p.pageNumber);
          const later =
            then === 'jump'
              ? (jumpTo(also, { kind: 'page', page: planned[0] }, { revisionDate: today, memorized, logs: [] })?.user ?? also)
              : then === 'new plan'
                ? userWithNewSchedule(also, { customPlan: { ...also.customPlan!, days: buildBalancedPlanFromStart(all, { pagesPerDay: 9 }) } }, { revisionDate: today, memorized, logs: [], newPlan: true })
                : then === 'added again'
                  ? alsoTomorrow(also, outside, context)
                  : also;
          // The leftovers that had no room today go on tomorrow, in place of its own pages (CARRY-2), the added pages still on top.
          const rolled = rollCarryOver(later, [], day(1), memorized);
          const morning = getPagesForDay(rolled, day(1), memorized);
          expect(morning.length).toBe(new Set(morning).size);
          for (const p of waiting) expect(morning).toContain(p);
          if (then === 'added again') expect(later).toEqual(also);
        },
      ),
      { numRuns: runs(500) },
    );
  });
});
