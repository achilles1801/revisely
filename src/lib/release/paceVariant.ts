// Pace's versions (ACT-66; Majd, Dec 6 2026: "the same thing u did for memorizations redesign, let's do that for pace with a few options
// in testing settings for me to try out"). Revisely Dev only: Settings › Testing › Pace picks One number (the default since Majd, Dec 7
// 2026: "yes Surah as hero (Memorization) and One number pace should be the default now"), Original (ACT-63's page) or another version
// in screens/activity/pace/variants, kept on this phone. An E2E build picks with a link (lib/e2e/paceVariant).

import { devAreaReleased } from './devFeatures';
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

/** v2: a pick made before One number became the default (v1) is dropped, so every Dev phone shows it now (Dec 7 2026). */
export const PACE_VARIANT_KEY = '@revisely_pace_variant:v2';
export const CURRENT_PACE = 'current';
/** "One number" (ACT-65), the version Majd picked (Dec 7 2026): its page reads all time, and fits the screen without scrolling. */
export const ONE_NUMBER_PACE = 'one-number';

/** What was kept before: the v1 pick. Removed at start. */
const BEFORE = '@revisely_pace_variant:v1';
/** Revisely Dev's Pace with nothing picked. */
export const DEV_DEFAULT_PACE = ONE_NUMBER_PACE;

/** The version a phone shows for what it kept: the pick, else the default. */
export const paceFrom = (kept: string | null | undefined): string => kept || DEV_DEFAULT_PACE;

let chosen: string = DEV_DEFAULT_PACE;
let touched = false;
let forTests: string | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(PACE_VARIANT_KEY)
  .then((raw) => {
    if (touched) return;
    const next = paceFrom(raw);
    if (next !== chosen) {
      chosen = next;
      emit();
    }
  })
  .catch(() => undefined);
// Inside a promise: some tests' AsyncStorage stands in without removeItem.
Promise.resolve()
  .then(() => AsyncStorage.removeItem(BEFORE))
  .catch(() => undefined);

/** For tests: run as if this version were picked; undefined: as the picker says. */
export function setPaceVariantForTests(id: string | undefined): void {
  forTests = id;
  emit();
}

/** The version picked: Revisely Dev's choice in Settings › Testing, else One number (an E2E build: its link); Current in the store app. */
export function paceVariant(): string {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test') return CURRENT_PACE;
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/paceVariant') as typeof import('../e2e/paceVariant')).e2ePaceVariant();
  return isDevVariant() ? chosen : devAreaReleased('picks') ? ONE_NUMBER_PACE : CURRENT_PACE;
}

/**
 * Whether Pace has its own page (ACT-63's and these versions'): Revisely Dev's; an E2E build's once its link has picked a version, so
 * each version can be photographed (the link was all it had, and the store app's Pace page showed: Dec 6 2026).
 */
export function paceOwnPage(): boolean {
  if (isDevVariant() || devAreaReleased('picks')) return true;
  return process.env.EXPO_PUBLIC_E2E === '1' ? (require('../e2e/paceVariant') as typeof import('../e2e/paceVariant')).e2ePaceLinked() : false;
}

/** The picker, from Settings › Testing. */
export function setPaceVariant(id: string): void {
  touched = true;
  chosen = id;
  emit();
  AsyncStorage.setItem(PACE_VARIANT_KEY, id).catch(() => undefined);
}

/** paceVariant, redrawn as it changes. */
export function usePaceVariant(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    paceVariant,
  );
}

/** Lets the E2E link redraw what reads the choice. */
export function paceVariantChanged(): void {
  emit();
}
