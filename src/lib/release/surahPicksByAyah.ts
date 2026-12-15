// Ticking a surah in the memorized pickers marks that surah alone, by its ayahs (MEM-13; Majd, Nov 28 2026: "ticking a
// surah as memorized means they literally only memorized that surah. we just need to understand and take into account
// that multiple surahs can be on the same page and those edge cases"). Setup's "Choose by surah", Memorized pages
// (Settings) and the store app's Memorization pick by the ayah: a surah ticked is its ayahs, a page or a juz every ayah
// on it. Before, a surah ticked marked its pages whole, so An-Nas brought Al-Falaq and Al-Ikhlas with it. Accounts
// already saved stay as they are: only new ticks change.
//
// One switch, so it reaches App Store users on its own: turning it on is this one line (SURAH_PICKS_BY_AYAH_RELEASED =
// true), with MEM-13's "(Revisely Dev)" mark going and its line moving from Revo's Dev guide to the main guide.

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const SURAH_PICKS_BY_AYAH_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setSurahPicksByAyahForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function surahPicksByAyahEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  // Under Jest only where a test turns it on, so every other test keeps the pickers by the page, as the store app has them.
  if (process.env.NODE_ENV === 'test') return SURAH_PICKS_BY_AYAH_RELEASED;
  // E2E builds keep the pickers' flows and screenshots by the page; 26-memorized-by-ayah's link turns it on.
  if (process.env.EXPO_PUBLIC_E2E === '1') {
    return (require('../e2e/surahPicks') as typeof import('../e2e/surahPicks')).e2eSurahPicksOn();
  }
  return SURAH_PICKS_BY_AYAH_RELEASED || isDevVariant();
}
