// Activity's count of a day against what the schedule credits to it (ACT-32, AHEAD-2, AHEAD-4; Majd, Dec 14 2026: "it says
// 9/10 which is technically correct because i only had 9 left today since i revised ahead yesterday but reading 9/10 makes it
// seem like i missed a page today", then "please ensure we account for all these different types of edge cases"). For random
// plans (automatic and custom, any size, any zone) and runs of sessions that go on with Keep going over several days, Activity's
// figure for every day is the share of its plan the schedule (Home, the streak, the widget) credits to it: on the day, ahead
// of it on any day before, or ahead of a day the plan has since moved the page from (the credit window). So a day reads done
// in Activity exactly when Home and the streak count it done.

import fc from 'fast-check';
import { getPagesForDay } from '../../../src/lib/algorithm';
import { aheadCreditFor, aheadWithin, creditedOnDay, creditWindow } from '../../../src/lib/aheadCredit';
import { nextRevisionDayPlan } from '../../../src/lib/aheadPlan';
import { dayMarks, dayPreview, type Revised } from '../../../src/lib/activityInsights';
import { planDuePages } from '../../../src/lib/carryOver';
import { revisionItemsFor } from '../../../src/lib/revisionItems';
import type { RevisionLog, User, UserPage } from '../../../src/types';
import type { FirestoreSession } from '../../../src/types/firestore';
import { addDays, dayOf } from '../harness/clock';
import { customPlan, dayFromIndex, memorizedPages, parseDay, planDaysArb, restoreZone, runs, session, useZone, userWith, zoneArb } from './fixtures';

afterEach(() => restoreZone());

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

type World = { zone: string; user: User; pages: UserPage[]; startDay: string };

const worldArb: fc.Arbitrary<World> = fc
  .record({
    zone: zoneArb,
    n: fc.integer({ min: 1, max: 30 }),
    capacity: fc.integer({ min: 1, max: 8 }),
    custom: fc.boolean(),
    start: fc.integer({ min: 0, max: 900 }),
    shift: fc.oneof(fc.constant(0), fc.nat({ max: 40 })),
  })
  .chain((r) => planDaysArb(range(1, r.n)).map((days) => ({ ...r, days })))
  .map((r) => {
    useZone(r.zone);
    const startDay = dayOf(dayFromIndex(r.start));
    const user = userWith(
      r.custom
        ? { customPlan: customPlan(r.days, startDay), scheduleShiftPages: r.shift }
        : {
            dailyPageCapacity: r.capacity,
            scheduleAnchorDate: new Date(parseDay(startDay).getTime() + 12 * 3_600_000).toISOString(),
            scheduleShiftPages: r.shift,
          },
    );
    return { zone: r.zone, user, pages: memorizedPages(range(1, r.n)), startDay };
  });

/** One session as ActiveRevisionScreen makes it: its day, then Keep going `keepGoing` days on, some pages revised. */
function makeSession(w: World, day: string, keepGoing: number, pick: boolean[], logs: RevisionLog[]): RevisionLog {
  const sections = [{ day, pages: getPagesForDay(w.user, parseDay(day), w.pages) }];
  for (let i = 0; i < keepGoing; i++) {
    const taken = new Set(sections.flatMap((s) => s.pages));
    const plan = nextRevisionDayPlan(w.user, w.pages, sections[sections.length - 1].day, taken, logs);
    if (!plan) break;
    sections.push(plan);
  }
  const pageDays = new Map<number, string>();
  for (const s of sections) for (const p of s.pages) pageDays.set(p, s.day);
  const revised = [...new Set(sections.flatMap((s) => s.pages).filter((_, i) => pick[i % pick.length]))];
  const ahead = aheadWithin(aheadCreditFor(pageDays, revised, day), revised);
  return session(day, revised, { assignedPages: sections[0].pages, ...(Object.keys(ahead).length ? { ahead } : {}) });
}

