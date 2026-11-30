// The sun (lib/sunView; Majd's pick, Nov 30 2026, gaps-nov30-4), for any memorized pages, plan and history: every memorized page
// has one place in the circle, in the mushaf's order and over no other; a ray is shorter the longer its page has waited against
// the plan, and a late page has none; the slices, today's place, what a finger finds and what the page says agree with it and
// with Last revised; and in Arabic all of it is the mirror image.
import fc from 'fast-check';
import { lastRevisedRows } from '../../../src/lib/lastRevised';
import { getAllSurahs } from '../../../src/lib/quranData';
import { shiftDay } from '../../../src/lib/dayKeys';
import {
  dayRuns,
  fingerStretches,
  ghostPath,
  lateNames,
  lateRuns,
  lineRays,
  MOST_SLICES,
  rayPath,
  REST_TURN,
  roundDays,
  roundPath,
  SHORTEST,
  SLICE_TURN,
  sliceArc,
  slicePath,
  slices,
  stretchAt,
  SUN_PAGES,
  sunLayout,
  sunPages,
  sunPoint,
  sunRadii,
  sunRays,
  sunSays,
  sunTouch,
  surahsOn,
  todayPage,
  type SunFrame,
  type SunInput,
} from '../../../src/lib/sunView';
import { runs } from './fixtures';

const TODAY = '2026-11-30';

interface Case {
  stretches: { from: number; length: number; wait: number; kind: 'same' | 'stepped' | 'never'; next: number | null }[];
  cycle: number | null;
}

/** Stretches of the Qur'an, each revised on one day, or a few pages a day, or never: what real accounts are made of. */
const cases = fc.record<Case>({
  stretches: fc.array(
    fc.record({
      from: fc.integer({ min: 1, max: SUN_PAGES }),
      length: fc.oneof(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 5, max: 60 }), fc.integer({ min: 100, max: SUN_PAGES })),
      wait: fc.integer({ min: 0, max: 90 }),
      kind: fc.constantFrom('same' as const, 'same' as const, 'stepped' as const, 'never' as const),
      next: fc.option(fc.integer({ min: 0, max: 60 }), { nil: null }),
    }),
    { minLength: 0, maxLength: 12 },
  ),
  cycle: fc.option(fc.integer({ min: 1, max: 80 }), { nil: null, freq: 12 }),
});

function build({ stretches, cycle }: Case): SunInput {
  const last = new Map<number, string | null>();
  const since = new Map<number, string>();
  const comesRound = new Map<number, string>();
  for (const s of stretches) {
    for (let p = s.from; p < s.from + s.length && p <= SUN_PAGES; p++) {
      const wait = s.kind === 'stepped' ? Math.max(0, s.wait - Math.floor((p - s.from) / 5)) : s.wait;
      last.set(p, s.kind === 'never' ? null : shiftDay(TODAY, -wait));
      since.set(p, shiftDay(TODAY, -wait));
      if (s.next == null) comesRound.delete(p);
      else comesRound.set(p, shiftDay(TODAY, s.next));
    }
  }
  return { memorized: [...last.keys()], last: (p) => last.get(p) ?? null, since: (p) => since.get(p) ?? null, today: TODAY, cycleDays: cycle, comesRound };
}

const check = (n: number, body: (input: SunInput, c: Case) => void) => fc.assert(fc.property(cases, (c) => body(build(c), c)), { numRuns: runs(n) });
const FRAME: SunFrame = { size: 440, outer: 178.2, inner: 74.844, mirrored: false };
const TINY = 1e-9;

