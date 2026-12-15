// The day's Memorized entry as one line (MEM-5; Majd, Dec 4 2026: "there's like 3 lines basically saying the same thing ... it should
// rly just be one line saying what i memorized and where"): where and how much, a tap opening the page with that day's ayahs
// highlighted. Revisely Dev only.
//
// One switch, so it can reach App Store users on its own: turning it on is this one line (MEMORIZED_LINE_RELEASED = true), with Revo's
// main guide saying the line instead of "Rest of … to go". Until then the store app's entry is as it was.

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const MEMORIZED_LINE_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setMemorizedLineForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function memorizedLineEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  // Under Jest and in E2E builds only where a test turns it on, so the store app's entry keeps its tests (flow 13, sittingMemorized).
  if (process.env.NODE_ENV === 'test' || process.env.EXPO_PUBLIC_E2E === '1') return MEMORIZED_LINE_RELEASED;
  return MEMORIZED_LINE_RELEASED || isDevVariant();
}
