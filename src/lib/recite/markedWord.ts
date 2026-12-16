// A word of the Qur'an with the pause marks (waqf signs) the mushaf prints after it. The word data (quranWords.dat) keeps none:
// they are src/data/quranWaqf.json's, the one list (reciteLive/phrase), from the text the verse sheet shows.

import { pauseMarksAfter } from '../reciteLive/phrase';
import type { QuranWords } from './quranWords';

/** Between a word and its mark where it is drawn: a line never begins with a mark (home/feed/AyahArabic's heldMarks). */
const HELD = ' ';

/**
 * Word `w` with its marks, each after `space`: held to it to be drawn, an ordinary space in what is copied, as the verse
 * sheet's text and the reader's Copy have it. 36:52 has a word with two; 18:1's last word has its sign in it already, and it
 * isn't written twice.
 */
export function markedWord(words: Pick<QuranWords, 'uthmani'>, w: number, space: ' ' | typeof HELD = HELD): string {
  const word = words.uthmani(w);
  return word + pauseMarksAfter(w).filter((mark) => !word.endsWith(mark)).map((mark) => space + mark).join('');
}
