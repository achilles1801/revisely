// Consistency's versions (ACT-69; Majd, Dec 7 2026: "can whoever made memorization look good do the same for consistency? i just
// don't like how it looks rn because idek what 2 of 2 days even means"). Revisely Dev only: Settings › Testing › Consistency picks
// Current (ACT-43's page) or one of the versions in screens/activity/consistency/variants, kept on this phone. An E2E build picks with
// a link (lib/e2e/consistencyVariant).

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

export const CONSISTENCY_VARIANT_KEY = '@revisely_consistency_variant:v1';
export const CURRENT_CONSISTENCY = 'current';
/** "Week rings" (ACT-70). */
export const RINGS_CONSISTENCY = 'rings';

let chosen: string = CURRENT_CONSISTENCY;
let forTests: string | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(CONSISTENCY_VARIANT_KEY)
  .then((raw) => {
    if (raw && chosen === CURRENT_CONSISTENCY) {
      chosen = raw;
      emit();
    }
  })
  .catch(() => undefined);

/** For tests: run as if this version were picked; undefined: as the picker says. */
export function setConsistencyVariantForTests(id: string | undefined): void {
  forTests = id;
  emit();
}

/** The version picked: Revisely Dev's choice in Settings › Testing (an E2E build: its link); Current everywhere else. */
export function consistencyVariant(): string {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test') return CURRENT_CONSISTENCY;
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/consistencyVariant') as typeof import('../e2e/consistencyVariant')).e2eConsistencyVariant();
  return isDevVariant() ? chosen : CURRENT_CONSISTENCY;
}

/** The picker, from Settings › Testing. */
export function setConsistencyVariant(id: string): void {
  chosen = id;
  emit();
  AsyncStorage.setItem(CONSISTENCY_VARIANT_KEY, id).catch(() => undefined);
}

/** consistencyVariant, redrawn as it changes. */
export function useConsistencyVariant(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    consistencyVariant,
  );
}

/** Lets the E2E link redraw what reads the choice. */
export function consistencyVariantChanged(): void {
  emit();
}
