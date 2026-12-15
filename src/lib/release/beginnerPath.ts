// The beginner path (Majd, Nov 28 2026: "yeah we should build C then A -- just make sure there's literally no regression
// anywhere and this whole new "path" is treated completely independent of the normal current existing path. essentially
// it SHOULD be beginner path, middle path (what we have now), and hafz path"). Boards:
// ~/Documents/revisely-onboarding-mocks/beginners-v1/ (C, then A). Setup's first question gains "None yet, or a few
// surahs", which leads to the beginner's own setup and Home (PATH-1, BEGIN-*); everything else is today's app.
//
// One switch, so it can reach App Store users on its own: turning it on is this one line (BEGINNER_PATH_RELEASED = true),
// with PATH-1's and BEGIN-*'s lines moving from Revo's Dev guide to the main guide, and the store app's onboarding E2E
// flows and baselines gaining the third answer.

import { useEffect, useReducer } from 'react';
import { isDevVariant } from '../variant';
import { homeRingEnabled } from './homeRing';
import { IN_105 } from './in105';

export const BEGINNER_PATH_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setBeginnerPathForTests(on: boolean | undefined): void {
  forTests = on;
}

/**
 * Everyone's once released, Revisely Dev's until then; never without Home's ring, which the beginner's Home is drawn
 * with (BEGIN-2, BEGIN-3).
 */
export function beginnerPathEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  // Under Jest only where a test turns it on, so every other test runs today's setup and Home unchanged.
  if (process.env.NODE_ENV === 'test') return BEGINNER_PATH_RELEASED;
  // E2E builds keep today's two answers (their flows and screenshots); 25-beginner-picker's link turns it on for setup.
  if (process.env.EXPO_PUBLIC_E2E === '1') {
    return (require('../e2e/beginnerPath') as typeof import('../e2e/beginnerPath')).e2eBeginnerPathOn();
  }
  return (BEGINNER_PATH_RELEASED || isDevVariant()) && homeRingEnabled();
}

/**
 * Draws setup's first question again when an E2E build's link turns the beginner path on while it shows (iOS asks "Open
 * in Revisely?" first, on a slow simulator late). Elsewhere it does nothing; the screen reads beginnerPathEnabled.
 */
export function useBeginnerPathLink(): void {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(
    () =>
      process.env.EXPO_PUBLIC_E2E === '1'
        ? (require('../e2e/beginnerPath') as typeof import('../e2e/beginnerPath')).onBeginnerPathChange(refresh)
        : undefined,
    [],
  );
}
