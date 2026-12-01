// The sun cut by Juz, Surah or Page, and moving round it (lib/sunCut, lib/sunMove; ACT-54 to ACT-56), for any memorized pages, plan and
// history: every page has its cell at every cut, in order and over no other; a late part is whole and 11 degrees at least; Page is the
// sun as it was; every unit is there and wide enough; the sentence is the same at all three; stepping visits each unit once; another
// cut and back lights the same one; and a turned sun brings each unit to the mark.
import fc from 'fast-check';
import { lastRevisedRows } from '../../../src/lib/lastRevised';
import { getJuzForPage } from '../../../src/lib/quranData';
import { shiftDay } from '../../../src/lib/dayKeys';
import { CUT_GAP, CUT_LEAST, cutLayout, cutStretches, namedFirst, SUN_CUTS, unitAt, unitsOn, type SunCut } from '../../../src/lib/sunCut';
import { LIT_LEAST, sunDrawing, unitsLit } from '../../../src/lib/sunDrawing';
import { atMark, flickUnits, middles, shortest, stepped, TURN_PT, turnedTo, wheelTurn, WHEEL_TURN, wheelUnits } from '../../../src/lib/sunMove';
import {
  dayRuns,
  MOST_SLICES,
  roundDays,
  SLICE_TURN,
  stretchAt,
  SUN_PAGES,
  sunLayout,
  sunPages,
  sunPoint,
  sunRadii,
  sunSays,
  slices,
  type SunFrame,
  type SunInput,
} from '../../../src/lib/sunView';
import { sunWords, unitWords } from '../../../src/lib/sunWords';
import { runs } from './fixtures';

const TODAY = '2026-11-30';
const TINY = 1e-9;
interface Case {
  stretches: { from: number; length: number; wait: number; kind: 'same' | 'stepped' | 'never' }[];
  cycle: number | null;
}
const cases = fc.record<Case>({
  stretches: fc.array(
    fc.record({
      from: fc.oneof(fc.integer({ min: 1, max: SUN_PAGES }), fc.integer({ min: 560, max: SUN_PAGES })),
      length: fc.oneof(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 5, max: 60 }), fc.integer({ min: 100, max: SUN_PAGES })),
      wait: fc.integer({ min: 0, max: 90 }),
      kind: fc.constantFrom('same' as const, 'same' as const, 'stepped' as const, 'never' as const),
    }),
    { minLength: 0, maxLength: 12 },
  ),
  cycle: fc.option(fc.integer({ min: 1, max: 80 }), { nil: null, freq: 12 }),
});
function build({ stretches, cycle }: Case): SunInput {
  const last = new Map<number, string | null>();
  const since = new Map<number, string>();
  for (const s of stretches)
    for (let p = s.from; p < s.from + s.length && p <= SUN_PAGES; p++) {
      const wait = s.kind === 'stepped' ? Math.max(0, s.wait - Math.floor((p - s.from) / 5)) : s.wait;
      last.set(p, s.kind === 'never' ? null : shiftDay(TODAY, -wait));
      since.set(p, shiftDay(TODAY, -wait));
    }
  return {
    memorized: [...last.keys()],
    last: (p) => last.get(p) ?? null,
    since: (p) => since.get(p) ?? null,
    today: TODAY,
    cycleDays: cycle,
    comesRound: new Map(),
  };
}
const check = (n: number, body: (input: SunInput) => void) =>
  fc.assert(
    fc.property(cases, (c) => body(build(c))),
    { numRuns: runs(n) },
  );
/** Every page memorized on the same day: as large as it gets. */
const all = (cycle: number, late: (p: number) => boolean): SunInput => ({
  memorized: Array.from({ length: SUN_PAGES }, (_, i) => i + 1),
  last: (p) => shiftDay(TODAY, late(p) ? -cycle - 5 : -1),
  since: () => null,
  today: TODAY,
  cycleDays: cycle,
  comesRound: new Map(),
});
const FRAME: SunFrame = { size: 440, ...sunRadii(440), mirrored: false };
const width = ({ from, to }: { from: number; to: number }) => to - from;
const each = (body: (cut: SunCut) => void) => SUN_CUTS.forEach(body);
const eachCut = (cuts: readonly ('juz' | 'surah')[], body: (cut: 'juz' | 'surah') => void) => cuts.forEach(body);

