// How "Not clear" shows on the page during and after a take (RECITE-41, Revisely Dev). Not clear (RECITE-3) is never a
// mistake and never counts, yet it was drawn in the very amber of a wrong haraka or letter, which does: the reciter
// couldn't see which amber cost them, and the first-amber line (RECITE-31) explained the two together. Majd, Dec 7 2026:
// "i feel like the "not clear" mistakes happen rly often and can put off a lot of users"; his pick was a more lenient
// Not clear kept on screen, with the summary alone as the fallback. A hard call to judge from pictures, so each way is a
// version in Settings › Testing › Not clear on the page, kept on this phone:
// - `under`: a soft amber line under the word, never a wash (Revisely Dev's default): it reads as "not sure", apart from
//   a counted slip's wash and from a past mistake's lighter one.
// - `amber`: an amber wash, as a wrong haraka's (as it was; the store app's, and tests' and E2E builds' unless set).
// - `after`: not drawn while the take runs; once it has stopped, as `amber`.
// - `red`: every mistake red, a wrong haraka or letter too, and amber only Not clear (Majd, Nov 22 2026: "saying a wrong
//   haraka or letter IS a word mistake"; markColours' tier colours). The two mistake sounds stay apart (his Nov 27 2026:
//   "different mistakes should have different sounds like red vs yellow"): a sound follows what the mark is about.

import { devAreaReleased } from './devFeatures';
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

export type UnclearLook = 'under' | 'amber' | 'after' | 'red';

export const UNCLEAR_LOOKS: readonly UnclearLook[] = ['under', 'amber', 'after', 'red'];
export const UNCLEAR_LOOK_KEY = '@revisely_unclear_look:v1';
/** Revisely Dev's look with nothing picked. */
export const DEV_DEFAULT_UNCLEAR_LOOK: UnclearLook = 'under';

const isLook = (v: unknown): v is UnclearLook => typeof v === 'string' && (UNCLEAR_LOOKS as readonly string[]).includes(v);

let chosen: UnclearLook = DEV_DEFAULT_UNCLEAR_LOOK;
let touched = false;
let forTests: UnclearLook | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(UNCLEAR_LOOK_KEY)
  .then((raw) => {
    if (touched || !isLook(raw) || raw === chosen) return;
    chosen = raw;
    emit();
  })
  .catch(() => undefined);

/** For tests: run as if this look were picked; undefined: as the picker says (`amber` under Jest). */
export function setUnclearLookForTests(look: UnclearLook | undefined): void {
  forTests = look;
  emit();
}

/** The look picked: Revisely Dev's choice in Settings › Testing, else `under`; `amber` in the store app, tests and E2E builds. */
export function unclearLook(): UnclearLook {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test' || process.env.EXPO_PUBLIC_E2E === '1') return 'amber';
  return isDevVariant() ? chosen : devAreaReleased('picks') ? 'after' : 'amber';
}

/** The picker, from Settings › Testing. */
export function setUnclearLook(look: UnclearLook): void {
  touched = true;
  chosen = look;
  emit();
  AsyncStorage.setItem(UNCLEAR_LOOK_KEY, look).catch(() => undefined);
}

/** unclearLook, redrawn as it changes. */
export function useUnclearLook(): UnclearLook {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    unclearLook,
  );
}

/** Whether a Not clear mark is drawn on the page now: not while a take runs, with `after`. */
export function unclearDrawn(look: UnclearLook, running: boolean): boolean {
  return !(look === 'after' && running);
}
