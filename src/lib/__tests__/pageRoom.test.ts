// READ-6: nothing drawn over a mushaf page covers a word or leaves the screen. Majd, Dec 7 2026: "found another bug on the mushaf
// where the text gets cut off -- please ensure this can never happen anywhere again" ("You stopped here" ran off the screen over
// وَمَنْ أَرَادَ on page 284).

import fs from 'fs';
import path from 'path';
import { ayahRects, BOUNDS_WIDTH } from '../ayahBounds';
import { __setMushafEditionForTests, type MushafEditionId } from '../mushafEdition';
import { clearOfWords, EDGE_GAP_PT, marginMark, MARK_MIN_PT, pageHeight, WORD_GAP_PT, wordRects } from '../pageRoom';
import { stoppedHereMark } from '../../components/memorizing/StoppedHere';

const EDITIONS: MushafEditionId[] = ['madani1405', 'madani1441'];
/**
 * Points a unit of the page as phones draw it: from smaller than any phone draws one (0.2: a page 205 pt wide; an SE's Memorized
 * picker at the largest text is about 0.22, its reader 0.29) through an SE's width (375 pt), an iPhone 16's (393) to a Pro Max's
 * (440), and an iPad's.
 */
const SCALES = [0.2, 0.29, 375 / 1024, 393 / 1024, 440 / 1024, 0.8];

afterEach(() => __setMushafEditionForTests('madani1405'));

/** Each line of a page once: its first verse's rectangle (a verse's part of a line spans the line's height). */
function lines(page: number, edition: MushafEditionId) {
  const seen = new Set<number>();
  return wordRects(page, edition).filter((r) => {
    const y = Math.round(r.y0);
    if (seen.has(y)) return false;
    seen.add(y);
    return true;
  });
}

describe('the rule (clearOfWords)', () => {
  const scale = 393 / 1024;
  const line2 = ayahRects(284, 17, 19)[0];

  it('refuses what the old "You stopped here" drew on page 284: over the line above and off the page’s left edge', () => {
    // The old pill: its end at the ayah's start (x 222), 22 pt above its line, as wide as its words (~105 pt).
    const x1 = line2.x1;
    const pill = { x0: x1 - 105 / scale, y0: line2.y0 - 22 / scale, x1, y1: line2.y0 - 2 / scale };
    expect(pill.x0).toBeLessThan(0);
    expect(clearOfWords(pill, 284, scale)).toBe(false);
    // Moved inside the page, it still covers the end of the first line.
    expect(clearOfWords({ ...pill, x0: 10, x1: 10 + 105 / scale }, 284, scale)).toBe(false);
  });

  it('refuses a box crossing a page edge, a word, or closer to a word than the gap; takes one in the margin', () => {
    const margin = { x0: BOUNDS_WIDTH - 20, y0: line2.y0 + 10, x1: BOUNDS_WIDTH - 14, y1: line2.y1 - 10 };
    expect(clearOfWords(margin, 284, scale)).toBe(true);
    expect(clearOfWords({ ...margin, x1: BOUNDS_WIDTH + 2 }, 284, scale)).toBe(false);
    expect(clearOfWords({ ...margin, x0: -2, x1: 4 }, 284, scale)).toBe(false);
    expect(clearOfWords({ x0: 500, y0: line2.y0 + 10, x1: 520, y1: line2.y0 + 30 }, 284, scale)).toBe(false);
    // In the gap between two lines, but within a point of the line below.
    const gapTop = ayahRects(284, 17, 18)[0].y1;
    expect(clearOfWords({ x0: 500, y0: gapTop + WORD_GAP_PT / scale + 1, x1: 520, y1: line2.y0 - (WORD_GAP_PT / scale) / 2 }, 284, scale)).toBe(false);
    // Above the first line and below the last: inside the page.
    expect(clearOfWords({ x0: 500, y0: -1, x1: 520, y1: 5 }, 284, scale)).toBe(false);
    expect(clearOfWords({ x0: 500, y0: pageHeight() - 5, x1: 520, y1: pageHeight() + 1 }, 284, scale)).toBe(false);
  });

  it('takes nothing empty or at no scale', () => {
    expect(clearOfWords({ x0: 1010, y0: 300, x1: 1010, y1: 320 }, 284, scale)).toBe(false);
    expect(clearOfWords({ x0: 1005, y0: 300, x1: 1010, y1: 320 }, 284, 0)).toBe(false);
  });
});

