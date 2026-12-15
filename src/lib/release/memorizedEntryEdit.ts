// A day's Memorized entry is edited itself, in a sheet over the day (MEM-15; Majd, Nov 30 2026: "editing a memorized card …
// should take me back to the journal", and "doesn't actually update the memorized entry"). Off, Edit opens the memorized
// pages, as it did.
//
// One switch, so it can reach App Store users on its own: MEMORIZED_ENTRY_EDIT_RELEASED = true, with MEM-15 losing
// "(Revisely Dev)", ACT-6 and MEM-9 saying it alone, and its line moving from Revo's Dev guide to the main guide. It needs
// the picker on the page (MEM-8).

import { isDevVariant } from '../variant';
import { memorizedPickerOn } from '../memorizedPick';
import { IN_105 } from './in105';

export const MEMORIZED_ENTRY_EDIT_RELEASED = IN_105;

let forTests: boolean | undefined;

/** For tests: run as if it were on (or off); undefined: as the switch and the app say. */
export function setMemorizedEntryEditForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Everyone's once released, Revisely Dev's until then. */
export function memorizedEntryEditEnabled(): boolean {
  if (forTests !== undefined) return forTests;
  return MEMORIZED_ENTRY_EDIT_RELEASED || (isDevVariant() && memorizedPickerOn());
}
