/**
 * Answers written ahead (scripts/tafsir/answers-batch.js): the mushaf's first starter for every page, in Storage at
 * `tafsir/answers/v1/p<page>.json`. Served only for that question about a whole Madani 1405 page, as the batch asked it.
 */
import type { QuranScope } from '../types';
import { AYAH_COUNTS, PAGE_STARTS, pageOfKey } from './ayat';
import type { TafsirBook } from './books';
import type { TafsirPage } from './pages';
import { buildTafsirRequest } from './request';
import { placeOf, spanOf } from './scope';
import { selectPieces } from './select';

/**
 * Whether an answer written ahead is ever served. Off (Majd, Nov 30 2026: "ur pick is fine", to dropping them), so Revo
 * answers live: the quotes under them are often not what was cited (fixed for new answers only), and of the ones redone
 * from each book alone, never uploaded, 3 of the 10 read against their passages had a mistake.
 * The files stay where they are, in the repository and in Storage. Serving them again is this one line (and REVO-45's words).
 */
export const READY_ANSWERS: boolean = false;

/** The mushaf's first starter (src/i18n/en/revo.ts revo.tafsir.startPage1), word for word. */
export const AHEAD_QUESTION = 'What’s happening here?';

/** The page when the scope is exactly one Madani 1405 page, else null (a 1441 page that differs, an ayah). */
export function aheadPageOf(s: QuranScope): number | null {
  const start = s.from[0] * 1000 + s.from[1];
  const last = s.to[0] * 1000 + s.to[1];
  const page = pageOfKey(start);
  if (PAGE_STARTS[page - 1] !== start) return null;
  return last === lastAyahOfPage(page) ? page : null;
}

/** The page's last ayah: the one before the next page's first (the end of the surah before, when that starts one). */
export function lastAyahOfPage(page: number): number {
  if (page >= 604) return 114006;
  const next = PAGE_STARTS[page];
  if (next % 1000 !== 1) return next - 1;
  const surah = Math.floor(next / 1000) - 1;
  return surah * 1000 + AYAH_COUNTS[surah - 1];
}

/** A page's scope, its first ayah to its last: what the app sends when the whole page is asked about. */
export function aheadScopeOf(page: number): QuranScope {
  const [first, last] = [PAGE_STARTS[page - 1], lastAyahOfPage(page)];
  return { from: [Math.floor(first / 1000), first % 1000], to: [Math.floor(last / 1000), last % 1000] };
}

/**
 * The request an answer written ahead is made with: the one revoAsk sends for the page. The batch script built its own
 * until Nov 29 2026, and on the 55 pages that end a surah told the model "to surah 2, ayah 0".
 */
export function aheadRequestOf(file: TafsirPage, books?: readonly TafsirBook[]): ReturnType<typeof buildTafsirRequest> {
  const scope = aheadScopeOf(file.page);
  return buildTafsirRequest({ question: AHEAD_QUESTION, place: placeOf(scope), books: selectPieces([file], spanOf(scope), AHEAD_QUESTION, true, books) });
}