describe('[ACT-47] the sun’s circle', () => {
  it('every page has its place, in the mushaf’s order, none over another, and all of them are the circle', () => {
    check(300, (input) => {
      const { arcs } = sunLayout(sunPages(input));
      expect(arcs).toHaveLength(SUN_PAGES);
      expect(arcs.findIndex((a, i) => a.to <= a.from || a.from < (i > 0 ? arcs[i - 1].to : 0) - TINY)).toBe(-1);
      const at = arcs[SUN_PAGES - 1].to;
      expect(Math.abs(at - 1)).toBeLessThan(1e-6);
    });
  });

  it('what isn’t memorized takes a seventh at most, and no more than its share', () => {
    check(200, (input) => {
      const pages = sunPages(input);
      if (pages.length === 0) return;
      const have = new Set(pages.map((p) => p.page));
      const rest = sunLayout(pages).arcs.reduce((n, a, i) => (have.has(i + 1) ? n : n + a.to - a.from), 0);
      expect(rest).toBeLessThanOrEqual(Math.min(REST_TURN, (SUN_PAGES - pages.length) / SUN_PAGES) + TINY);
    });
  });

  it('a slice is 11 degrees at least and no page of it narrower than another page; the pages that aren’t late are alike', () => {
    check(300, (input) => {
      const pages = sunPages(input);
      const layout = sunLayout(pages);
      for (const run of layout.slices) {
        const arc = sliceArc(layout, run);
        expect(arc.to - arc.from).toBeGreaterThanOrEqual(SLICE_TURN - TINY);
        for (const p of run) expect(layout.arcs[p - 1].to - layout.arcs[p - 1].from).toBeGreaterThanOrEqual(layout.per - TINY);
      }
      const cut = new Set(layout.slices.flat());
      for (const { page } of pages) if (!cut.has(page)) expect(Math.abs(layout.arcs[page - 1].to - layout.arcs[page - 1].from - layout.per)).toBeLessThan(TINY);
    });
  });
});

describe('[ACT-47] the sun’s rays', () => {
  it('a memorized page that was revised and isn’t late has one, and no other page has', () => {
    check(300, (input) => {
      const pages = sunPages(input);
      const rays = sunRays(pages, sunLayout(pages), roundDays(pages, input.cycleDays), FRAME);
      const want = pages.filter((p) => p.state === 'dated' && !p.late).map((p) => p.page);
      expect(rays.map((r) => r.page)).toEqual(want);
      for (const r of rays) {
        expect(r.length).toBeGreaterThan(0);
        expect(r.length).toBeLessThanOrEqual(FRAME.outer - FRAME.inner + TINY);
      }
    });
  });

  it('a page that has waited longer is never longer than one that has waited less, and revised today it is the longest there is', () => {
    check(300, (input) => {
      const pages = sunPages(input);
      const days = roundDays(pages, input.cycleDays);
      // A petal's middle has its whole length: its outer pages are rounded.
      const longest = new Map<number, number>();
      const wait = new Map(pages.map((p) => [p.page, p.wait]));
      for (const r of sunRays(pages, sunLayout(pages), days, FRAME)) {
        const w = wait.get(r.page)!;
        longest.set(w, Math.max(longest.get(w) ?? 0, r.length));
        const full = (FRAME.outer - FRAME.inner) * (1 - (1 - SHORTEST) * Math.pow(Math.min(1, w / days), 0.8));
        expect(r.length).toBeLessThanOrEqual(full + TINY);
        expect(r.length).toBeGreaterThanOrEqual(full / 2 - TINY);
      }
      if (lineRays(sunLayout(pages), FRAME.inner)) {
        const byWait = [...longest].sort((a, b) => a[0] - b[0]);
        byWait.forEach(([, l], i) => i > 0 && expect(l).toBeLessThan(byWait[i - 1][1] + TINY));
        if (longest.has(0)) expect(longest.get(0)).toBeCloseTo(FRAME.outer - FRAME.inner, 6);
      }
    });
  });

  it('a page due today and not done is the shortest ray, not a slice; a day more and it is late', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 120 }), fc.integer({ min: 1, max: SUN_PAGES }), (cycle, page) => {
        const at = (wait: number): SunInput => ({ memorized: [page], last: () => shiftDay(TODAY, -wait), since: () => null, today: TODAY, cycleDays: cycle });
        expect(sunPages(at(cycle))[0].late).toBe(false);
        expect(sunPages(at(cycle + 1))[0].late).toBe(true);
        const pages = sunPages(at(cycle));
        const [ray] = sunRays(pages, sunLayout(pages), roundDays(pages, cycle), FRAME);
        expect(ray.length).toBeCloseTo((FRAME.outer - FRAME.inner) * SHORTEST, 6);
      }),
      { numRuns: runs(200) },
    );
  });

  it('with no plan nothing is late, and the longest wait is the shortest ray', () => {
    check(200, (input) => {
      const pages = sunPages({ ...input, cycleDays: null });
      expect(pages.some((p) => p.late)).toBe(false);
      const days = roundDays(pages, null);
      for (const p of pages) if (p.state === 'dated') expect(p.wait).toBeLessThanOrEqual(days);
    });
  });

  it('a petal is pages next to each other revised on one day: all of a day’s rays have one length, but for its round corners', () => {
    check(200, (input) => {
      const pages = sunPages(input);
      const petals = dayRuns(pages);
      expect(petals.flat().map((p) => p.page)).toEqual(pages.map((p) => p.page));
      for (const run of petals) {
        run.forEach((p, i) => i > 0 && expect(p.page).toBe(run[i - 1].page + 1));
        if (run[0].state === 'dated') expect(new Set(run.map((p) => p.wait)).size).toBe(1);
      }
    });
  });
});

