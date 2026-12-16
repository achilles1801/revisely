// One line of a page in its own ink (RECITE-37, pure): a mark's card shows the line its word is on, enlarged, from the
// page's own image, and the pieces of the lines above and below that reach into it must not show.
//
// The page's data already says whose ink is whose where straight edges can't (lib/recite/hiddenInk, made for the hidden
// page): a word's patches are its ink past its own box, and its notches its ink under another's cover. So a line's ink is
// what is in its rows, and its own words' patches and notches outside them; and what isn't its ink there is the other
// lines' words' patches, with the few pieces those miss where two lines share rows (src/data/lineInk.json). The covers below
// hide the rest. scripts/check-page-line.py writes that file and holds them to the page images: every line of all 604 pages,
// in the three sets.

import type { Rect } from '../ayahBounds';
import { hiddenInk, rectMinus } from './hiddenInk';
import { pageLines } from './pageLines';
import type { QuranWords } from './quranWords';

type LineInkFile = Record<string, number[]>;
let file: LineInkFile | null = null;

/** The pieces of other lines' ink in line `line`'s rows that the words' patches don't hold (read on first use). */
function pieces(page: number, line: number): Rect[] {
  if (!file) file = require('../../data/lineInk.json') as LineInkFile;
  const flat = file[String(page)] ?? [];
  const out: Rect[] = [];
  for (let i = 0; i + 5 <= flat.length; i += 5) {
    if (flat[i] === line) out.push({ x0: flat[i + 1], y0: flat[i + 2], x1: flat[i + 3], y1: flat[i + 4] });
  }
  return out;
}

/** The part of `a` inside `b`, or null. */
function within(a: Rect, b: Rect): Rect | null {
  const r = { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) };
  return r.x1 > r.x0 && r.y1 > r.y0 ? r : null;
}

/**
 * What hides every ink but line `line`'s in `window` (bounds space): over and under its rows, less its own words' ink
 * there, and over the pieces of other lines' words that reach into its rows.
 */
export function lineCovers(words: QuranWords, page: number, line: number, window: Rect): Rect[] {
  const l = pageLines(page).find((x) => x.line === line);
  if (!l) return [];
  const band: Rect = { x0: window.x0, x1: window.x1, y0: l.coverTop, y1: l.coverBottom };
  let covers: Rect[] = [];
  if (band.y0 > window.y0) covers.push({ ...window, y1: band.y0 });
  if (band.y1 < window.y1) covers.push({ ...window, y0: band.y1 });
  const [first] = words.pageRange(page);
  const foreign: Rect[] = [];
  for (const { w, kind, rect } of hiddenInk(page, first)) {
    if (words.lineOf(w) === line) covers = covers.flatMap((c) => rectMinus(c, rect));
    else if (kind === 'patch') foreign.push(rect);
  }
  for (const rect of [...foreign, ...pieces(page, line)]) {
    const part = within(rect, band);
    if (part) covers.push(part);
  }
  return covers;
}
