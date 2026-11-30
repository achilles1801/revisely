// How wide a line of chrome text is drawn in Arabic, in points: runs of Arabic letters as the system font shapes them
// (jest/sfArabic.json, from scripts/measure-sf-arabic.swift), everything else character by character, as jest/textWidth does
// for English. A run or a character it hasn't measured throws: there is no guessing at Arabic (textWidth counts each letter
// as an "M", so it says nothing). What is measured is every word an Activity row can write (jest/rowVocabulary); after a string
// of theirs changes, on a Mac: MEASURE_ARABIC=1 npx jest rowValuesFit

import type { ChromeStyle } from './textWidth';

const WIDTHS: Record<string, Record<string, number>> = require('./sfArabic.json');

/** Arabic letters and their marks (not the digits, the percent sign or the punctuation, which join nothing). */
const LETTERS = /[ؠ-ٟٮ-ۓەۺ-ۿ]+/g;
/** Marks that set the direction and draw nothing. */
const UNSEEN = /[‎‏⁦-⁩]/g;

/** A text's pieces as they are measured: runs of letters, and each other character. */
export function arabicPieces(text: string): string[] {
  const out: string[] = [];
  let at = 0;
  const seen = text.replace(UNSEEN, '');
  for (const m of seen.matchAll(LETTERS)) {
    out.push(...seen.slice(at, m.index));
    out.push(m[0]);
    at = m.index + m[0].length;
  }
  out.push(...seen.slice(at));
  return out;
}

export function arabicWidth(text: string, style: ChromeStyle, scale = 1): number {
  const table = WIDTHS[style];
  let width = 0;
  for (const piece of arabicPieces(text)) {
    if (table[piece] === undefined) throw new Error(`"${piece}" isn't measured: on a Mac, MEASURE_ARABIC=1 npx jest rowValuesFit`);
    width += table[piece];
  }
  return width * scale;
}
