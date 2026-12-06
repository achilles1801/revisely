// [MEM-20] Memorization, "The page you're on": which surah the page is about, its pages, what a page still needs, where a week or a
// day turns it, and the boxes that leave only what is memorized in full ink.
import { BOUNDS_WIDTH, pageAspect } from '../../ayahBounds';
import { ayahKey, ayahsOnPage, type AyahKey } from '../../ayahKeys';
import { ayahBoxes, nextInSurah, nextMark, pageFor, pageLines, pageState, subjectSurah, surahPages, veilBoxes, type Box } from '../pageOn';

// Al-Isra (17) is on pages 282 to 293: 17:1–7 on 282, 17:8–17 on 283; 293 ends it and begins Al-Kahf. Al-Ikhlas, Al-Falaq and
// An-Nas share page 604 (the app's page data, the 1405 print).
const set = (sura: number, from: number, to: number): Set<AyahKey> => new Set(Array.from({ length: to - from + 1 }, (_, i) => ayahKey(sura, from + i)));
const item = (day: string, sura: number, from: number, to: number) => ({ day, pages: [] as number[], verses: [...set(sura, from, to)] });
const HEIGHT = BOUNDS_WIDTH / pageAspect('madani1405');
const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

describe('[MEM-20] the surah and its pages', () => {
  it('is the surah being memorized; with none chosen, the surah of what was marked last; with nothing, none', () => {
    expect(subjectSurah(17, [item('2026-12-04', 19, 1, 5)])).toBe(17);
    expect(subjectSurah(null, [item('2026-12-01', 19, 1, 5), item('2026-12-04', 17, 1, 5), item('2026-11-20', 36, 1, 2)])).toBe(17);
    expect(subjectSurah(null, [])).toBeNull();
  });

  it("a surah's pages, in mushaf order; a short surah has one", () => {
    expect(surahPages(17, 'madani1405')).toEqual([282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293]);
    expect(surahPages(112, 'madani1405')).toEqual([604]);
    expect(surahPages(2, 'madani1405')).toHaveLength(48);
  });

  it('a page by the ayahs of the surah on it: how many are left, whole when none is', () => {
    expect(pageState(282, 17, set(17, 1, 5), 'madani1405')).toMatchObject({ memorized: 5, left: 2, whole: false });
    expect(pageState(282, 17, set(17, 1, 7), 'madani1405')).toMatchObject({ left: 0, whole: true, fraction: 1 });
    expect(pageState(282, 17, new Set(), 'madani1405')).toMatchObject({ memorized: 0, left: 7, whole: false, fraction: 0 });
    // The page Al-Isra ends on also begins Al-Kahf: only Al-Isra's ayahs count for it.
    const last = pageState(293, 17, set(17, 105, 111), 'madani1405');
    expect(last.whole).toBe(true);
    expect(last.ayahs.length).toBeLessThan(ayahsOnPage(293, 'madani1405').length);
  });

  it('memorizing goes on at the first ayah not memorized, on its page; a surah memorized whole has no next', () => {
    expect(nextInSurah(17, set(17, 1, 5), 'madani1405')).toEqual({ ayah: ayahKey(17, 6), page: 282 });
    expect(nextInSurah(17, set(17, 1, 7), 'madani1405')).toEqual({ ayah: ayahKey(17, 8), page: 283 });
    expect(nextInSurah(17, new Set(), 'madani1405')).toEqual({ ayah: ayahKey(17, 1), page: 282 });
    expect(nextInSurah(112, set(112, 1, 4), 'madani1405')).toBeNull();
  });

  it("a week turns to the page its last ayah of the surah is on, a day to its first's; nothing of the surah, the page stays", () => {
    const week = [...set(17, 5, 9)];
    expect(pageFor(week, 17, 'last', 'madani1405')).toBe(283);
    expect(pageFor(week, 17, 'first', 'madani1405')).toBe(282);
    expect(pageFor([...set(19, 1, 5)], 17, 'last', 'madani1405')).toBeNull();
    expect(pageFor([], 17, 'last', 'madani1405')).toBeNull();
  });
});

