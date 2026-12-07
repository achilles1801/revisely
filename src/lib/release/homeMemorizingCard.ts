// Home's memorizing card, its versions (HOME-17; Majd, Dec 7 2026: "the memorized card we show on home doesn't fit the revisely
// aesthetic it's kinda displaced like just a random gray box with info in it -- let's get different subtle yet aesthetic ideas going
// for me to test in testing settings"). Revisely Dev only: Settings › Testing › Memorizing on Home picks Original (SEAL-9's card) or
// one of the versions in components/memorizing/homeCards, kept on this phone. An E2E build picks with a link
// (lib/e2e/homeMemorizingCard).

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

export const HOME_CARD_KEY = '@revisely_home_memorizing_card:v1';
export const ORIGINAL_HOME_CARD = 'original';

let chosen: string = ORIGINAL_HOME_CARD;
let forTests: string | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(HOME_CARD_KEY)
  .then((raw) => {
    if (raw && chosen === ORIGINAL_HOME_CARD) {
      chosen = raw;
      emit();
    }
  })
  .catch(() => undefined);

/** For tests: run as if this version were picked; undefined: as the picker says. */
export function setHomeCardForTests(id: string | undefined): void {
  forTests = id;
  emit();
}

/** The version picked: Revisely Dev's choice in Settings › Testing (an E2E build: its link); Original everywhere else. */
export function homeCard(): string {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test') return ORIGINAL_HOME_CARD;
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/homeMemorizingCard') as typeof import('../e2e/homeMemorizingCard')).e2eHomeCard();
  return isDevVariant() ? chosen : ORIGINAL_HOME_CARD;
}

/** The picker, from Settings › Testing. */
export function setHomeCard(id: string): void {
  chosen = id;
  emit();
  AsyncStorage.setItem(HOME_CARD_KEY, id).catch(() => undefined);
}

/** homeCard, redrawn as it changes. */
export function useHomeCard(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    homeCard,
  );
}

/** Lets the E2E link redraw what reads the choice. */
export function homeCardChanged(): void {
  emit();
}
