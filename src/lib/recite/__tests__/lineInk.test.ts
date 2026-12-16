// [RECITE-37] The line a mark's card shows is its own ink and no other's. scripts/check-page-line.py holds that to the page
// images, every line of the 604 pages in the three sets (Nov 30 2026: 8,820 lines, none of another's ink shows, none of
// their own is covered). This holds the app's half: what its covers take and leave.
import fs from 'fs';
import path from 'path';
import type { Rect } from '../../ayahBounds';
import { hiddenInk } from '../hiddenInk';
import { lineCovers } from '../lineInk';
import { pageLines } from '../pageLines';
import { quranWords } from '../__fixtures__/quranWords';

const words = quranWords();
/** As the script's window: the rows a card can show, past the page's sides. */
const windowOf = (l: { y0: number; y1: number }): Rect => ({ x0: -100, x1: 1124, y0: (l.y0 + l.y1) / 2 - 62, y1: (l.y0 + l.y1) / 2 + 62 });
const inside = (c: Rect, x: number, y: number) => c.x0 <= x && x <= c.x1 && c.y0 <= y && y <= c.y1;

describe('[RECITE-37] one line of a page', () => {
  it('leaves every word of the line open, and covers what is over and under it, on all 604 pages', () => {
    const bad: string[] = [];
    let lines = 0;
    for (let page = 1; page <= 604; page++) {
      const [from, to] = words.pageRange(page);
      for (const l of pageLines(page)) {
        lines++;
        const win = windowOf(l);
        const covers = lineCovers(words, page, l.line, win);
        // Nothing wide lies across the line's rows: only the small pieces of other lines that reach into them.
        for (const c of covers) {
          const deep = Math.min(c.y1, l.coverBottom) - Math.max(c.y0, l.coverTop);
          if (deep > 0.01 && c.x1 - c.x0 > 60) bad.push(`page ${page} line ${l.line}: a cover ${c.x1 - c.x0} wide in its rows`);
        }
        for (let w = from; w < to; w++) {
          if (words.lineOf(w) !== l.line) continue;
          const r = words.rect(w);
          const taken = covers.filter((c) => inside(c, (r.x0 + r.x1) / 2, (l.y0 + l.y1) / 2));
          if (taken.length) bad.push(`page ${page} word ${w} is covered in its middle`);
        }
        // Over and under the line's rows: covered, but for its own words' ink there.
        const own = hiddenInk(page, from).filter((r) => words.lineOf(r.w) === l.line).map((r) => r.rect);
        for (const y of [win.y0 + 0.5, l.coverTop - 0.5, l.coverBottom + 0.5, win.y1 - 0.5]) {
          if (y >= l.coverTop && y <= l.coverBottom) continue;
          for (let x = 10; x < 1024; x += 37) {
            if (!covers.some((c) => inside(c, x, y)) && !own.some((r) => inside(r, x, y))) bad.push(`page ${page} line ${l.line}: open at ${x}, ${y}`);
          }
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(lines).toBe(8820);
  });

  it('page 321: the foot of a word on line 13, 33 units of it in line 14’s rows, is covered there and not on its own line', () => {
    const l14 = pageLines(321).find((l) => l.line === 14)!;
    const l13 = pageLines(321).find((l) => l.line === 13)!;
    const at = { x: 278, y: 1407.8 };
    expect(lineCovers(words, 321, 14, windowOf(l14)).some((c) => inside(c, at.x, at.y))).toBe(true);
    expect(lineCovers(words, 321, 13, windowOf(l13)).some((c) => inside(c, at.x, at.y))).toBe(false);
  });

  it('has no line off the page', () => {
    expect(lineCovers(words, 297, 99, { x0: 0, x1: 1024, y0: 0, y1: 100 })).toEqual([]);
  });

  // For scripts/check-page-line.py --js-plans: its copy of the covers is the app's.
  (process.env.LINE_PLAN_OUT ? it : it.skip)('export', () => {
    const out: Record<string, Record<string, number[][]>> = {};
    for (let page = 1; page <= 604; page++) {
      out[page] = {};
      for (const l of pageLines(page)) out[page][l.line] = lineCovers(words, page, l.line, windowOf(l)).map((c) => [c.x0, c.y0, c.x1, c.y1]);
    }
    fs.writeFileSync(path.resolve(process.env.LINE_PLAN_OUT as string), JSON.stringify(out));
  });
});
