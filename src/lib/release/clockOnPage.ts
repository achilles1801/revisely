// The clock on the page (SESS-16; Majd, Dec 9 2026: "should we restrict the timer feature to only be visible in the mushaf and just make
// the automatic timer the default but display a simple ui piece for it that can be paused manually?"). Revisely Dev only: Settings ›
// Testing › Clock picks Current (as it is, the default) or One clock, kept on this phone. With One clock, time is counted by itself unless
// Count my time is turned off (SET-9), and the revision's and the memorizing page's timer is that clock, shown, with a tap to pause
// (components/timer/ClockChip). The reader keeps its timer. The store app has neither.

import { devAreaReleased } from './devFeatures';
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

export const CLOCKS = ['current', 'clock'] as const;
export type ClockId = (typeof CLOCKS)[number];

export const CLOCK_KEY = '@revisely_clock_on_page:v1';

const isClock = (v: unknown): v is ClockId => typeof v === 'string' && (CLOCKS as readonly string[]).includes(v);

let chosen: ClockId = 'current';
let touched = false;
let forTests: ClockId | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(CLOCK_KEY)
  .then((kept) => {
    if (touched || !isClock(kept) || kept === chosen) return;
    chosen = kept;
    emit();
  })
  .catch(() => undefined);

/** For tests: run as if this were picked; undefined: as the phone says. */
export function setClockForTests(id: ClockId | undefined): void {
  forTests = id;
  emit();
}

/** The pick: Revisely Dev's (Current until another is picked); the store app's Current. Under Jest, Current unless a test picks. */
export function clockOnPage(): ClockId {
  if (forTests !== undefined) return forTests;
  if (process.env.NODE_ENV === 'test' || process.env.EXPO_PUBLIC_E2E === '1') return 'current';
  return isDevVariant() ? chosen : devAreaReleased('picks') ? 'clock' : 'current';
}

/** One clock is picked. */
export const oneClockOnPage = (): boolean => clockOnPage() === 'clock';

/** The picker, from Settings › Testing. */
export function setClockOnPage(id: ClockId): void {
  touched = true;
  chosen = id;
  emit();
  AsyncStorage.setItem(CLOCK_KEY, id).catch(() => undefined);
}

/** clockOnPage, redrawn as it changes. */
export function useClockOnPage(): ClockId {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    clockOnPage,
  );
}
