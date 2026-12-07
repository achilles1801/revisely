// Pace's versions (ACT-66; Majd, Dec 6 2026: "the same thing u did for memorizations redesign, let's do that for pace with a few options
// in testing settings for me to try out"). Revisely Dev only: Settings › Testing › Pace picks Current (ACT-63's page) or one of the
// versions in screens/activity/pace/variants, kept on this phone. An E2E build picks with a link (lib/e2e/paceVariant).

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

export const PACE_VARIANT_KEY = '@revisely_pace_variant:v1';
export const CURRENT_PACE = 'current';
/** "One number" (ACT-65), the version Majd picked (Dec 7 2026): its page reads all time, and fits the screen without scrolling. */
export const ONE_NUMBER_PACE = 'one-number';

let chosen: string = CURRENT_PACE;
let forTests: string | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(PACE_VARIANT_KEY)
  .then((raw) => {
    if (raw && chosen === CURRENT_PACE) {
      chosen = raw;
      emit();
    }
  })
  .catch(() => undefined);

/** For tests: run as if this version were picked; undefined: as the picker says. */
export function setPaceVariantForTests(id: string | undefined): void {
  forTests = id;
  emit();
}

/** The version picked: Revisely Dev's choice in Settings › Testing (an E2E build: its link); Current everywhere else. */
export function paceVariant(): string {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test') return CURRENT_PACE;
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/paceVariant') as typeof import('../e2e/paceVariant')).e2ePaceVariant();
  return isDevVariant() ? chosen : CURRENT_PACE;
}

/**
 * Whether Pace has its own page (ACT-63's and these versions'): Revisely Dev's; an E2E build's once its link has picked a version, so
 * each version can be photographed (the link was all it had, and the store app's Pace page showed: Dec 6 2026).
 */
export function paceOwnPage(): boolean {
  if (isDevVariant()) return true;
  return process.env.EXPO_PUBLIC_E2E === '1' ? (require('../e2e/paceVariant') as typeof import('../e2e/paceVariant')).e2ePaceLinked() : false;
}

/** The picker, from Settings › Testing. */
export function setPaceVariant(id: string): void {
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