describe('[ACT-47] late', () => {
  it('is drawn as slices only when it is a few parts and under half; they are then every late page', () => {
    check(300, (input) => {
      const pages = sunPages(input);
      const late = pages.filter((p) => p.late).map((p) => p.page);
      const cut = slices(pages);
      expect(lateRuns(pages).flat()).toEqual(late);
      if (cut.length > 0) {
        expect(cut.flat()).toEqual(late);
        expect(cut.length).toBeLessThanOrEqual(MOST_SLICES);
        expect(late.length).toBeLessThan(pages.length / 2);
      } else if (late.length > 0) {
        expect(late.length >= pages.length / 2 || lateRuns(pages).length > MOST_SLICES).toBe(true);
      }
    });
  });

  it('the surahs named: somebody for every late page, each with a late page of its own or one it shares, longest wait first, and their days are Last revised’s', () => {
    check(300, (input) => {
      const pages = sunPages(input);
      const says = sunSays(input, pages);
      if (says.kind !== 'late') return;
      expect(says.surahs.length).toBeGreaterThan(0);
      const named = new Set(says.surahs.map((s) => s.surah));
      for (const page of says.late) expect(surahsOn(page).some((s) => named.has(s))).toBe(true);
      const late = new Set(says.late);
      const rows = new Map(lastRevisedRows('surah', input).map((r) => [r.number, r]));
      const own = new Set(pages.filter((p) => surahsOn(p.page).length === 1).map((p) => surahsOn(p.page)[0]));
      let before = Infinity;
      for (const s of says.surahs) {
        const row = rows.get(s.surah)!;
        expect(row.pages.some((p) => late.has(p.page))).toBe(true);
        expect(s.days).toBe(row.oldest.state === 'dated' ? row.oldest.wait : null);
        expect(s.days ?? Infinity).toBeLessThanOrEqual(before);
        before = s.days ?? Infinity;
        // With pages of its own it is named for one of them, or because a page it shares would be nobody's.
        if (own.has(s.surah) && !pages.some((p) => p.late && surahsOn(p.page).length === 1 && surahsOn(p.page)[0] === s.surah)) {
          const shared = says.late.filter((p) => surahsOn(p).includes(s.surah));
          expect(shared.some((p) => !surahsOn(p).some((o) => o !== s.surah && (!own.has(o) || pages.some((x) => x.late && surahsOn(x.page).length === 1 && surahsOn(x.page)[0] === o))))).toBe(true);
        }
      }
    });
  });
});

