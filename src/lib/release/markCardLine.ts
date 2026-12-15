// A mark's card with the line from the page (RECITE-37; Majd, Nov 29 2026, board B of the mocks page: "Your page's own word,
// enlarged: Chosen"). Revisely Dev only.
//
// One switch, so it can reach App Store users on its own: MARK_CARD_LINE_RELEASED = true, with RECITE-37 losing
// "(Revisely Dev)", its line moving from Revo's Dev guide to the main guide (and the re-record), and What's new's picture of
// a card (components/whatsNew/pictures) drawn as the new one. Off, the card is today's two rows (MarkBlock).

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const MARK_CARD_LINE_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if the switch were on (or off); undefined: as the switch and the app say. */
export function setMarkCardLineForTests(on: boolean | undefined): void {
  forTests = on;
}

/** E2E builds: with Recite's Dev UI (lib/e2e/reciteLive), as it is in Revisely Dev, and on its board (lib/e2e/markCard). */
function e2eOn(): boolean {
  if (process.env.EXPO_PUBLIC_E2E !== '1') return false;
  const { e2eReciteLiveOn } = require('../e2e/reciteLive') as typeof import('../e2e/reciteLive');
  const { e2eMarkCardBoard } = require('../e2e/markCard') as typeof import('../e2e/markCard');
  return e2eReciteLiveOn() || e2eMarkCardBoard() != null;
}

/** Everyone's once released, Revisely Dev's until then. */
export function markCardLineEnabled(): boolean {
  return forTests ?? (MARK_CARD_LINE_RELEASED || isDevVariant() || e2eOn());
}