describe('[MEM-20] the lit page', () => {
  it.each([282, 283, 293, 1, 2, 604, 50])('page %i: with nothing memorized the whole page is veiled, in one box', (page) => {
    expect(veilBoxes(page, new Set(), 'madani1405')).toEqual([{ x0: 0, y0: 0, x1: BOUNDS_WIDTH, y1: HEIGHT }]);
  });

  it.each([282, 283, 293, 1, 604, 50])('page %i: the veil and the lit ayahs fill the page between them, never over each other', (page) => {
    const all = ayahsOnPage(page, 'madani1405');
    // Every other ayah lit: the hardest case for seams.
    const lit = new Set(all.filter((_, i) => i % 2 === 0));
    const veil = veilBoxes(page, lit, 'madani1405');
    for (const b of veil) {
      expect(b.x1).toBeGreaterThan(b.x0);
      expect(b.y1).toBeGreaterThan(b.y0);
      expect(b.x0).toBeGreaterThanOrEqual(0);
      expect(b.x1).toBeLessThanOrEqual(BOUNDS_WIDTH);
    }
    for (let i = 0; i < veil.length; i++) for (let j = i + 1; j < veil.length; j++) expect(overlap(veil[i], veil[j])).toBe(0);
    // No veil over a lit ayah's own box, and every ayah not lit is under it whole.
    const litBoxes = ayahBoxes(page, lit, 'madani1405');
    for (const l of litBoxes) for (const v of veil) expect(overlap(l, v)).toBe(0);
    const dark = ayahBoxes(page, new Set(all.filter((k) => !lit.has(k))), 'madani1405');
    // (Two ayahs' boxes on a line can share a sliver where they meet: there the lit one has it.)
    for (const d of dark) expect(veil.reduce((n, v) => n + overlap(d, v), 0)).toBeCloseTo(area(d) - litBoxes.reduce((n, l) => n + overlap(d, l), 0), 3);
    // What the veil leaves clear is the lit ayahs' lines and nothing else: the two fill the page.
    const lines = pageLines(page, 'madani1405');
    const clear = HEIGHT * BOUNDS_WIDTH - veil.reduce((n, v) => n + area(v), 0);
    expect(clear).toBeGreaterThan(0);
    expect(clear).toBeLessThan(lines.reduce((n, l) => n + (l.y1 - l.y0 + 60) * BOUNDS_WIDTH, 0));
  });

  it('a whole page memorized: only what is around the text is veiled (the margins, a heading), no line of it', () => {
    const veil = veilBoxes(282, new Set(ayahsOnPage(282, 'madani1405')), 'madani1405');
    for (const box of ayahBoxes(282, new Set(ayahsOnPage(282, 'madani1405')), 'madani1405')) for (const v of veil) expect(overlap(box, v)).toBe(0);
  });

  it("a day's ayahs have a box on each line they are on", () => {
    const boxes = ayahBoxes(282, set(17, 1, 1), 'madani1405');
    expect(boxes.length).toBeGreaterThan(1);
    expect(ayahBoxes(282, set(19, 1, 5), 'madani1405')).toEqual([]);
  });

  it('where Continue starts: a line in the margin beside each line the ayah begins, or under an ayah inside one line', () => {
    // 17:1 opens the page: its lines are marked in the margin.
    const first = nextMark(282, ayahKey(17, 1), 'madani1405');
    expect(first.margin.length).toBeGreaterThan(0);
    expect(first.under).toBeNull();
    expect(first.right).toBeGreaterThan(900);
    // Every ayah of a page is marked one way or the other, never both, and a margin line is never beside a line another ayah begins.
    for (const page of [282, 283, 604, 50]) {
      const lines = pageLines(page, 'madani1405');
      for (const key of ayahsOnPage(page, 'madani1405')) {
        const mark = nextMark(page, key, 'madani1405');
        expect(mark.margin.length > 0 || mark.under != null).toBe(true);
        expect(mark.margin.length > 0 && mark.under != null).toBe(false);
        for (const m of mark.margin) {
          const line = lines.find((l) => l.y0 === m.y0)!;
          expect(line.parts[line.parts.length - 1].key).toBe(key);
        }
      }
    }
  });
});
