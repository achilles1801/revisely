// Your surahs: collect the set, seal the juz (Majd, Dec 3 2026, his pick of the surah map rounds: "this def the best one. i like the
// ideas of seals and badges"; Dec 4: "let's build it"; boards ~/Documents/revisely-today-mocks/surah-map-dec3/round5). The surahs he
// chooses to memorize, as cards in sets by juz, a seal for each whole juz, the Qur'an seal at 30 (SEAL-1 to SEAL-7). Revisely Dev only.
//
// One switch, so it can reach App Store users on its own: turning it on is this one line (SURAH_SETS_RELEASED = true), with SEAL's
// lines moving from Revo's Dev guide to the main guide. Its way in is on Memorization's page, so memorizing (lib/release/memorizing)
// is released with it or before.

import { useEffect, useReducer } from 'react';
import { isDevVariant } from '../variant';
import { memorizingEnabled } from './memorizing';
import { IN_105 } from './in105';

export const SURAH_SETS_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setSurahSetsForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then; E2E builds only where a flow's link turns it on (e2e/surahSets). */
export function surahSetsEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test') return SURAH_SETS_RELEASED;
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/surahSets') as typeof import('../e2e/surahSets')).e2eSurahSetsOn();
  return (SURAH_SETS_RELEASED || isDevVariant()) && memorizingEnabled();
}

/**
 * A count that goes up when an E2E build's link turns Your surahs on or off, for a screen already drawn then (Home's memorizing card,
 * HOME-17's flow) to read surahSetsEnabled again. Elsewhere the switch never changes while the app runs.
 */
export function useSurahSetsChanges(): number {
  const [changes, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(
    () =>
      process.env.EXPO_PUBLIC_E2E === '1'
        ? (require('../e2e/surahSets') as typeof import('../e2e/surahSets')).onSurahSetsChange(refresh)
        : undefined,
    [],
  );
  return changes;
}
