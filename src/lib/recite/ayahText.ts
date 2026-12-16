// An ayah of the Qur'an as the app writes it whole (WORD-5): its own words (quranWords.dat, every one checked against a second
// text, WORD-1), each with the pause marks the mushaf prints after it, and the mushaf's two signs: ۞ before the first word of an
// ayah that begins a quarter (src/data/quranWaqf.json's list, as the pause marks') and ۩ after a sajdah ayah's last.
// The one place the verse sheet's Arabic and the reader's Copy and Share come from: on the phone, whatever the connection.

import { quarterBegins } from '../reciteLive/phrase';
import type { VerseKey } from '../verses';
import { markedWord } from './markedWord';
import type { QuranWords } from './quranWords';

/**
 * The fifteen ayat the mushaf prints the sajdah's sign after: each seen on its page's image, after the ayah's last word and
 * before its number (Nov 30 2026; 38:24's begins the page's twelfth line). Tanzil's text has the same fifteen, and no other.
 */
export const SAJDAHS: readonly VerseKey[] = [
  { sura: 7, ayah: 206 },
  { sura: 13, ayah: 15 },
  { sura: 16, ayah: 50 },
  { sura: 17, ayah: 109 },
  { sura: 19, ayah: 58 },
  { sura: 22, ayah: 18 },
  { sura: 22, ayah: 77 },
  { sura: 25, ayah: 60 },
  { sura: 27, ayah: 26 },
  { sura: 32, ayah: 15 },
  { sura: 38, ayah: 24 },
  { sura: 41, ayah: 38 },
  { sura: 53, ayah: 62 },
  { sura: 84, ayah: 21 },
  { sura: 96, ayah: 19 },
];

const QUARTER = '۞';
const SAJDAH = '۩';

/** The ayah's text: ordinary spaces only, as Copy and Share give it. What draws it holds each mark to its word (heldMarks). */
export function ayahText(words: Pick<QuranWords, 'uthmani' | 'verseRange'>, sura: number, ayah: number): string {
  const [from, to] = words.verseRange(sura, ayah);
  const out: string[] = [];
  if (quarterBegins(from)) out.push(QUARTER);
  for (let w = from; w < to; w++) out.push(markedWord(words, w, ' '));
  if (SAJDAHS.some((s) => s.sura === sura && s.ayah === ayah)) out.push(SAJDAH);
  return out.join(' ');
}
