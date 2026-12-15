// Hear it plays the words Your recitation plays (RECITE-36; Majd, Nov 29 2026: "they should both play the same thing").
// Revisely Dev only: Al-Husary's word times were checked by level on the lab's 120 ayat alone.
//
// One switch, so it can reach App Store users on its own: HEAR_PHRASE_RELEASED = true, with RECITE-36 losing
// "(Revisely Dev)". Off, Hear it plays the whole ayah in the account's voice, and phrases end at every pause mark.

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const HEAR_PHRASE_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setHearPhraseForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function hearPhraseEnabled(): boolean {
  return forTests ?? (HEAR_PHRASE_RELEASED || isDevVariant());
}
