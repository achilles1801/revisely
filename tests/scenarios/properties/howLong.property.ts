// How long things take (off for now; its rules come with the pages, ACT-49 to ACT-52): whatever an account did and whatever the app kept of it, a minute is counted once and
// never made up, nothing before the first day or after today is in it, one day left open for hours moves nothing, the words never
// say a page takes no time, and the drawings never pass their clock and have a ring (or a groove) for every day there is.
import fc from 'fast-check';
import { shiftDay } from '../../../src/lib/dayKeys';
import { dayTimes, did, ENOUGH, hoursAndMinutes, saidMinutes, TIME_DAYS, TIME_KINDS, usual, usuals, type TimeSources } from '../../../src/lib/howLong/times';
import { FEWEST_SLOTS, LONGER, ringsDrawing, RING_INNER, RING_OUTER } from '../../../src/lib/howLong/rings';
import { hourDrawing, MOST_HOURS } from '../../../src/lib/howLong/hour';
import { figures, notYet, todayLine } from '../../../src/lib/howLong/words';
import { pageTimes, parts, stretches, ENOUGH_OF } from '../../../src/lib/howLong/parts';
import { timeDrawing } from '../../../src/lib/howLong/turnDrawing';
import { litIn, timeViews } from '../../../src/lib/howLong/turnView';
import { sunRadii } from '../../../src/lib/sunView';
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
        // The days with any of it are never more than the days there are, nor fewer than those with minutes.
        for (const k of TIME_KINDS) {
          const n = days.filter((d) => did(d, k)).length;
          expect(usual(k, days).days).toBe(n);
          expect(n).toBeGreaterThanOrEqual(days.filter((d) => d[k].minutes > 0).length);
        }
      }),
      { numRuns: runs(150) },
    );
  });

  it('[ACT-49] what is usual is between the least and the most of the days, and waits for enough of them', () => {
    fc.assert(
      fc.property(sources, (s) => {
        const days = dayTimes(s, TODAY, null);
        for (const k of ['revise', 'read'] as const) {
          const u = usual(k, days);
          if (u.of < ENOUGH[k]) expect(u.aPage).toBeNull();
          if (u.aDay != null) {
            const all = days.map((d) => d[k].minutes).filter((m) => m > 0);
            expect(u.aDay).toBeGreaterThanOrEqual(Math.min(...all));
            expect(u.aDay).toBeLessThanOrEqual(Math.max(...all));
          }
        }
        const m = usual('memorize', days);
        if (m.of < ENOUGH.memorize) expect([m.aPage, m.anAyah]).toEqual([null, null]);
      }),
      { numRuns: runs(150) },
    );
  });

  it('[ACT-49] days left open for hours, under half of them, move a page’s time no further than another day’s', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 20, max: 60 }), { minLength: 11, maxLength: 60 }), fc.nat(), (mins, seed) => {
        const spoiled = new Set(mins.map((_, k) => k).filter((k) => (k * 7 + seed) % 3 === 0).slice(0, Math.floor((mins.length - 1) / 2)));
        const at = (open: boolean) =>
          usual('revise', dayTimes({ revised: mins.map((m, k) => ({ day: shiftDay(TODAY, -k), countsFor: shiftDay(TODAY, -k), pages: Array.from({ length: 20 }, (_, p) => p + 1), minutes: open && spoiled.has(k) ? 1400 : m })), read: [], memorized: [], sessions: [] }, TODAY, null)).aPage!;
        expect(at(true)).toBeGreaterThanOrEqual(at(false));
        expect(at(true)).toBeLessThanOrEqual(Math.max(...mins) / 20);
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

  it('[ACT-49] something is always said, and no figure is of nothing', () => {
    fc.assert(
      fc.property(sources, (s) => {
        const u = usuals(dayTimes(s, TODAY, null));
        const said = figures(u, { kind: 'pages', n: 0.5 });
        expect(new Set(said.map((f) => f.kind)).size).toBe(said.length);
        for (const f of said) expect(f.value).toMatch(/^([1-9]\d*|[1-9]\d* h( \d+)?)$/);
        expect(notYet(u).length).toBeGreaterThan(10);
      }),
      { numRuns: runs(150) },
    );
  });

  it('[ACT-51] the rings: one for each day, inside the clock and in order, none past the whole way round, and at most a fifth of the days that far', () => {
    fc.assert(
      fc.property(sources, from, fc.constantFrom(...TIME_KINDS), fc.integer({ min: 200, max: 500 }), (s, f, kind, size) => {
        const days = dayTimes(s, TODAY, f);
        const d = ringsDrawing(days, kind, size);
        expect(d.rings.map((g) => g.day)).toEqual(days.map((x) => x.day));
        for (let k = 0; k < d.rings.length; k++) {
          const g = d.rings[k];
          expect(g.turn).toBeLessThanOrEqual(1);
          expect(g.r).toBeGreaterThan(size * RING_INNER - 1e-9);
          expect(g.r).toBeLessThan(size * RING_OUTER + 1e-9);
          if (k > 0) expect(g.r).toBeLessThan(d.rings[k - 1].r);
          expect(g.dot && g.turn > 0).toBe(false);
          expect(g.turn > 0 || g.dot).toBe(did(days[k], kind));
        }
        const timed = days.filter((x) => x[kind].minutes > 0);
        expect(timed.filter((x) => x[kind].minutes > 60 * d.hours).length).toBeLessThanOrEqual(LONGER * timed.length);
        // A path is never broken (a number that isn't one draws nothing on a phone).
        expect(d.path + d.dots).not.toMatch(/NaN|undefined|Infinity/);
        expect((d.path.match(/M/g) ?? []).length).toBe(timed.length);
        expect(FEWEST_SLOTS).toBeGreaterThan(1);
      }),
      { numRuns: runs(150) },
    );
  });

  it('[ACT-52] the hour: a petal a page, what is left never more than the whole, nothing past the top of its clock', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 120 }), fc.integer({ min: 0, max: 130 }), fc.double({ min: 0.05, max: 60, noNaN: true }), fc.integer({ min: 200, max: 500 }), (n, done, aPage, size) => {
        const d = hourDrawing({ pages: n / 2, done: done / 2, aPage }, size);
        if (d == null) {
          expect(saidMinutes((n / 2) * aPage)).toBeGreaterThan(60 * MOST_HOURS);
          return;
        }
        expect(d.hours).toBeLessThanOrEqual(MOST_HOURS);
        expect(d.petals).toBe(Math.ceil(n / 2));
        expect(d.left).toBeLessThanOrEqual(d.minutes + 1e-9);
        expect(d.left).toBeGreaterThanOrEqual(0);
        expect(d.done + d.todo).not.toMatch(/NaN|undefined|Infinity/);
        // The rays go once round in their order: one past the top would start again from 12 o'clock, over the first petal.
        const c = size / 2;
        let last = -1;
        for (const m of (d.done + d.todo).matchAll(/M([\d.]+) ([\d.]+)L/g)) {
          const turn = (Math.atan2(Number(m[1]) - c, c - Number(m[2])) / (2 * Math.PI) + 1) % 1;
          // A hundredth of a point either way is rounding.
          expect(turn).toBeGreaterThan(last - 1e-3);
          last = turn;
        }
        expect(todayLine(n, Math.max(0, n - done), d.minutes, d.left).length).toBeGreaterThan(5);
      }),
      { numRuns: runs(150) },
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

  it('[ACT-59] whatever an account did, each cut offered has a time in it, each unit words and a place, and every path is numbers', () => {
    fc.assert(
      fc.property(sources, memorized, from, fc.constantFrom(...TIME_KINDS), fc.constantFrom(236, 364, 440), fc.boolean(), (s, has, f, kind, size, mirrored) => {
        const days = dayTimes(s, TODAY, f);
        for (const view of timeViews(kind, s, days, has)) {
          expect(view.of.some((o) => o.minutes > 0)).toBe(true);
          if (view.cut === 'day') expect(view.of).toHaveLength(days.length);
          else expect(view.of.every((o) => o.minutes > 0)).toBe(true);
          const d = timeDrawing(view, { size, ...sunRadii(size), mirrored }, TODAY, 1.25);
          for (const path of [d.petals, d.dots, ...d.behind, ...d.lit]) expect(path).not.toMatch(/NaN|Infinity|undefined/);
          d.layout.units.forEach((u, i) => {
            const said = view.said(u.unit)!;
            expect(said.title.length).toBeGreaterThan(0);
            for (const line of said.lines) expect(line).not.toMatch(/\b(fast|slow|quick|NaN|undefined)|\b0 (minutes|pages)/);
            expect(litIn(view, { cut: d.layout.cut, unit: u.unit })).toBe(u.unit);
            if (i > 0) expect(u.arc.from).toBeGreaterThanOrEqual(d.layout.units[i - 1].arc.to - 1e-9);
            expect(u.arc.to).toBeGreaterThan(u.arc.from);
          });
          for (const l of [...d.rest]) {
            expect(Math.abs(l.x - size / 2) + l.width / 2).toBeLessThanOrEqual(size / 2);
            expect(Math.abs(l.y - size / 2)).toBeLessThanOrEqual(size / 2);
          }
        }
      }),
      { numRuns: runs(60) },
    );
  });
});
