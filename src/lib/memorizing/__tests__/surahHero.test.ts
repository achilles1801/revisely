import {
  defaultDay,
  edgesOf,
  firstDayOf,
  gildPlan,
  giltPages,
  lastFinished,
  lightingMs,
  lineStagger,
  memorizingDays,
  nextAyah,
  openingPage,
  pageAyahs,
  portionEnd,
  portionSteps,
  portionLines,
  surahPages,
  sweepMs,
  sweepOf,
} from '../surahHero';
import { ayahKey, ayahsOnPage, suraOf } from '../../ayahKeys';
import { ayahRects } from '../../ayahBounds';

const ayahRectsOf = (page: number, ayah: number) => ayahRects(page, 17, ayah);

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

  it('nothing: no days, no first day, nowhere to land', () => {
    const days = memorizingDays([], today);
    expect(days.size).toBe(0);
    expect(firstDayOf(days)).toBeNull();
    expect(defaultDay(days, 17)).toBeNull();
  });

  it('a few days: their ayahs in order, a session with nothing marked, nothing after today; the first of them', () => {
    const days = memorizingDays([ayahs('2026-12-04', 17, 3, 5), ayahs('2026-12-04', 17, 1, 2), ayahs('2026-12-02', 17, 1, 1), ayahs('2026-12-09', 17, 6, 6)], today, [
      { day: '2026-12-03' },
    ]);
    expect([...days.keys()]).toEqual(['2026-12-02', '2026-12-03', '2026-12-04']);
    expect(days.get('2026-12-04')!.ayahs).toEqual(isra(1, 5));
    expect(days.get('2026-12-03')).toMatchObject({ ayahs: [], worked: true });
    expect(firstDayOf(days)).toBe('2026-12-02');
  });

  it('with none picked it lands on the latest day with the surah’s ayahs, past a later day in another surah', () => {
    const days = memorizingDays([ayahs('2026-11-20', 17, 1, 5), ayahs('2026-11-28', 18, 1, 4)], today, [{ day: '2026-12-01' }]);
    expect(defaultDay(days, 17)).toBe('2026-11-20');
    expect(defaultDay(days, 18)).toBe('2026-11-28');
    expect(defaultDay(days, 19)).toBeNull();
  });
});

describe('[MEM-20] Surah as hero: a day’s portion', () => {
  it('the 2nd half of a page and the 1st of the next: two steps, in order, and it ends on the next', () => {
    const steps = portionSteps(isra(6, 9).reverse(), 17);
    expect(steps).toEqual([
      { page: 282, surah: 17, ayahs: isra(6, 7) },
      { page: 283, surah: 17, ayahs: isra(8, 9) },
    ]);
    expect(portionEnd(isra(6, 9), 17)).toEqual({ page: 283, surah: 17, ayahs: isra(8, 9) });
  });

  it('across three pages and more: a step a page', () => {
    expect(portionSteps(isra(5, 30), 17).map((s) => s.page)).toEqual([282, 283, 284, 285]);
  });

  it('a page two surahs share: drawn for the one being memorized where it has some there, else for the last ayah’s', () => {
    const kahf = Array.from({ length: 4 }, (_, i) => ayahKey(18, i + 1));
    const both = [...isra(110, 111), ...kahf];
    const shared = ayahsOnPage(293).filter((k) => both.includes(k));
    const steps = portionSteps(both, 17);
    expect(steps[0]).toEqual({ page: 293, surah: 17, ayahs: shared });
    expect(portionSteps(both, null)[0].surah).toBe(suraOf(shared[shared.length - 1]));
    // A day in another surah alone: its own pages, drawn for it.
    expect(portionSteps(kahf, 17).every((s) => s.surah === 18)).toBe(true);
    // Where it ends, in the surah being memorized; in another when it has none of it.
    expect(portionEnd(both, 17)).toMatchObject({ page: 293, surah: 17 });
    expect(portionEnd(kahf, 17)!.surah).toBe(18);
    expect(portionEnd([], 17)).toBeNull();
  });

  it('his days (Dec 4–5 2026): Friday 17:1–5 is page 282 alone; Saturday 17:6–15 is the rest of 282, then 283 to ayah 15', () => {
    expect(portionSteps(isra(1, 5), 17)).toEqual([{ page: 282, surah: 17, ayahs: isra(1, 5) }]);
    expect(portionSteps(isra(6, 15), 17)).toEqual([
      { page: 282, surah: 17, ayahs: isra(6, 7) },
      { page: 283, surah: 17, ayahs: isra(8, 15) },
    ]);
    expect(portionEnd(isra(6, 15), 17)?.page).toBe(283);
  });

  it('the lines a portion lights, top down: one a line of the print, an ayah ending mid-line and the next joined', () => {
    // Friday: 17:1–5 is nine lines of page 282, the last ending mid-line where 17:6 starts.
    const friday = portionLines(282, isra(1, 5));
    expect(friday).toHaveLength(9);
    expect(friday.every((l, i) => i === 0 || l.y0 > friday[i - 1].y1 - 1)).toBe(true);
    // 17:1 ends and 17:2 starts on the third line: one stretch across both.
    expect(friday[2].x1 - friday[2].x0).toBeGreaterThan(800);
    // The last line is 17:5's end only, from where 17:6 starts.
    const saturday = portionLines(282, isra(6, 7));
    expect(saturday).toHaveLength(5);
    expect(friday[8].y0).toBe(saturday[0].y0);
    expect(friday[8].x0).toBeGreaterThanOrEqual(saturday[0].x1 - 2);
    // Every box of the portion is inside one of its lines.
    for (const a of [1, 2, 3, 4, 5]) {
      for (const r of ayahRectsOf(282, a)) expect(friday.some((l) => l.x0 <= r.x0 && l.x1 >= r.x1 && l.y0 <= r.y0 && l.y1 >= r.y1)).toBe(true);
    }
    expect(portionLines(282, [])).toEqual([]);
  });

  it('lighting a page: each line a quarter second, starting 70 ms after the one above, under a second for a whole page', () => {
    expect(lightingMs(0)).toBe(0);
    expect(lightingMs(1)).toBe(240);
    expect(lineStagger(4)).toBe(70);
    expect(lightingMs(4)).toBe(450);
    expect(lineStagger(15)).toBe(50);
    expect(lightingMs(15)).toBeLessThan(1000);
  });
});
