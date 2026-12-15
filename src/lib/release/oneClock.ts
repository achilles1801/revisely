// One clock on screen (Majd, Dec 7 2026: "I was revising, and initially I just put the timer on because I wanted to time it,
// and then like part way through I was like, actually I kind of want to record ... and now there's like essentially 2 timers
// going on"). With a timer, it is the session's clock: a recording beside it shows that it records, with its own pause and
// stop, never a second time running; a take's bar shows the timer's time. Without a timer, a recording's or a take's own time
// is the clock, as before. Revisely Dev only (SESS-15).
//
// One switch, so it can reach App Store users on its own: ONE_CLOCK_RELEASED = true, with SESS-15 losing "(Revisely Dev)" and
// its line moving from Revo's Dev guide to the main guide. An E2E build turns it on with a link (lib/e2e/oneClock).

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const ONE_CLOCK_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setOneClockForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function oneClockEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  // Under Jest, only where a test turns it on: the tests that run as Revisely Dev keep a recording's time beside the timer's.
  if (process.env.NODE_ENV === 'test') return ONE_CLOCK_RELEASED;
  if (ONE_CLOCK_RELEASED || isDevVariant()) return true;
  return process.env.EXPO_PUBLIC_E2E === '1' ? (require('../e2e/oneClock') as typeof import('../e2e/oneClock')).e2eOneClockOn() : false;
}
