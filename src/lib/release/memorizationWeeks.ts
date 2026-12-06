// Memorization, version B (MEM-20): the week bars Majd picked (Dec 5 2026), redrawn from the app's own parts after his Dec 6 "doesn't
// match the rest of revisely at all". Revisely Dev only, behind its switch in Settings › Testing, kept on this phone; off by default
// until he picks it. An E2E build turns it on with a link (lib/e2e/memorizationWeeks).

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

export const MEMORIZATION_WEEKS_KEY = '@revisely_memorization_weeks:v1';

let chosen = false;
let forTests: boolean | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(MEMORIZATION_WEEKS_KEY)
  .then((raw) => {
    if (raw === '1' && !chosen) {
      chosen = true;
      emit();
    }
  })
  .catch(() => undefined);

/** For tests: run as if the switch were on (or off); undefined: as the switch says. */
export function setMemorizationWeeksForTests(on: boolean | undefined): void {
  forTests = on;
  emit();
}

/** Whether Memorization's page is version B: Revisely Dev with the switch on (an E2E build: its link). */
export function memorizationWeeksOn(): boolean {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test') return false;
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/memorizationWeeks') as typeof import('../e2e/memorizationWeeks')).e2eMemorizationWeeksOn();
  return isDevVariant() && chosen;
}

/** The switch, from Settings › Testing. */
export function setMemorizationWeeks(on: boolean): void {
  chosen = on;
  emit();
  AsyncStorage.setItem(MEMORIZATION_WEEKS_KEY, on ? '1' : '0').catch(() => undefined);
}

/** memorizationWeeksOn, redrawn as it changes. */
export function useMemorizationWeeks(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    memorizationWeeksOn,
  );
}

/** Lets the E2E link redraw what reads the switch. */
export function memorizationWeeksChanged(): void {
  emit();
}