describe('[ACT-54] the cuts', () => {
  it('every page is there at every cut, in order, none over another, and all of them are the circle', () => {
    check(200, (input) => {
      const pages = sunPages(input);
      each((cut) => {
        const { cells, arcs } = cutLayout(pages, cut);
        expect(cells.findIndex((c, i) => c.arc.to <= c.arc.from || c.arc.from < (i > 0 ? cells[i - 1].arc.to : 0) - TINY)).toBe(-1);
        expect(Math.abs(cells[cells.length - 1].arc.to - 1)).toBeLessThan(1e-6);
        expect(arcs).toHaveLength(SUN_PAGES);
        // Each page's cells are its units', a whole page between them.
        const shares = new Map<number, number>();
        for (const c of cells) shares.set(c.page, (shares.get(c.page) ?? 0) + c.share);
        expect(cells.find((c) => !unitsOn(cut, c.page).includes(c.unit))).toBeUndefined();
        expect([...shares.values()].every((x) => Math.abs(x - 1) < TINY)).toBe(true);
      });
    });
  });

  it('Page is the sun as it was: every page where it was, the same petals and slices', () => {
    check(200, (input) => {
      const pages = sunPages(input);
      const was = sunLayout(pages);
      const now = cutLayout(pages, 'page');
      expect(now.arcs).toEqual(was.arcs);
      expect(now.runs.map((r) => r.cells.map((c) => c.page))).toEqual(dayRuns(pages).map((r) => r.map((p) => p.page)));
      expect(now.slices.map((s) => s.map((c) => c.page))).toEqual(was.slices);
      expect(now.per).toBe(was.per);
    });
  });

  it('a late part is whole at every cut: 11 degrees at least, with no gap inside it', () => {
    check(300, (input) => {
      const pages = sunPages(input);
      const late = slices(pages);
      each((cut) => {
        const { slices: cutOut } = cutLayout(pages, cut);
        expect(cutOut.map((s) => [...new Set(s.map((c) => c.page))])).toEqual(late);
        for (const s of cutOut) {
          expect(s[s.length - 1].arc.to - s[0].arc.from).toBeGreaterThanOrEqual(SLICE_TURN - TINY);
          if (cut !== 'page') expect(s.every((c, i) => i === 0 || Math.abs(c.arc.from - s[i - 1].arc.to) < TINY)).toBe(true);
        }
      });
    });
  });

  it('the widest case fits: all 114 surahs, eight late parts, every unit at its least or more', () => {
    for (const every of [0, 60]) {
      const input = all(30, (p) => every > 0 && p % every === 30 && p / every <= MOST_SLICES);
      const pages = sunPages(input);
      eachCut(['juz', 'surah'], (cut) => {
        const { units, cells } = cutLayout(pages, cut);
        expect(units).toHaveLength(cut === 'juz' ? 30 : 114);
        const lit = new Set(pages.filter((p) => p.late).map((p) => p.page));
        for (const u of units) {
          const fine = u.cells.filter((c) => !lit.has(c.page));
          expect(fine.reduce((n, c) => n + width(c.arc), 0)).toBeGreaterThanOrEqual(CUT_LEAST[cut] - TINY);
        }
        expect(cells[cells.length - 1].arc.to).toBeCloseTo(1, 6);
      });
    }
  });

  it('a gap between units and none inside one (but where a late part or pages not memorized part it)', () => {
    check(200, (input) => {
      const pages = sunPages(input);
      const of = new Map(pages.map((p) => [p.page, p]));
      const cut = new Set(slices(pages).flat());
      eachCut(['juz', 'surah'], (by) => {
        const { cells } = cutLayout(pages, by);
        const wrong = cells.filter((c, i) => {
          if (i === 0) return false;
          const b = cells[i - 1];
          const gap = c.arc.from - b.arc.to;
          const both = of.has(b.page) && of.has(c.page);
          const slice = cut.has(b.page) && cut.has(c.page) && c.page - b.page <= 1;
          const parted = cut.has(b.page) !== cut.has(c.page);
          const wants = both && !slice && (parted || b.unit !== c.unit) ? CUT_GAP[by] : 0;
          return Math.abs(gap - wants) >= TINY;
        });
        expect(wrong).toEqual([]);
      });
    });
  });

  it('what isn’t late and not under its least is by its pages, so no cut makes a page look longer than another', () => {
    check(150, (input) => {
      const pages = sunPages(input);
      const days = roundDays(pages, input.cycleDays);
      // Every page's length is the same at all three: the petals' ends say so.
      const ends = (cut: SunCut) => {
        const drawing = sunDrawing(pages, days, FRAME, cut);
        const out = new Map<number, number>();
        drawing.layout.runs
          .filter((r) => !r.of.late && r.of.state === 'dated')
          .forEach((r, i) => r.cells.forEach((c) => out.set(c.page, drawing.ends[i].length)));
        return [...out].sort((a, b) => a[0] - b[0]);
      };
      const page = ends('page');
      expect(ends('juz')).toEqual(page);
      expect(ends('surah')).toEqual(page);
    });
  });

  it('a petal is one unit’s pages of one day: Juz and Surah only ever part them further', () => {
    check(150, (input) => {
      const pages = sunPages(input);
      const at = new Map(pages.map((p) => [p.page, p]));
      eachCut(['juz', 'surah'], (cut) => {
        const { runs: petals } = cutLayout(pages, cut);
        for (const { of, cells } of petals) {
          const same = (p: (typeof pages)[number]) =>
            p.late === of.late && (p.state === 'dated') === (of.state === 'dated') && (p.state !== 'dated' || p.wait === of.wait);
          if (!cells.every((c) => c.unit === cells[0].unit && same(at.get(c.page)!)))
            throw new Error(`${cut}: ${cells.map((c) => `${c.page}/${c.unit}`).join(' ')}`);
        }
      });
    });
  });
});

