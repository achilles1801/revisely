// Where something may be drawn over a mushaf page (READ-6; Majd, Dec 7 2026: "found another bug on the mushaf where the text
// gets cut off -- please ensure this can never happen anywhere again": "You stopped here" ran off the screen's edge over
// وَمَنْ أَرَادَ on page 284). Two lines it never crosses: the page's edges (the page always fits the screen, lib/pageFit, so
// inside the page is on the screen) and any line of words. A word's own colour (a highlight, a wash, Recite's band, box,
// covers and veils) is the word's, not drawn over it; a mark, a label or a badge on a page is placed here, and checked by
// `clearOfWords`.
//
// Lines sit 3–9 pt apart and the side margins are 4–20 pt (the narrowest, page 37 of the 1441 print, ~13 units a side), so
// nothing with words in it fits on a page: a mark is a thin bar in the margin beside its line.
//
// Bounds space: a page is 1024 wide (lib/ayahBounds), one rectangle per verse per line, the line's full height.

import { boundsFile, BOUNDS_WIDTH, pageAspect, type Rect } from './ayahBounds';
import { getMushafEdition, type MushafEditionId } from './mushafEdition';

/** Points kept between anything on a page and a word, and the page's edge. */
export const WORD_GAP_PT = 1;
export const EDGE_GAP_PT = 0.5;
/** A margin mark's width in points: as wide as it can be up to MARK_MAX_PT, and never thinner than MARK_MIN_PT. */
export const MARK_MAX_PT = 3;
export const MARK_MIN_PT = 1;
/** Rounding: a mark that fills its room exactly still fits. */
const EPS = 1e-6;
/** A margin mark's height, of its line's. */
const MARK_OF_LINE = 0.7;

/** Every line of words on a page, a rectangle per verse per line (bounds space). */
export function wordRects(page: number, edition: MushafEditionId = getMushafEdition()): Rect[] {
  const d = boundsFile(edition)[String(page)] ?? [];
  const out: Rect[] = [];
  for (let i = 0; i < d.length; i += 6) out.push({ x0: d[i + 2], y0: d[i + 3], x1: d[i + 4], y1: d[i + 5] });
  return out;
}

/** A page's height in bounds space. */
export const pageHeight = (edition: MushafEditionId = getMushafEdition()): number => BOUNDS_WIDTH / pageAspect(edition);

const meets = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * The rule: `box` (bounds space) lies inside the page, EDGE_GAP_PT from its edges, and WORD_GAP_PT clear of every word on it,
 * at `scale` points a unit (the page as drawn). Anything drawn over a page that is not a word's own colour keeps it.
 */
export function clearOfWords(box: Rect, page: number, scale: number, edition: MushafEditionId = getMushafEdition()): boolean {
  if (!(scale > 0) || !(box.x1 > box.x0) || !(box.y1 > box.y0)) return false;
  const edge = EDGE_GAP_PT / scale;
  if (box.x0 < edge - EPS || box.y0 < edge - EPS || box.x1 > BOUNDS_WIDTH - edge + EPS || box.y1 > pageHeight(edition) - edge + EPS) return false;
  const gap = WORD_GAP_PT / scale - EPS;
  const around = { x0: box.x0 - gap, y0: box.y0 - gap, x1: box.x1 + gap, y1: box.y1 + gap };
  return !wordRects(page, edition).some((r) => meets(around, r));
}

/**
 * A mark beside a line, in the page's margin (bounds space): on the line's start (the right, where a mushaf's line begins)
 * when the margin holds one, else on its end; null when neither does (no page of either print at any phone's size). Its
 * side of the text is the page's, so marks beside several lines stand in one column. It spans `ofLine` of the line's height
 * (most of it), so only that line's words are beside it; `width`: its widest, in points.
 */
export function marginMark(
  page: number,
  line: Pick<Rect, 'y0' | 'y1'>,
  scale: number,
  { width: widestPt = MARK_MAX_PT, ofLine = MARK_OF_LINE, edition = getMushafEdition() }: { width?: number; ofLine?: number; edition?: MushafEditionId } = {},
): Rect | null {
  if (!(scale > 0)) return null;
  const words = wordRects(page, edition);
  if (words.length === 0) return null;
  const half = ((line.y1 - line.y0) * ofLine) / 2;
  const mid = (line.y0 + line.y1) / 2;
  const y0 = mid - half;
  const y1 = mid + half;
  const gap = WORD_GAP_PT / scale;
  const edge = EDGE_GAP_PT / scale;
  const right = Math.max(...words.map((r) => r.x1));
  const left = Math.min(...words.map((r) => r.x0));
  const widest = Math.max(MARK_MIN_PT, widestPt) / scale;
  const thinnest = Math.min(MARK_MIN_PT, widestPt) / scale;
  const sides: { from: number; room: number; start: boolean }[] = [
    { from: right + gap, room: BOUNDS_WIDTH - edge - (right + gap), start: true },
    { from: left - gap, room: left - gap - edge, start: false },
  ];
  for (const { from, room, start } of sides) {
    const width = Math.min(widest, room);
    if (width < thinnest) continue;
    // Near its words, not out on a wide margin's ornament: centred in the first three widths of the room.
    const inset = Math.max(0, (Math.min(room, widest * 3) - width) / 2);
    const x0 = start ? from + inset : from - inset - width;
    const mark = { x0, y0, x1: x0 + width, y1 };
    if (clearOfWords(mark, page, scale, edition)) return mark;
  }
  return null;
}
