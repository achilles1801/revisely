// A word fixed on the spot stays a mistake (RECITE-33; Majd, Dec 9 2026: "i think tarteel keeps it as a mistake even if
// the user goes back in the same take to correct themselves so we should just do that"). It replaced his Nov 27 "show as
// corrected i think": a mark the checker sends again with `corrected` is now the mistake it was, everywhere
// (lib/reciteLive/contract drops the field and counts a score's corrected words as mistakes).
//
// This switch is for the rest: a mark the checker takes back because the word was then said right (`unmark`, the
// checker's and the phone engine's `unmark_if_corrected`) stays, shown and counted, in Revisely Dev
// (lib/reciteLive/state). The store app still lets it go, as before.
//
// One switch, so it can reach App Store users on its own: FIXED_STAYS_RELEASED = true, with RECITE-33 losing
// "(Revisely Dev)" and its line moving from Revo's Dev guide to the main guide.

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const FIXED_STAYS_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setFixedStaysForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function fixedStaysMistake(): boolean {
  return forTests ?? (FIXED_STAYS_RELEASED || isDevVariant());
}