describe('[ACT-54] what is lit', () => {
  it('each unit is found by a tap in the middle of it, and one not memorized says so', () => {
    check(150, (input) => {
      const pages = sunPages(input);
      const have = new Set(pages.map((p) => p.page));
      each((cut) => {
        const layout = cutLayout(pages, cut);
        const { ends, units, index } = cutStretches(layout);
        const there = new Set(layout.units.map((u) => u.unit));
        const missed = layout.cells.filter((c) => {
          const k = stretchAt(ends, (c.arc.from + c.arc.to) / 2);
          return units[k] !== c.unit || (have.has(c.page) && layout.units[index[k]]?.unit !== c.unit);
        });
        expect(missed).toEqual([]);
        expect(units.filter((u, k) => index[k] < 0 && there.has(u))).toEqual([]);
      });
    });
  });

  it('its full length is behind it, 4 degrees wide at least, with its rays inside; a late one has that and little else', () => {
    check(80, (input) => {
      const pages = sunPages(input);
      const days = roundDays(pages, input.cycleDays);
      each((cut) => {
        const drawing = sunDrawing(pages, days, FRAME, cut);
        const lit = unitsLit(days, FRAME, drawing);
        const late = new Set(pages.filter((p) => p.late).map((p) => p.page));
        drawing.layout.units.forEach((u, i) => {
          expect(lit[i].behind).toMatch(/^M.*Z$/);
          expect(lit[i].behind).not.toMatch(/NaN|Infinity/);
          const shines = u.cells.some((c) => !late.has(c.page) && pages.find((p) => p.page === c.page)!.state === 'dated');
          expect(lit[i].rays !== '').toBe(shines);
          if (!shines && u.cells.every((c) => late.has(c.page))) expect(lit[i].late).toBe(true);
          if (u.cells.every((c) => !late.has(c.page))) expect(lit[i].late).toBe(false);
          // The wedge's first corner, at the rim: half of 4 degrees at least from the unit's middle.
          const [x, y] = lit[i].behind.slice(1).split('L')[0].split(' ').map(Number);
          const a = Math.atan2(x - 220, 220 - y) / (2 * Math.PI);
          const [first, last] = [u.cells[0].arc, u.cells[u.cells.length - 1].arc];
          // Beside a wide ray alone, half of 11 degrees and no more.
          const beside = (c: { from: number; to: number }) => Math.min(width(c) / 2, 5.5 / 360);
          const from = (first.from + first.to) / 2 - beside(first);
          const to = (last.from + last.to) / 2 + beside(last);
          const half = Math.abs(shortest(a - (from + to) / 2));
          const wanted = Math.max(to - from, LIT_LEAST) / 2;
          if (wanted < 0.5) expect(Math.abs(half - wanted)).toBeLessThan(1e-3);
        });
      });
    });
  });

  it('one page memorized: its length is behind it, not behind all of the circle', () => {
    const one: SunInput = { memorized: [582], last: () => TODAY, since: () => null, today: TODAY, cycleDays: 1, comesRound: new Map() };
    const pages = sunPages(one);
    each((cut) => {
      const drawing = sunDrawing(pages, 1, FRAME, cut);
      expect(width(drawing.layout.units[0].arc)).toBeGreaterThan(0.4);
      const { arc } = drawing.layout.units[0];
      const mid = (arc.from + arc.to) / 2;
      const { behind } = unitsLit(1, FRAME, drawing)[0];
      // Its two corners at the rim: 11 degrees between them, on both sides of its ray.
      const corner = (xy: string) => {
        const [x, y] = xy.trim().split(' ').map(Number);
        return shortest(Math.atan2(x - 220, 220 - y) / (2 * Math.PI) - mid) * 360;
      };
      expect(corner(behind.slice(1).split('L')[0])).toBeCloseTo(-5.5, 1);
      expect(corner(behind.split('L').pop()!.split('A')[0])).toBeCloseTo(5.5, 1);
    });
  });

  it('the words are Last revised’s row, at every cut, and the sentence is the same at all three', () => {
    check(60, (input) => {
      const pages = sunPages(input);
      const byPage = new Map(pages.map((p) => [p.page, p]));
      const says = sunSays(input, pages);
      const o = { today: TODAY, perDay: 20, firstRoundUntil: null, todayLeft: true };
      const sentence = JSON.stringify(sunWords(says, o));
      each((cut) => {
        const layout = cutLayout(pages, cut);
        const rows = lastRevisedRows(cut, input);
        // The same units as Last revised has, each with its row.
        expect(layout.units.map((u) => u.unit)).toEqual(rows.map((r) => r.number).sort((a, b) => a - b));
        for (const row of rows.slice(0, 12)) {
          const { lines } = unitWords(cut, row.number, row, byPage, TODAY);
          if (row.oldest.state === 'dated' && row.oldest.wait > 1) expect(lines[0]).toBe(`Revised ${row.oldest.wait} days ago.`);
        }
        expect(JSON.stringify(sunWords(sunSays(input, pages), o))).toBe(sentence);
      });
    });
  });

  it('another cut and back lights the same one; a juz lands on the surah that begins it, and that on its own page', () => {
    check(120, (input) => {
      const pages = sunPages(input);
      const memorized = pages.map((p) => p.page);
      const layouts = SUN_CUTS.map((cut) => cutLayout(pages, cut));
      for (const from of layouts)
        for (const u of from.units)
          for (const to of layouts) {
            const told = { cut: from.cut, unit: u.unit };
            const unit = unitAt(told, to, memorized);
            // It is there, it holds a page of the one it came from, and back it is the one that was told.
            const fine =
              to.units.some((x) => x.unit === unit) &&
              u.cells.some((c) => unitsOn(to.cut, c.page).includes(unit)) &&
              unitAt(told, from, memorized) === u.unit;
            if (!fine) throw new Error(`${from.cut} ${u.unit} at ${to.cut}: ${unit}`);
          }
    });
    const whole = cutLayout(sunPages(all(30, () => false)), 'surah');
    const every = Array.from({ length: SUN_PAGES }, (_, i) => i + 1);
    const surah = (juz: number) => unitAt({ cut: 'juz', unit: juz }, whole, every);
    expect([1, 15, 26, 27, 30].map(surah)).toEqual([1, 17, 46, 51, 78]);
    expect(unitAt({ cut: 'surah', unit: 17 }, cutLayout(sunPages(all(30, () => false)), 'page'), every)).toBe(282);
    expect(getJuzForPage(282)).toBe(15);
  });

  it('the first step goes to what the sentence names first', () => {
    check(150, (input) => {
      const pages = sunPages(input);
      const says = sunSays(input, pages);
      const surahs = new Map(lastRevisedRows('surah', input).map((r) => [r.number, r]));
      each((cut) => {
        const first = namedFirst(says, pages, cut, surahs);
        if (pages.length === 0) {
          expect(first).toBeNull();
          return;
        }
        expect(cutLayout(pages, cut).units.some((u) => u.unit === first)).toBe(true);
        const named = says.kind === 'late' ? says.surahs[0].surah : says.kind === 'onTime' ? says.longest.surah : null;
        if (named == null) return;
        if (cut === 'surah') expect(first).toBe(named);
        // The page that dates it is in the juz or is the page.
        else expect(unitsOn(cut, surahs.get(named)!.oldest.page)).toContain(first);
      });
    });
  });
});

