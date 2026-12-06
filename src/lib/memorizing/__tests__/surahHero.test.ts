import {
  barHeight,
  edgesOf,
  gildPlan,
  giltPages,
  lastFinished,
  latestActive,
  nextAyah,
  openingPage,
  pageAyahs,
  stripBreaks,
  stripDays,
  stripWeeks,
  surahPages,
  sweepMs,
  sweepOf,
} from '../surahHero';
import { ayahKey, ayahsOnPage, suraOf } from '../../ayahKeys';

// Al-Isra (17) is pages 282 to 293 in the Madani print: 17:1–7 on 282, the last ayahs on 293 with Al-Kahf's start. Al-Kawthar (108) is
// three ayahs on page 602, with Al-Kafirun and An-Nasr.
const isra = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ayahKey(17, from + i));
const set = (...keys: number[][]) => new Set(keys.flat());
const ayahs = (day: string, sura: number, from: number, to: number) => ({ day, pages: [] as number[], verses: Array.from({ length: to - from + 1 }, (_, i) => ayahKey(sura, from + i)) });

describe('[MEM-20] Surah as hero: the page', () => {
  it('Al-Isra is twelve pages; it opens on the page holding the next ayah, the last when it is all memorized', () => {
    expect(surahPages(17)).toEqual({ first: 282, last: 293 });
    expect(openingPage(17, set())).toBe(282);
    expect(openingPage(17, set(isra(1, 5)))).toBe(282);
    expect(openingPage(17, set(isra(1, 7)))).toBe(283);
    expect(openingPage(17, set(isra(1, 111)))).toBe(293);
    expect(nextAyah(17, set(isra(1, 5)))).toBe(ayahKey(17, 6));
    expect(nextAyah(17, set(isra(1, 111)))).toBeNull();
  });

  it("a page's ayahs: the surah's gold or grey, another surah's set back, each with its boxes", () => {
    const first = pageAyahs(282, 17, set(isra(1, 5)));
    expect(first.map((a) => a.state)).toEqual(['gold', 'gold', 'gold', 'gold', 'gold', 'grey', 'grey']);
    expect(first.every((a) => a.rects.length > 0)).toBe(true);
    // The last page holds Al-Kahf's first ayahs too.
    const last = pageAyahs(293, 17, set());
    expect(last.some((a) => a.state === 'other' && suraOf(a.key) === 18)).toBe(true);
    expect(last.filter((a) => a.state !== 'other').every((a) => suraOf(a.key) === 17)).toBe(true);
  });

  it('a page is gilt when every ayah of the surah on it is memorized; the pages either side as edges, squeezed past the most', () => {
    const gilt = giltPages(17, set(isra(1, 7)));
    expect(gilt).toHaveLength(12);
    expect(gilt[0]).toBe(true);
    expect(gilt.slice(1).every((g) => !g)).toBe(true);
    expect(edgesOf(gilt, 1, 12)).toEqual({ before: [true], after: Array(10).fill(false) });
    // Al-Baqarah's 48 pages: no more than the most a side, each standing for its share.
    const long = Array.from({ length: 48 }, (_, i) => i < 30);
    const { before, after } = edgesOf(long, 40, 12);
    expect(before).toHaveLength(12);
    expect(after).toHaveLength(7);
    expect(before.slice(0, 7).every(Boolean)).toBe(true);
    expect(before[11]).toBe(false);
  });
});

