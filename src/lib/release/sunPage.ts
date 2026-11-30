// The sun: Coverage and Gaps as one drawing on Coverage's own page (ACT-47, ACT-48; Majd, Nov 30 2026: "The sun: Chosen"), on
// the one Activity tab only (lib/release/activityOneTab). The store app's two tabs keep Coverage and Gaps as they are.
//
// Off everywhere for now: the drawing lands first, the page with its rules after it.

import { activityOneTabEnabled } from './activityOneTab';

export const SUN_PAGE_RELEASED = false;

let forTests: boolean | undefined;

/** For tests: run as if the page were the sun (or not); undefined: as the switch says. */
export function setSunPageForTests(on: boolean | undefined): void {
  forTests = on;
}

export function sunPageEnabled(): boolean {
  return activityOneTabEnabled() && (forTests ?? SUN_PAGE_RELEASED);
}
