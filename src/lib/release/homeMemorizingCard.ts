// Home's memorizing card, its versions (HOME-17; Majd, Dec 7 2026: "the memorized card we show on home doesn't fit the revisely
// aesthetic it's kinda displaced like just a random gray box with info in it -- let's get different subtle yet aesthetic ideas going
// for me to test in testing settings"). Revisely Dev only: Settings › Testing › Memorizing on Home picks Gold thread (the default since
// Majd, Dec 7 2026, asked "should Gold thread become the default?": "yes"), Original (SEAL-9's card) or another version in
// components/memorizing/homeCards, kept on this phone. An E2E build picks with a link (lib/e2e/homeMemorizingCard). The store app
// shows Original.

import { devAreaReleased } from './devFeatures';
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

/** v2: a pick made before Gold thread became the default (v1) is dropped, so every Dev phone shows it now (Dec 7 2026). */
export const HOME_CARD_KEY = '@revisely_home_memorizing_card:v2';
export const ORIGINAL_HOME_CARD = 'original';
/** Gold thread (HOME-17), Majd's pick. */
export const GOLD_THREAD_HOME_CARD = 'thread';
/** Revisely Dev's card with nothing picked. */
export const DEV_DEFAULT_HOME_CARD = GOLD_THREAD_HOME_CARD;
/** What was kept before: the v1 pick. Removed at start. */
const BEFORE = '@revisely_home_memorizing_card:v1';

/** The version a phone shows for what it kept: the pick, else the default. */
export const homeCardFrom = (kept: string | null | undefined): string => kept || DEV_DEFAULT_HOME_CARD;

let chosen: string = DEV_DEFAULT_HOME_CARD;
let touched = false;
let forTests: string | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(HOME_CARD_KEY)
  .then((raw) => {
    if (touched) return;
    const next = homeCardFrom(raw);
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
export function setHomeCardForTests(id: string | undefined): void {
  forTests = id;
  emit();
}

/** The version picked: Revisely Dev's choice in Settings › Testing, else Gold thread (an E2E build: its link); Original in the store app. */
export function homeCard(): string {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test') return ORIGINAL_HOME_CARD;
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/homeMemorizingCard') as typeof import('../e2e/homeMemorizingCard')).e2eHomeCard();
  return isDevVariant() ? chosen : devAreaReleased('picks') ? GOLD_THREAD_HOME_CARD : ORIGINAL_HOME_CARD;
}

/** The picker, from Settings › Testing. */
export function setHomeCard(id: string): void {
  touched = true;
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