describe('[ACT-55] stepping and the wheel', () => {
  it('next, as many times as there are units, visits each once and comes back; next then previous is where it was', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 604 }), fc.nat(), (n, k) => {
        const from = k % n;
        const seen = new Set<number>();
        let at = from;
        for (let i = 0; i < n; i++) {
          seen.add(at);
          at = stepped(at, 1, n);
        }
        expect(seen.size).toBe(n);
        expect(at).toBe(from);
        expect(stepped(stepped(from, 1, n), -1, n)).toBe(from);
      }),
      { numRuns: runs(100) },
    );
    expect(stepped(0, 1, 0)).toBe(-1);
  });

  it('a finger once round is 30, 40 or 60 units whatever its distance (40 or more), clockwise on; in Arabic the other way', () => {
    for (const cut of SUN_CUTS)
      for (const mirrored of [false, true])
        for (const far of [40, 90, 178, 220]) {
          let turned = 0;
          let by = 0;
          const at = (i: number) => sunPoint({ size: 440, mirrored: false }, far, i / 720);
          for (let i = 0; i < 720; i++) {
            const w = wheelUnits(turned + wheelTurn(at(i), at(i + 1), 440, mirrored), cut);
            by += w.by;
            turned = w.left;
            expect(Math.abs(turned)).toBeLessThan(WHEEL_TURN[cut]);
          }
          const round = Math.round(1 / WHEEL_TURN[cut]) * (mirrored ? -1 : 1);
          expect(Math.abs(by - round)).toBeLessThanOrEqual(1);
        }
  });

  it('near the middle a finger turns it no faster than at 40 points', () => {
    const at = (i: number, far: number) => sunPoint({ size: 440, mirrored: false }, far, i / 360);
    expect(wheelTurn(at(0, 10), at(1, 10), 440, false)).toBeCloseTo((1 / 360) * (10 / 40), 6);
    expect(wheelTurn(at(0, 60), at(1, 60), 440, false)).toBeCloseTo(1 / 360, 6);
  });
});

