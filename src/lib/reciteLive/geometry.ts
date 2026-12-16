// Where the live check draws on a page (pure), in bounds space (1024 wide, as ayahBounds): MushafPager scales by the
// page's size. Only the 1405 print has word boxes (MushafEdition.reciteData), as for hidden recite mode.
//
// A word's box takes its x from the word data (src/data/quranWords.dat: its ink in the page images, with room beside
// it, fitted by scripts/check-word-boxes.py) and its y from the page's line band (src/data/pageLines.json): the word
// data fits pages 1 and 2 a few units off develop's verse boxes, and the line bands were moved onto them
// (scripts/build-page-lines.ts).

import { ayahRects, Rect } from '../ayahBounds';
import { pageLines } from '../recite/pageLines';
import type { QuranWords } from '../recite/quranWords';
import type { Mark } from './contract';

/** A word's box on its page, the full height of its line. */
export function wordBox(words: QuranWords, w: number): Rect {
  const r = words.rect(w);
  const line = pageLines(words.pageOf(w)).find((l) => l.line === words.lineOf(w));
  return line ? { x0: r.x0, x1: r.x1, y0: line.y0, y1: line.y1 } : r;
}

/** A rect grown by `dx` each side and `dy` above and below. */
export function grow(r: Rect, dx: number, dy: number): Rect {
  return { x0: r.x0 - dx, x1: r.x1 + dx, y0: r.y0 - dy, y1: r.y1 + dy };
}

/** The box that follows the reciter: the word, a little wider and taller. */
export const cursorBox = (words: QuranWords, w: number): Rect => grow(wordBox(words, w), 5, 3);

/** The current ayah's band: its verse boxes (each line it covers, its end marker included), with room around. */
export function ayahBand(page: number, sura: number, ayah: number): Rect[] {
  return ayahRects(page, sura, ayah).map((r) => grow(r, 6, 6));
}

/** The ayah's band on the line of word `w` only (null off its page): where the reciter is, never the lines to come. */
export function currentLineBand(words: QuranWords, page: number, w: number): Rect | null {
  if (words.pageOf(w) !== page) return null;
  const r = words.ref(w);
  const box = wordBox(words, w);
  const mid = (box.y0 + box.y1) / 2;
  return ayahBand(page, r.sura, r.ayah).find((b) => b.y0 <= mid && b.y1 >= mid) ?? null;
}

/**
 * Where a mark is drawn: its word's box. An added word has no text on the page, so it is the word it came after (its
 * `w`), and the card says "Extra word" (Majd, Nov 15 2026: highlights only, no + in the gap).
 */
export function markBox(words: QuranWords, mark: Mark): Rect {
  return wordBox(words, mark.w);
}

/** The hidden view's red cover on a word something else is being said in place of (`off`): as a mark's highlight. */
export const offBox = (words: QuranWords, w: number): Rect => grow(wordBox(words, w), 4, 1);

/** A mark's highlight behind the page's ink: its word's box, a little wider (the cursor's box is wider still). */
export const markHighlight = (words: QuranWords, mark: Mark): Rect => grow(markBox(words, mark), 4, 1);

/** The mark under a point on a page (bounds space), if any: the nearest whose word's box (with some slop) holds it. */
export function markAt(words: QuranWords, marks: Mark[], x: number, y: number, slop = 14): Mark | null {
  let best: { mark: Mark; d: number } | null = null;
  for (const mark of marks) {
    const box = markBox(words, mark);
    const b = grow(box, slop, slop / 2);
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
    const d = Math.abs(x - (box.x0 + box.x1) / 2);
    if (!best || d < best.d) best = { mark, d };
  }
  return best?.mark ?? null;
}

/**
 * The word under a point on a page (bounds space) among words `from` to `to` (inclusive), if any: the one whose box holds
 * it, else the nearest within a little slop. "Missed one here" (RECITE-39) asks of the word tapped.
 */
export function wordAt(words: QuranWords, page: number, x: number, y: number, from: number, to: number, slop = 6): number | null {
  const [p0, p1] = words.pageRange(page);
  let best: { w: number; d: number } | null = null;
  for (let w = Math.max(p0, from); w < p1 && w <= to; w++) {
    const box = wordBox(words, w);
    const b = grow(box, slop, 0);
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
    const d = x >= box.x0 && x <= box.x1 ? 0 : Math.min(Math.abs(x - box.x0), Math.abs(x - box.x1));
    if (!best || d < best.d) best = { w, d };
  }
  return best?.w ?? null;
}
