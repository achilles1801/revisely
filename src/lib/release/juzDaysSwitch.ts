// Accounts from before the mushaf's own ajzaʼ (SCHED-2) are moved to them, each once (lib/juzSwitch; Majd, Dec 31 2026: "yes the
// automatic juz a day should use real juz too"). Revisely Dev only until about two weeks after the release that reads the
// mark (`juzDays`) is in production: a phone on an older app doesn't read it, and would show another juz.
//
// On for everyone is this one line (JUZ_DAYS_SWITCH_RELEASED = true), with SCHED-2's line for Revo moving to its main guide.

import { isDevVariant } from '../variant';

export const JUZ_DAYS_SWITCH_RELEASED = false;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setJuzDaysSwitchForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export const juzDaysSwitchEnabled = (): boolean => forTests ?? (JUZ_DAYS_SWITCH_RELEASED || isDevVariant());