describe('[ACT-55] any of them in a few moves', () => {
  const heavy = (): SunInput => ({
    memorized: Array.from({ length: SUN_PAGES }, (_, i) => i + 1).filter((p) => p < 2 || p > 151),
    last: (p) => shiftDay(TODAY, -Math.floor((SUN_PAGES - p) / 20)),
    since: () => null,
    today: TODAY,
    cycleDays: 30,
    comesRound: new Map(),
  });
  // A tap near the sun's edge, a third of a fingertip off (15 points; a tap's usual error on a phone), then the arrows.
  it.each([
    ['all 604', all(30, () => false)],
    ['a juz a day, 454 pages', heavy()],
  ] as const)('%s: after a tap that is 15 points off, any surah is 4 presses away at most, any juz 1, any page 8', (_name, input) => {
    const far = FRAME.outer + 20;
    const off = 15 / (2 * Math.PI * far);
    const worst = (cut: SunCut) => {
      const layout = cutLayout(sunPages(input), cut);
      const { ends, index } = cutStretches(layout);
      const n = layout.units.length;
      let most = 0;
      layout.units.forEach((u, i) => {
        for (const by of [-off, 0, off]) {
          const turn = (u.arc.from + u.arc.to) / 2 + by;
          const found = index[stretchAt(ends, turn - Math.floor(turn))];
          // Where nothing is memorized, the arrows go on from there: it is the first or the last of what is.
          if (found < 0) continue;
          most = Math.max(most, Math.min(Math.abs(found - i), n - Math.abs(found - i)));
        }
      });
      return most;
    };
    expect(worst('juz')).toBeLessThanOrEqual(1);
    expect(worst('surah')).toBeLessThanOrEqual(4);
    expect(worst('page')).toBeLessThanOrEqual(8);
  });

  it('turned, a thumb’s 300 points is a third of the juz, twelve surahs or a juz of pages, and a flick goes as far again', () => {
    expect(SUN_CUTS.map((c) => Math.floor(300 / TURN_PT[c]))).toEqual([8, 12, 21]);
    expect(SUN_CUTS.map((c) => flickUnits(4000, c))).toEqual([8, 24, 60]);
  });
});

