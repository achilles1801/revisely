// The score pill: its figure and colour (pure).
//
// Two ways to count are on the table (a product choice for Majd, Nov 13 2026):
// - the checker's: 1 − mistakes ÷ words reached (the model session's rule, sent in `score`);
// - by the page, as Tarteel does: 1 − mistakes ÷ the words on the pages reached. One mistake on page 379's 134 words
//   is 99.2%, where words reached gives 85.7% for one mistake seven words in.
// Both go through the same figure and colour.

import type { QuranWords } from '../recite/quranWords';
import { t } from '../../i18n';
import { formatNumber, formatPercentage } from '../../i18n/format';

/** good: at most a mistake a page. warn: two or three. bad: more. */
/** `ink`: a count of mistakes, never coloured like one (RECITE-47: the bar with Takes by their mistakes on). */
export type ScoreLevel = 'good' | 'warn' | 'bad' | 'ink';

/** The colour for an accuracy (0–1). Set for the page count: 1 mistake on 120–150 words is good, 4 is bad. */
export function scoreLevel(accuracy: number): ScoreLevel {
  if (accuracy >= 0.99) return 'good';
  if (accuracy >= 0.975) return 'warn';
  return 'bad';
}

/**
 * "100%", "99.2%" («٩٩٫٢٪»): one decimal under 100, rounded down, so a take with a mistake never reads 100%. In the app's
 * digits: Activity's Recitation row read «انخفضت من 98.8%» in Arabic (Nov 29 2026).
 */
export function formatAccuracy(accuracy: number): string {
  const a = Math.min(1, Math.max(0, accuracy));
  if (a >= 1) return formatPercentage(100);
  // (a little slack, so 0.985 isn't 984.999… tenths)
  const tenths = Math.floor(a * 1000 + 1e-6);
  return formatPercentage(Math.min(999, tenths) / 10, 1);
}

/** The words on the mushaf pages from `first`'s page to `last`'s. */
export function wordsOnPagesReached(words: QuranWords, first: number, last: number): number {
  const a = words.pageOf(Math.min(first, last));
  const b = words.pageOf(Math.max(first, last));
  return words.pageRange(b)[1] - words.pageRange(a)[0];
}

/** By the page: 1 − mistakes ÷ the words on the pages reached. */
export function pageAccuracy(words: QuranWords, mistakes: number, first: number, last: number): number {
  const n = wordsOnPagesReached(words, first, last);
  return n > 0 ? Math.max(0, 1 - mistakes / n) : 1;
}

/** The pages a take reached: whole pages, from its first word's page to its last's (as the score counts them). */
export function pagesReached(words: QuranWords, first: number, last: number): number {
  return Math.abs(words.pageOf(last) - words.pageOf(first)) + 1;
}

/** Words on an average page of the 1405 print (77,429 over 604), for a take's pages before the word data has loaded. */
export const AVG_PAGE_WORDS = 128;
/** The least a take counts as: a line of a page. Fewer words with a slip would read as dozens of mistakes a page. */
export const MIN_TAKE_PAGES = 1 / 15;

/**
 * A take's pages as people say them: each page it reached by the share of its words it recited, a line at least. What every
 * "mistakes a page" divides by (RECITE-24, ACT-44): a take's summary, Recitation's page and Revo.
 */
export function takePages(t: { from: number; to: number }, words: QuranWords | null): number {
  const from = Math.min(t.from, t.to);
  const to = Math.max(t.from, t.to);
  let pages = 0;
  if (!words) pages = (to - from + 1) / AVG_PAGE_WORDS;
  else {
    for (let p = words.pageOf(from); p <= words.pageOf(to); p++) {
      const [a, b] = words.pageRange(p);
      const n = Math.min(b, to + 1) - Math.max(a, from);
      if (n > 0 && b > a) pages += n / (b - a);
    }
  }
  return Math.max(MIN_TAKE_PAGES, pages);
}

/** A take that touches this many pages or more also says its mistakes per page (RECITE-24): a % alone hides how many there were. */
export const PER_PAGE_FROM = 2;

/**
 * "2 a page" (one decimal) for a take that touches PER_PAGE_FROM pages or more, by the pages it recited; else null. Null
 * too under a page recited: a few words across a page turn with one slip would read "15 a page".
 */
export function perPageLabel(mistakes: number, take: { from: number; to: number }, words: QuranWords): string | null {
  if (pagesReached(words, take.from, take.to) < PER_PAGE_FROM) return null;
  const pages = takePages(take, words);
  if (pages < 1) return null;
  const rate = Math.max(0, mistakes) / pages;
  return t('reciteLive.perPage', { n: formatNumber(Math.round(rate * 10) / 10, { maximumFractionDigits: 1 }) });
}

/** "No mistakes", "1 mistake", "3 mistakes". */
export function mistakesLabel(n: number): string {
  if (n <= 0) return t('reciteLive.noMistakes');
  return t('reciteLive.mistakes', { count: n });
}