const historyArb = fc
  .tuple(
    worldArb,
    fc.array(
      fc.record({
        dayOffset: fc.integer({ min: 0, max: 20 }),
        keepGoing: fc.integer({ min: 0, max: 4 }),
        pick: fc.array(fc.boolean(), { minLength: 1, maxLength: 16 }),
      }),
      { minLength: 1, maxLength: 6 },
    ),
  )
  .map(([w, specs]) => {
    useZone(w.zone);
    const logs: RevisionLog[] = [];
    // Days in order, one session a day (the phone keeps one log a day and merges into it).
    const days = [...new Set(specs.map((s) => s.dayOffset))].sort((a, b) => a - b);
    for (const offset of days) {
      const s = specs.find((x) => x.dayOffset === offset)!;
      logs.push(makeSession(w, addDays(w.startDay, offset), s.keepGoing, s.pick, logs));
    }
    return { w, logs };
  });

/** The server's Revised items for the sessions, as Activity reads them. */
function itemsOf(logs: readonly RevisionLog[]): Revised[] {
  return logs.flatMap((log) =>
    revisionItemsFor(log as unknown as FirestoreSession, 'u').map((i) => ({
      day: i.day,
      countsFor: i.countsFor,
      pages: i.pages,
      assigned: i.assigned,
      minutes: i.minutes,
    })),
  );
}

describe('[ACT-32] [AHEAD-2] [AHEAD-4] Activity counts a day as the schedule credits it', () => {
  it('every day’s figure is the share of its plan credited to it, on the day or ahead of it; done exactly when Home and the streak count it done', () => {
    fc.assert(
      fc.property(historyArb, ({ w, logs }) => {
        useZone(w.zone);
        const window = creditWindow(w.user, w.pages.length);
        const last = logs[logs.length - 1].date;
        const input = {
          revised: itemsOf(logs),
          memorized: [],
          read: [],
          noteDays: new Set<string>(),
          planOf: (day: string) => (day <= last ? planDuePages(w.user, day, w.pages) : []),
          aheadWindow: window,
        };
        for (let k = 0; k <= 26; k++) {
          const day = addDays(w.startDay, k);
          const own = logs.find((l) => l.date === day);
          const ownPages = own ? revisionItemsFor(own as unknown as FirestoreSession, 'u').find((i) => i.countsFor === day)?.pages ?? [] : [];
          const credited = creditedOnDay(logs, day, window);
          const fromBefore = logs.some((l) => l.date < day && [...creditedOnDay([l], day, window)].length > 0);
          // The plan: its session's, or with none of its own, the schedule's when something was revised ahead for it.
          const plan = ownPages.length > 0 ? own!.assignedPages! : fromBefore && day <= last ? planDuePages(w.user, day, w.pages) : [];
          const preview = dayPreview(day, input).revised;
          const ring = dayMarks(day, input).ring;
          if (plan.length === 0) {
            // Nothing planned and nothing revised on it: Activity shows nothing.
            if (ownPages.length === 0) expect(ring).toBeNull();
            continue;
          }
          const planned = [...new Set(plan)];
          const done = planned.filter((p) => credited.has(p)).length;
          if (ownPages.length === 0 && done === 0) {
            // Pages revised ahead for it that aren't in its plan (the plan has moved them on): nothing to draw.
            expect(ring).toBeNull();
            continue;
          }
          expect(preview).toMatchObject({ done, assigned: planned.length });
          expect(ring).toBeCloseTo(done / planned.length, 10);
          // Done in Activity exactly when every page of its plan is credited, as Home and the streak count it (needDone).
          expect(ring === 1).toBe(plan.every((p) => credited.has(p)));
        }
      }),
      { numRuns: runs(300) },
    );
  });

  it('a day after the last session shows nothing yet, whatever was revised ahead for it', () => {
    fc.assert(
      fc.property(historyArb, ({ w, logs }) => {
        useZone(w.zone);
        const last = logs[logs.length - 1].date;
        const input = {
          revised: itemsOf(logs),
          memorized: [],
          read: [],
          noteDays: new Set<string>(),
          // Activity asks for no plan after today: the last session's day is today here.
          planOf: (day: string) => (day <= last ? planDuePages(w.user, day, w.pages) : []),
          aheadWindow: creditWindow(w.user, w.pages.length),
        };
        for (let k = 1; k <= 10; k++) expect(dayMarks(addDays(last, k), input).ring).toBeNull();
      }),
      { numRuns: runs(200) },
    );
  });
});
