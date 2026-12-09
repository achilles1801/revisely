// A mistake marked during a take on a page that isn't on screen (RECITE-43, Revisely Dev). A mark comes about 3 s after
// its word (the Scoreboard, Dec 9 2026: 2.8–3.5 s), and the page turns as soon as its last ayah is said (RECITE-30), so a
// slip in a page's last words is marked on the page just left: its sound plays (RECITE-15) and nothing on screen shows
// it. Ayah endings are where memorizers slip most (Majd, Nov 14 2026: "forgetting which word, especially near the end of
// an ayah"), and a page always ends on one. The bar says so in its line, and a tap opens the mark's card. Pure.

import type { QuranWords } from '../recite/quranWords';
import { isMistake, type Mark } from './contract';

/** How long the bar's line says so after the latest such mark (as long as the amber line holds it, RECITE-31). */
export const OFF_PAGE_NOTE_MS = 6000;

type Pages = Pick<QuranWords, 'pageOf'>;

/**
 * The marks of `marks` not yet in `seen` that are mistakes (those that sound, RECITE-15) on a page other than `shown`, in
 * the order given. Every mark's id goes into `seen`, so a mark sent again (a resume) or seen on screen first never counts.
 */
export function offPageArrivals(seen: Set<string>, marks: Iterable<Mark>, shown: number, words: Pages): string[] {
  const out: string[] = [];
  for (const m of marks) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    if (isMistake(m) && words.pageOf(m.w) !== shown) out.push(m.id);
  }
  return out;
}

/**
 * What the bar says of `ids` (the arrivals, oldest first): the newest still a mistake and still off screen, and how many
 * of them are on its page. A mark taken off (Not a mistake), corrected straight away (RECITE-33), or brought on screen
 * (its page turned to) no longer counts; none left, nothing to say.
 */
export function offPageLine(
  ids: readonly string[],
  marks: Readonly<Record<string, Mark>>,
  shown: number,
  words: Pages,
): { mark: Mark; page: number; count: number } | null {
  const left = ids.map((id) => marks[id]).filter((m): m is Mark => m != null && isMistake(m) && words.pageOf(m.w) !== shown);
  const mark = left[left.length - 1];
  if (!mark) return null;
  const page = words.pageOf(mark.w);
  return { mark, page, count: left.filter((m) => words.pageOf(m.w) === page).length };
}