describe('[MEM-20] Surah as hero: what is written in', () => {
  it('nothing new: nothing to write', () => {
    expect(gildPlan(set(isra(1, 5)), set(isra(1, 5)), 17)).toEqual({ steps: [], finished: false });
  });

  it('two ayahs more on the first page: one step there', () => {
    expect(gildPlan(set(isra(1, 5)), set(isra(1, 7)), 17)).toEqual({ steps: [{ page: 282, ayahs: isra(6, 7) }], finished: false });
  });

  it('across a page: a step a page, in order', () => {
    const plan = gildPlan(set(isra(1, 5)), set(isra(1, 12)), 17);
    expect(plan.steps.map((s) => s.page)).toEqual([282, 283]);
    expect(plan.steps.flatMap((s) => s.ayahs)).toEqual(isra(6, 12));
  });

  it('the last ayah: finished; a surah all memorized before is not finished again', () => {
    expect(gildPlan(set(isra(1, 110)), set(isra(1, 111)), 17)).toEqual({ steps: [{ page: 293, ayahs: [ayahKey(17, 111)] }], finished: true });
    expect(gildPlan(set(isra(1, 111)), set(isra(1, 111)), 17).finished).toBe(false);
    // Another surah's ayahs are none of its business.
    expect(gildPlan(set(), set([ayahKey(18, 1)]), 17)).toEqual({ steps: [], finished: false });
  });

  it('the sweep: each box in turn, by its width; about half a second a line, within bounds', () => {
    expect(sweepOf([{ x0: 100, x1: 900, y0: 0, y1: 1 }, { x0: 500, x1: 900, y0: 0, y1: 1 }])).toEqual({ starts: [0, 800], total: 1200 });
    expect(sweepMs(900)).toBe(550);
    expect(sweepMs(10)).toBe(500);
    expect(sweepMs(100000)).toBe(2400);
  });

  it('none chosen: the surah just finished, by the latest marks; none when the latest marks are in one not finished', () => {
    const kawthar = set(ayahsOnPage(602).filter((k) => suraOf(k) === 108));
    expect(lastFinished([ayahs('2026-12-01', 108, 1, 3)], kawthar)).toBe(108);
    expect(lastFinished([ayahs('2026-12-01', 108, 1, 3), ayahs('2026-12-04', 17, 1, 5)], set([...kawthar], isra(1, 5)))).toBeNull();
    expect(lastFinished([], set())).toBeNull();
  });
});

describe('[MEM-20] Surah as hero: the days', () => {
  const today = '2026-12-06';

  it('nothing: five weeks of days ending today, none active, no breaks', () => {
    const days = stripDays([], today);
    expect(days).toHaveLength(35);
    expect(days[0].day).toBe('2026-11-02');
    expect(days[days.length - 1].day).toBe(today);
    expect(stripWeeks(days)).toBe(0);
    expect(latestActive(days, 0, days.length - 1, today)).toBeNull();
    expect(stripBreaks(days, today)).toEqual([]);
  });

  it('a few days: their ayahs, and the latest is the one picked', () => {
    const days = stripDays([ayahs('2026-12-04', 17, 1, 5), ayahs('2026-12-02', 17, 1, 1)], today, [{ day: '2026-12-03' }]);
    const at = (d: string) => days.findIndex((x) => x.day === d);
    expect(days[at('2026-12-04')].ayahs).toHaveLength(5);
    expect(days[at('2026-12-03')].worked).toBe(true);
    expect(latestActive(days, 0, days.length - 1, today)).toBe(at('2026-12-04'));
    expect(barHeight(days[at('2026-12-04')])).toBeGreaterThan(barHeight(days[at('2026-12-02')]));
    expect(barHeight(days[at('2026-12-03')])).toBe(0);
  });

  it('a break of two weeks between two days is named; a short one is not; nothing since the last day up to today is', () => {
    const days = stripDays([ayahs('2026-10-20', 17, 1, 2), ayahs('2026-11-04', 17, 3, 4), ayahs('2026-11-06', 17, 5, 5)], '2026-11-25');
    const breaks = stripBreaks(days, '2026-11-25').map((b) => [days[b.from].day, days[b.to].day, b.days]);
    expect(breaks).toEqual([
      ['2026-10-21', '2026-11-03', 14],
      ['2026-11-07', '2026-11-25', 19],
    ]);
    // Whole weeks back to the first memorizing: six of them.
    expect(days).toHaveLength(42);
    expect(days[0].day).toBe('2026-10-15');
    expect(stripWeeks(days)).toBe(1);
  });
});
