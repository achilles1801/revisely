// Home's ring is the button (HOME-15; Majd, Dec 2 2026: "“Today ›” inside the ring: Chosen"; mock
// ~/Documents/revisely-today-mocks/home-declutter-dec2/a2.html). "Today ›" in the ring opens Today, and under it are one title, one
// line and one button. Revisely Dev only, where Home's ring is (lib/release/homeRing).
//
// One switch, so it can reach App Store users on its own: turning it on is this one line (RING_OPENS_RELEASED = true), with HOME-15's
// line moving from Revo's Dev guide to the main guide. Until then the store app's ring is a picture, and memorizing, once released
// (lib/release/memorizing), stands under it as HOME-11 says.

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const RING_OPENS_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setRingOpensForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function ringOpensEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  // Under Jest and in E2E builds only where a test turns it on, so the tests of the ring as a picture keep testing it.
  if (process.env.NODE_ENV === 'test' || process.env.EXPO_PUBLIC_E2E === '1') return RING_OPENS_RELEASED;
  return RING_OPENS_RELEASED || isDevVariant();
}
