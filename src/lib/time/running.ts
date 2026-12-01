// The running timer as the phone keeps it (ReadingTimerContext has it while the app is open), and how it is thrown away from outside.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const TIMER_KEY = '@revisely_reading_timer';

const listeners = new Set<() => void>();

/** Hears that the timer is to go, unsaved. */
export function onTimerDropped(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The timer goes, unsaved: what it was timing is gone (lib/time/forget). */
export async function dropTimer(): Promise<void> {
  listeners.forEach((l) => l());
  await AsyncStorage.removeItem(TIMER_KEY);
}
