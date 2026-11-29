// Corrected words (RECITE-33; Majd, Nov 27 2026: "show as corrected i think"). A word said wrong and corrected straight
// away shows as Corrected, in green, and never counts. Revisely Dev only.
//
// Until Nov 29 2026 the store app stayed as it was only because production's checker doesn't send `corrected`. With this
// switch off the field is dropped where it would come in, as an app that doesn't know it drops it: from the checker's
// messages (lib/reciteLive/contract, the phone's engine and E2E's recorded takes too) and from kept takes
// (lib/reciteMemory/record). So marks, counts, colours and what is kept are what they were before #1046, whatever a
// checker sends. Nothing past those two asks which app this is.
//
// One switch, so it can reach App Store users on its own: CORRECTED_MARKS_RELEASED = true, with RECITE-33 losing
// "(Revisely Dev)", its line moving from Revo's Dev guide to the main guide (and the re-record), and Help saying it.

import { isDevVariant } from '../variant';

export const CORRECTED_MARKS_RELEASED = false;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setCorrectedMarksForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function correctedMarksEnabled(): boolean {
  return forTests ?? (CORRECTED_MARKS_RELEASED || isDevVariant());
}
