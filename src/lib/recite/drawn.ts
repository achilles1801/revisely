// How the Qur'an's words are drawn in the app's Arabic font (WORD-2).
//
// The word data (quranWords.dat), Tanzil's text and the checker write an open tanween, the one that runs into the next word,
// as the tanween and a small meem's sign: fathatan or dammatan and U+06ED, kasratan and U+06E2. A mushaf font draws the pair
// as the tanween's two strokes set apart. Amiri draws what is written: a tanween and a small meem, which no page has there
// (6,643 words), and which means something in a mushaf, iqlab: a tanween said as a meem, before a ba. That one is the other
// pairing (fathatan or dammatan and U+06E2, kasratan and U+06ED; 339 words), and it stays, as does the meem on a noon.

/**
 * An open tanween as it is written: its tanween and the sign, with the letter's shadda, madda or hamza between them when the
 * text is in one of Unicode's normal forms (they put a tanween first). In iqlab's pairing the two signs change places.
 */
const OPEN_TANWEEN = new RegExp('([\\u064B\\u064C][\\u0651\\u0653-\\u0655]*)\\u06ED|(\\u064D[\\u0651\\u0653-\\u0655]*)\\u06E2', 'g');

/**
 * Words of the Qur'an as they are drawn: without the small meem an open tanween is written with. For what is on screen only:
 * the data, what is compared, and what Copy and Share give keep their text.
 */
export function drawnArabic(text: string): string {
  // Capture-only: today's drawing, for the before pictures (revisely://e2e/audit?meem=1).
  if ((globalThis as { __SMALL_MEEM__?: boolean }).__SMALL_MEEM__) return text;
  return text.replace(OPEN_TANWEEN, '$1$2');
}