describe('[ACT-47] [ACT-30] what the page says', () => {
  it('is one of five things, and half decides: late over half, some late, the first round, nothing late, nothing memorized', () => {
    check(400, (input) => {
      const pages = sunPages(input);
      const late = pages.filter((p) => p.late).length;
      const fresh = pages.filter((p) => p.state !== 'dated').length;
      const kind = sunSays(input, pages).kind;
      const want =
        pages.length === 0 ? 'empty' : late > pages.length / 2 ? 'away' : late > 0 ? 'late' : fresh > pages.length / 5 ? 'first' : 'onTime';
      expect(kind).toBe(want);
    });
  });

  it('the longest wait is the longest Last revised has a date for, and it says when that part comes round', () => {
    check(300, (input) => {
      const says = sunSays(input);
      if (says.kind !== 'onTime') return;
      const rows = lastRevisedRows('surah', input).filter((r) => r.oldest.state === 'dated');
      if (rows.length === 0) {
        expect(says.longest.days).toBeNull();
        return;
      }
      expect(says.longest.days).toBe(Math.max(...rows.map((r) => r.oldest.wait)));
      const row = rows.find((r) => r.number === says.longest.surah)!;
      const nexts = row.pages.filter((p) => p.wait === row.oldest.wait).map((p) => input.comesRound?.get(p.page) ?? null);
      expect(nexts).toContain(says.longest.next);
    });
  });

  it('“since you revised” is days since the last revision of anything; a date never comes from a page the plan doesn’t hold', () => {
    check(300, (input) => {
      const pages = sunPages(input);
      const says = sunSays(input, pages);
      if (says.kind === 'away') {
        const days = pages.filter((p) => p.state === 'dated').map((p) => p.wait);
        expect(says.days).toBe(days.length ? Math.min(...days) : null);
      }
      if (says.kind === 'away' || says.kind === 'late') {
        const nexts = says.late.map((p) => input.comesRound?.get(p) ?? null);
        // The surahs outside the plan are among those late, each with a late page the plan doesn't hold.
        const lateOnes = new Set(says.surahs.map((x) => x.surah));
        for (const { surah } of says.outside) {
          expect(lateOnes.has(surah)).toBe(true);
          expect(says.late.some((p) => surahsOn(p).includes(surah) && !input.comesRound?.has(p))).toBe(true);
        }
        expect(says.by == null).toBe(nexts.every((d) => d == null));
        if (says.by) for (const d of nexts) if (d) expect(d <= says.by).toBe(true);
      }
    });
  });
});

describe('[ACT-47] today’s place', () => {
  it('is past the latest day’s last page; none when nothing was revised or all of it is late', () => {
    check(300, (input) => {
      const pages = sunPages(input);
      const page = todayPage(pages);
      const dated = pages.filter((p) => p.state === 'dated');
      if (dated.length === 0 || pages.every((p) => p.late)) {
        expect(page).toBeNull();
        return;
      }
      const least = Math.min(...dated.map((p) => p.wait));
      expect(page).toBe(Math.max(...dated.filter((p) => p.wait === least).map((p) => p.page)));
    });
  });
});

