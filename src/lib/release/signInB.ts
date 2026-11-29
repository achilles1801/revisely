// Sign-in, direction B (Majd's pick, Nov 27 2026; board ~/Documents/revisely-auth-mocks/v2/png/B1–B6): a welcome with
// the app's line and Continue with Apple, Google or email, then the email page and a Forgot password sheet (AUTH-3–5).
// Built in Revisely Dev only; the store app keeps screens/auth/AuthScreen.
//
// One switch, so it can reach App Store users on its own: turning it on is this one line (SIGN_IN_B_RELEASED = true),
// with AUTH-3–5 losing "(Revisely Dev)" and the E2E sign-up flow moving to B's screens.

import { useEffect, useReducer } from 'react';
import { isDevVariant } from '../variant';

export const SIGN_IN_B_RELEASED = false;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setSignInBForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function signInBEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  // Under Jest only where a test turns it on, so the tests of today's sign-in screen keep testing it.
  if (process.env.NODE_ENV === 'test') return SIGN_IN_B_RELEASED;
  // E2E builds keep today's screen (every flow signs up on it); 27-sign-in-b's link turns B on.
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/signInB') as typeof import('../e2e/signInB')).e2eSignInBOn();
  return SIGN_IN_B_RELEASED || isDevVariant();
}

/** Draws the signed-out screen again when an E2E build's link turns B on while it shows. Elsewhere it does nothing. */
export function useSignInBLink(): void {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(
    () =>
      process.env.EXPO_PUBLIC_E2E === '1'
        ? (require('../e2e/signInB') as typeof import('../e2e/signInB')).onSignInBChange(refresh)
        : undefined,
    [],
  );
}
