// How long things take (ACT-49, ACT-58; Pace's clock, ACT-63, draws from it): whatever an account did and whatever the app kept of it, a
// minute is counted once and never made up, nothing before the first day or after today is in it, one day left open for hours moves
// nothing, and the words never say a page takes no time.
import fc from 'fast-check';
import { shiftDay } from '../../../src/lib/dayKeys';
import { dayTimes, hoursAndMinutes, saidMinutes, TIME_DAYS, TIME_KINDS, type TimeSources } from '../../../src/lib/howLong/times';
import { pageTimes, parts, stretches, ENOUGH_OF } from '../../../src/lib/howLong/parts';
import { runs } from './fixtures';

const TODAY = '2026-11-29';
const day = fc.integer({ min: -3, max: 120 }).map((k) => shiftDay(TODAY, -k));
const pages = fc.uniqueArray(fc.integer({ min: 1, max: 604 }), { maxLength: 25 });
const minutes = fc.option(fc.integer({ min: -5, max: 1500 }), { nil: null });
/** What SESS-12 keeps, as odd as it can be found. */
const pageSecs = fc.option(fc.dictionary(fc.oneof(fc.integer({ min: -1, max: 700 }).map(String), fc.constant('x')), fc.oneof(fc.integer({ min: -5, max: 90_000 }), fc.constant(Number.NaN)), { maxKeys: 12 }), { nil: undefined });
const sources: fc.Arbitrary<TimeSources> = fc.record({
  revised: fc.array(
    fc.record({ day, ahead: fc.boolean(), pages, minutes, pageSecs }).map(({ day: d, ahead, pages: p, minutes: m, pageSecs: s }) => ({ day: d, countsFor: ahead ? shiftDay(d, 1) : d, pages: p, minutes: ahead ? null : m, ...(s ? { pageSecs: s } : {}) })),
    { maxLength: 60 },
  ),
  read: fc.array(fc.record({ day, pages, minutes, pageSecs }), { maxLength: 30 }),
  memorized: fc.array(fc.record({ day, pages: fc.uniqueArray(fc.integer({ min: 1, max: 604 }), { maxLength: 3 }), minutes }), { maxLength: 20 }),
  sessions: fc.array(fc.record({ day, minutes: fc.integer({ min: 0, max: 200 }), pageSecs }), { maxLength: 20 }),
});
const from = fc.option(fc.integer({ min: 0, max: 200 }).map((k) => shiftDay(TODAY, -k)), { nil: null });

describe('how long things take', () => {
  it('[ACT-49] a day for each day since the first, three months at most, today first; every minute is a kept one, counted once', () => {
    fc.assert(
      fc.property(sources, from, (s, f) => {
        const days = dayTimes(s, TODAY, f);
        expect(days.length).toBeLessThanOrEqual(TIME_DAYS);
        days.forEach((d, k) => expect(d.day).toBe(shiftDay(TODAY, -k)));
        const held = new Set(days.map((d) => d.day));
        const kept = (list: readonly { day: string; minutes?: number | null; pages?: readonly number[] }[], whole = true) =>
          list.filter((x) => held.has(x.day) && (!whole || (x.pages?.length ?? 0) > 0)).reduce((n, x) => n + Math.min(1440, Math.max(0, x.minutes ?? 0)), 0);
        const sum = (k: 'revise' | 'read' | 'memorize') => days.reduce((n, d) => n + d[k].minutes, 0);
        expect(sum('revise')).toBe(kept(s.revised));
        expect(sum('read')).toBe(kept(s.read, false));
        expect(sum('memorize')).toBeLessThanOrEqual(kept(s.memorized) + kept(s.sessions, false));
        for (const d of days) for (const k of TIME_KINDS) expect(d[k].minutes).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: runs(150) },
    );
  });

  it('[ACT-49] a time is said to 1 under 10 minutes and to 5 from there, never as none, and in hours it is the same time', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.01, max: 1440, noNaN: true }), (m) => {
        const said = saidMinutes(m);
        expect(said).toBeGreaterThanOrEqual(1);
        expect(Math.abs(said - m)).toBeLessThanOrEqual(m < 1 ? 1 : m < 9.5 ? 0.5 : 2.5);
        const { hours, minutes: rest } = hoursAndMinutes(m);
        expect(hours * 60 + rest).toBe(said);
        if (said >= 10) expect(said % 5).toBe(0);
      }),
      { numRuns: runs(300) },
    );
  });

  const memorized = fc.uniqueArray(fc.integer({ min: 1, max: 604 }), { maxLength: 80 }).map((p) => p.sort((a, b) => a - b));

  it('[ACT-58] a part’s time is never outside what its pages took, and none is said of a part under half timed', () => {
    fc.assert(
      fc.property(sources, memorized, fc.constantFrom(...TIME_KINDS), fc.constantFrom('juz' as const, 'surah' as const), (s, has, kind, cut) => {
        const list = stretches(s, kind, dayTimes(s, TODAY, null));
        const rates = [...pageTimes(list).values()].map((t) => t.minutes);
        for (const p of parts(cut, list, has)) {
          expect(p.timed).toBeGreaterThanOrEqual(p.pages * ENOUGH_OF - 1e-9);
          expect(p.timed).toBeLessThanOrEqual(p.pages + 1e-9);
          expect(p.minutes).toBeGreaterThan(0);
          expect(p.days).toBeGreaterThanOrEqual(1);
          if (!p.about) continue;
          // Divided, it is between its pages at the quickest and at the slowest of any day.
          expect(p.minutes).toBeGreaterThanOrEqual(p.pages * Math.min(...rates) - 1e-6);
          expect(p.minutes).toBeLessThanOrEqual(p.pages * Math.max(...rates) + 1e-6);
        }
      }),
      { numRuns: runs(80) },
    );
  });

});