describe('[ACT-56] turning', () => {
  it('a whole position has its unit’s middle at the mark, and the sun never jumps between two, past the last to the first too', () => {
    check(120, (input) => {
      const pages = sunPages(input);
      each((cut) => {
        const { units } = cutLayout(pages, cut);
        const mids = middles(units);
        const n = mids.length;
        if (n === 0) {
          expect(turnedTo(3, mids)).toBe(0);
          return;
        }
        for (let i = -n; i < 2 * n; i += Math.max(1, Math.floor(n / 7))) {
          const k = stepped(i, 0, n);
          expect(Math.abs(shortest(mids[k] + turnedTo(i, mids) - 0.5))).toBeLessThan(1e-9);
          // On means the sun goes back under the mark: never the other way, and no more than the two middles are apart.
          const [a, b] = [turnedTo(i, mids), turnedTo(i + 1, mids)];
          expect(b).toBeLessThan(a + TINY);
          const half = turnedTo(i + 0.5, mids);
          expect(Math.abs(half - (a + b) / 2)).toBeLessThan(1e-9);
        }
        // n on is once round.
        expect(turnedTo(n, mids) - turnedTo(0, mids)).toBeCloseTo(-1, 9);
      });
    });
  });

  it('what is at the mark is the unit nearest it', () => {
    check(80, (input) => {
      const { units } = cutLayout(sunPages(input), 'surah');
      const mids = middles(units);
      if (mids.length === 0) {
        expect(atMark(0.2, mids)).toBe(-1);
        return;
      }
      for (let i = 0; i < mids.length; i++) expect(Math.abs(shortest(mids[atMark(turnedTo(i, mids), mids)] - mids[i]))).toBeLessThan(1e-9);
      const k = atMark(0.37, mids);
      for (const m of mids) expect(Math.abs(shortest(mids[k] + 0.37 - 0.5))).toBeLessThanOrEqual(Math.abs(shortest(m + 0.37 - 0.5)) + TINY);
    });
  });

  it('a flick goes on by its speed, either way, and only so far', () => {
    expect(SUN_CUTS.map((c) => flickUnits(900, c))).toEqual([4, 10, 30]);
    expect(SUN_CUTS.map((c) => flickUnits(-900, c))).toEqual([-4, -10, -30]);
    expect(SUN_CUTS.map((c) => flickUnits(9000, c))).toEqual([8, 24, 60]);
    expect(flickUnits(60, 'juz')).toBe(0);
    for (const d of [-3.4, -0.5, -0.2, 0, 0.3, 0.49, 2.7]) {
      expect(shortest(d)).toBeGreaterThanOrEqual(-0.5);
      expect(shortest(d)).toBeLessThan(0.5);
      expect(Math.abs(Math.round(d - shortest(d)) - (d - shortest(d)))).toBeLessThan(1e-9);
    }
  });
});
