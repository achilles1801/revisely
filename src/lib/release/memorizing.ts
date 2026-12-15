// Memorizing, kept up (Majd, Nov 29 2026; boards ~/Documents/revisely-today-mocks/memorization-nov30/round2): the timeline
// (MEM-14), and later the goal, Home's inner ring, the memorizing page and the streak. Revisely Dev only.
//
// One switch for all of it, so it can reach App Store users on its own: turning it on is this one line
// (MEMORIZING_RELEASED = true), with MEM-14's lines moving from Revo's Dev guide to the main guide (and the re-record). It is
// Memorization's page, so MEM-9's switch (lib/release/memorizedInSettings) is released with it or before.

import { isDevVariant } from '../variant';
import { memorizedInSettingsEnabled } from './memorizedInSettings';
import { IN_105 } from './in105';

export const MEMORIZING_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setMemorizingForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then; E2E builds keep today's page until a flow's link turns it on. */
export function memorizingEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test') return MEMORIZING_RELEASED;
  // An E2E build: where a link picks a version of Memorization's page other than Current (e2e/memorizationPage, MEM-20).
  if (process.env.EXPO_PUBLIC_E2E === '1') return MEMORIZING_RELEASED || (require('../e2e/memorizationPage') as typeof import('../e2e/memorizationPage')).e2eMemorizationPage() !== 'current';
  return (MEMORIZING_RELEASED || isDevVariant()) && memorizedInSettingsEnabled();
}
