// A take waits for the first answer about Premium (RECITE-38). Revisely Dev only: in the store app a tap on the mic before
// that answer starts a take with no marks, as it always has, until Majd says otherwise.
//
// One switch, so it can reach App Store users on its own: PREMIUM_FIRST_RELEASED = true, with RECITE-38 losing
// "(Revisely Dev)".

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const PREMIUM_FIRST_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setPremiumFirstForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function premiumFirstEnabled(): boolean {
  return forTests ?? (PREMIUM_FIRST_RELEASED || isDevVariant());
}

/** The longest a take waits for it. The answer is kept on the phone, so this is an account's first time here, or a slow line. */
export const PREMIUM_WAIT_MS = 3000;
/** How long the bar says that a take has no marks because the answer didn't come. */
export const UNMARKED_NOTE_MS = 6000;
