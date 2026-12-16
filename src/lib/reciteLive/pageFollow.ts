// Which way the page goes for the reciter's place during a live take (RECITE-48; pure). The live hook
// (components/reciteLive/useLiveRecitation) keeps the time.

import type { QuranWords } from '../recite/quranWords';

/**
 * How long the reciter's place holds on an earlier page before the page turns back to it (RECITE-48): as long as the
 * wait on a page's last word (RECITE-30, LAST_WORD_WAIT_MS).
 */
export const BACK_HOLD_MS = 1500;

/**
 * What the reciter's place asks of the page shown:
 * - `here`: it is on that page;
 * - `forward`: a later page, shown at once;
 * - `now`: an earlier page where the place had no page before (first found, or found after a page turned by hand), at once;
 * - `back`: an earlier page, once the place has held there BACK_HOLD_MS. A step back over a page's edge is mostly the
 *   checker's own and gone again within a second (Follow-along, Dec 9 2026: on real long recitation 29 of 52 false turns
 *   back were steps of 1-3 words, and 30 came back within 1 s), so the page flicked back and forward;
 * - `stay`: the last word of the page before the one shown, which shows its next page there anyway (RECITE-30).
 */
export type CursorTurn = 'here' | 'forward' | 'now' | 'back' | 'stay';

export function cursorTurn(
  words: Pick<QuranWords, 'pageOf' | 'pageRange'>,
  shown: number,
  w: number,
  hadPage: boolean,
  nextOf: (page: number) => number | null,
): CursorTurn {
  const page = words.pageOf(w);
  if (page === shown) return 'here';
  if (page > shown) return 'forward';
  if (!hadPage) return 'now';
  if (w === words.pageRange(page)[1] - 1 && nextOf(page) === shown) return 'stay';
  return 'back';
}