describe('a mark in the margin (marginMark), on every line of every page of both prints, at every phone’s size', () => {
  it.each(EDITIONS)('%s: beside its line, inside the page, clear of every word; on the start side unless it is too narrow', (edition) => {
    __setMushafEditionForTests(edition);
    const sides = { start: 0, end: 0 };
    for (const scale of SCALES) {
      for (let page = 1; page <= 604; page++) {
        const all = lines(page, edition);
        expect(all.length).toBeGreaterThan(0);
        for (const line of all) {
          const mark = marginMark(page, line, scale, { edition });
          if (!mark) throw new Error(`no room for a mark beside page ${page}'s line at y ${line.y0} (${edition}, ${scale.toFixed(3)} pt a unit)`);
          if (!clearOfWords(mark, page, scale, edition)) throw new Error(`page ${page}'s mark at y ${line.y0} covers a word or leaves the page (${edition})`);
          // Beside its own line, and on the screen: the page always fits it (lib/pageFit), so points within the page are on it.
          expect(mark.y0).toBeGreaterThanOrEqual(line.y0);
          expect(mark.y1).toBeLessThanOrEqual(line.y1);
          expect(mark.x0 * scale).toBeGreaterThanOrEqual(EDGE_GAP_PT - 1e-6);
          expect(mark.x1 * scale).toBeLessThanOrEqual(BOUNDS_WIDTH * scale - EDGE_GAP_PT + 1e-6);
          expect((mark.x1 - mark.x0) * scale).toBeGreaterThanOrEqual(MARK_MIN_PT - 1e-6);
          sides[mark.x0 > BOUNDS_WIDTH / 2 ? 'start' : 'end'] += 1;
        }
      }
    }
    // Both of the page's edges are taken somewhere (the narrowest margins, at the smallest size).
    expect(sides.start).toBeGreaterThan(sides.end);
    if (edition === 'madani1441') expect(sides.end).toBeGreaterThan(0);
  });

  it('the first and last lines of a page keep inside it (page 284, both prints, an SE and a Pro Max)', () => {
    for (const edition of EDITIONS) {
      __setMushafEditionForTests(edition);
      const all = lines(284, edition);
      for (const scale of [375 / 1024, 440 / 1024]) {
        for (const line of [all[0], all[all.length - 1]]) {
          const mark = marginMark(284, line, scale, { edition })!;
          expect(mark.y0).toBeGreaterThan(0);
          expect(mark.y1).toBeLessThan(pageHeight(edition));
          expect(clearOfWords(mark, 284, scale, edition)).toBe(true);
        }
      }
    }
  });
});

describe('"You stopped here"', () => {
  it('Majd’s page: Al-Isra 19 starts at the far end of page 284’s second line; the mark is in the start margin beside that line', () => {
    const scale = 393 / 1024;
    const rects = ayahRects(284, 17, 19);
    const mark = stoppedHereMark(284, rects, scale)!;
    expect(mark.x0).toBeGreaterThan(Math.max(...wordRects(284).map((r) => r.x1)));
    expect(mark.y0).toBeGreaterThan(rects[0].y0);
    expect(mark.y1).toBeLessThan(rects[0].y1);
    expect(clearOfWords(mark, 284, scale)).toBe(true);
  });
});

/**
 * Everything drawn in a page's frame, by what it is. A new file that draws on a page (it reads a page's geometry and places by its
 * scale) fails this until it is listed: a mark, label or badge goes through lib/pageRoom; a word's own colour (a highlight, a
 * wash, a veil, a cover) is drawn on its word by design.
 */
const ON_PAGES: Record<string, 'placed by pageRoom' | 'the words’ own colour' | 'a card’s cut of a line' | 'hands slots to the pager'> = {
  'src/components/memorizing/StoppedHere.tsx': 'placed by pageRoom',
  'src/components/activity/MemorizedPageArt.tsx': 'placed by pageRoom',
  'src/components/activity/MemorizationPageOn.tsx': 'placed by pageRoom',
  'src/components/memorizing/surahHero/HeroPage.tsx': 'placed by pageRoom',
  'src/components/MushafPager.tsx': 'the words’ own colour',
  'src/components/recite/HiddenPageOverlay.tsx': 'the words’ own colour',
  'src/components/reciteLive/HiddenInkLayer.tsx': 'the words’ own colour',
  'src/components/reciteLive/LivePageLayers.tsx': 'the words’ own colour',
  'src/components/reciteLive/Wash.tsx': 'the words’ own colour',
  // A new mistake's bloom (RECITE-42): its wash's shape, grown out from the word and gone.
  'src/components/reciteLive/MarkBloom.tsx': 'the words’ own colour',
  'src/components/reciteMemory/RememberedLayers.tsx': 'the words’ own colour',
  'src/components/reciteLive/PageLineStrip.tsx': 'a card’s cut of a line',
  'src/components/activity/MemorizedPagePicker.tsx': 'hands slots to the pager',
  'src/components/memorizing/surahHero/SurahHero.tsx': 'hands slots to the pager',
  'src/components/reciteLive/useReciteLayer.tsx': 'hands slots to the pager',
  'src/screens/read/QuranReaderScreen.tsx': 'hands slots to the pager',
};

describe('what draws on a page', () => {
  const root = path.resolve(__dirname, '../../..');
  const geometry = /from '[^']*lib\/(ayahBounds|reciteLive\/geometry|recite\/hiddenPage|pageRoom|memorizing\/surahHero|memorizing\/pageOn)'/;
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === '__tests__' || e.name === '__perf__' ? [] : walk(p);
      return e.name.endsWith('.tsx') ? [p] : [];
    });
  const drawing = [...walk(path.join(root, 'src/components')), ...walk(path.join(root, 'src/screens'))]
    .filter((p) => {
      const src = fs.readFileSync(p, 'utf8');
      return geometry.test(src) && /\b(scale|zoom)\b/.test(src);
    })
    .map((p) => path.relative(root, p).split(path.sep).join('/'))
    .sort();

  it('every file that draws in a page’s frame is listed with what it draws', () => {
    const unknown = drawing.filter((f) => !(f in ON_PAGES));
    expect(unknown).toEqual([]);
  });

  it('marks, labels and badges on a page are placed by lib/pageRoom', () => {
    for (const [file, what] of Object.entries(ON_PAGES)) {
      if (what !== 'placed by pageRoom') continue;
      expect([file, /from '[^']*lib\/pageRoom'/.test(fs.readFileSync(path.join(root, file), 'utf8'))]).toEqual([file, true]);
    }
  });
});