describe('[ACT-48] under a finger', () => {
  it('any place in a page’s part of the circle is one of its surahs; every one of the 114 can be reached, but for one late only where another is named', () => {
    check(60, (input) => {
      const pages = sunPages(input);
      const layout = sunLayout(pages);
      const stretches = fingerStretches(pages, layout);
      const ends = stretches.map((x) => x.to);
      expect(ends).toEqual([...ends].sort((a, b) => a - b));
      const at = (turn: number) => stretches[stretchAt(ends, turn)].surah;
      const lost: number[] = [];
      for (let p = 1; p <= SUN_PAGES; p++) {
        const { from, to } = layout.arcs[p - 1];
        for (const k of [0.02, 0.5, 0.98]) if (!surahsOn(p).includes(at(from + (to - from) * k))) lost.push(p);
      }
      expect(lost).toEqual([]);
      const found = new Set(stretches.map((x) => x.surah));
      const names = lateNames(pages);
      for (const s of getAllSurahs()) {
        const everyPageAnothers = Array.from({ length: s.endPage - s.startPage + 1 }, (_, i) => s.startPage + i).every((p) => names.has(p) && !names.get(p)!.includes(s.number));
        expect(found.has(s.number)).toBe(!everyPageAnothers);
      }
    });
  });

  it('on a slice it finds only whom the sentence names, so the two never disagree', () => {
    check(200, (input) => {
      const pages = sunPages(input);
      const says = sunSays(input, pages);
      if (says.kind !== 'late') return;
      const layout = sunLayout(pages);
      const stretches = fingerStretches(pages, layout);
      const ends = stretches.map((x) => x.to);
      const named = new Set(says.surahs.map((x) => x.surah));
      const wrong = says.late.filter((p) => {
        const { from, to } = layout.arcs[p - 1];
        return [0.05, 0.5, 0.95].some((k) => !named.has(stretches[stretchAt(ends, from + (to - from) * k)].surah));
      });
      expect(wrong).toEqual([]);
    });
  });

  it('a touch is read back to the place it was drawn at, in English and Arabic', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.999, noNaN: true }), fc.double({ min: 1, max: 200, noNaN: true }), fc.boolean(), (turn, radius, mirrored) => {
        const frame = { size: 440, mirrored };
        const { x, y } = sunPoint(frame, radius, turn);
        const back = sunTouch(frame, x, y);
        expect(back.radius).toBeCloseTo(radius, 6);
        expect(Math.min(Math.abs(back.turn - turn), 1 - Math.abs(back.turn - turn))).toBeLessThan(1e-6);
      }),
      { numRuns: runs(300) },
    );
  });
});

describe('[ACT-47] in Arabic', () => {
  /** Which way each arc of a path goes (1 clockwise). */
  const ways = (d: string) => [...d.matchAll(/A\S+ \S+ 0 [01] ([01])/g)].map((m) => m[1]);
  /** A path's points, the circles' sizes and flags aside. */
  const points = (d: string) => [...d.matchAll(/(?:[ML]|A\S+ \S+ 0 [01] [01] )(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  it('every ray, slice, ghost and the round in hand is the mirror image, and nothing is off the box', () => {
    check(60, (input) => {
      const pages = sunPages(input);
      const layout = sunLayout(pages);
      const rays = sunRays(pages, layout, roundDays(pages, input.cycleDays), FRAME);
      const lines = lineRays(layout, FRAME.inner);
      const drawn = (frame: SunFrame) => [
        ...rays.flatMap((r) => [rayPath(frame, r, lines), rayPath(frame, r, lines, true)]),
        ...pages.filter((p) => p.late).map((p) => ghostPath(frame, layout.arcs[p.page - 1])),
        ...layout.slices.map((run) => slicePath(frame, sliceArc(layout, run))),
        roundPath(frame, FRAME.inner - 7, 0.37),
      ];
      const left = drawn(FRAME);
      const right = drawn({ ...FRAME, mirrored: true });
      const off = left.filter((d, i) => {
        const a = points(d);
        const b = points(right[i]);
        const mirror = a.length > 1 && b.length === a.length && a.every(([x, y], k) => Math.abs(b[k][0] - (FRAME.size - x)) < 0.011 && b[k][1] === y);
        const turned = ways(d).every((w, k) => ways(right[i])[k] !== w);
        return !mirror || !turned || !a.flat().every((v) => v > 0 && v < FRAME.size);
      });
      expect(off).toEqual([]);
    });
  });
});

describe('[ACT-47] its sizes', () => {
  it('the longest ray, its touched end and today’s dot with its light are in the box at every width', () => {
    fc.assert(
      fc.property(fc.integer({ min: 236, max: 470 }), (box) => {
        const { outer, inner } = sunRadii(box);
        expect(inner).toBeLessThan(outer);
        expect(outer + 11 + 3.8).toBeLessThanOrEqual(box / 2);
        expect(outer + 8).toBeLessThanOrEqual(box / 2);
      }),
      { numRuns: runs(200) },
    );
  });
});
