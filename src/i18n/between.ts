// What stands between two things on a line: "20 pages · 25 min". In Arabic it is a comma: an Arabic-Indic zero is a dot (٠) and
// digits read left to right, so a dot before a number, at its right, reads as its last digit ("· ٤" as ٤٠, 40; LANG-4). Every join
// in code asks here, and src/i18n/ar writes the comma itself (__tests__/arabicDots.test.ts).

import { currentLanguage } from './instance';

const NBSP = ' ';

/** How a line may break at it: either side; nowhere ("held"); only after it ("heldBefore"); or a wide one, for a bar on one line. */
export type Between = 'plain' | 'held' | 'heldBefore' | 'wide';

const ENGLISH: Record<Between, string> = { plain: ' · ', held: `${NBSP}·${NBSP}`, heldBefore: `${NBSP}· `, wide: '  ·  ' };

/** " · ", or "، " in Arabic. A comma is never parted from the word before it. */
export function between(how: Between = 'plain'): string {
  if (currentLanguage() !== 'ar') return ENGLISH[how];
  return how === 'held' ? `،${NBSP}` : '، ';
}
