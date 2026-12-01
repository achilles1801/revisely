// How long things take (ACT-50; Majd, Nov 30 2026, of the Pace options: "i think we should build both options and make a toggle for
// me to pick one in dev because it's rly hard to see how this would work practically and functionally just by pictures so i want
// to test each version out"). Revisely Dev only: Settings, Testing, How long things take. A change shows at once, with no restart.
//
//   pace    Activity's Pace row and page, as they are (the default, until Majd picks)
//   rings   Consistency and Pace are one page: a ring a day (ACT-51)
//   hour    no row: how long today takes, from the week's line (ACT-52)
//   home    no row and no page: the minutes on Home, the goal's sheet and the reader's timer (HOME-13)
//   time    Consistency and Pace are one page: how long each thing takes, turned by day, juz or surah (ACT-58, ACT-59)
//
// The store app has none of it, whatever is kept on the phone. Once picked, the others go and this is one switch, as the rest are.

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';
import { isDevVariant } from '../variant';

export const HOW_LONG = ['pace', 'time', 'rings', 'hour', 'home'] as const;
/** Consistency's page is Pace's too. */
export const onePage = (mode: HowLong): boolean => mode === 'rings' || mode === 'time';
export type HowLong = (typeof HOW_LONG)[number];
export const HOW_LONG_KEY = '@revisely_how_long:v1';

let chosen: HowLong = 'pace';
let forTests: HowLong | undefined;
/** Something was chosen here since the app started: what the phone kept, read late, doesn't undo it. */
let touched = false;
let asked = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

const isHowLong = (v: unknown): v is HowLong => (HOW_LONG as readonly unknown[]).includes(v);

/** What the phone kept: read once, the first time it is asked for (Home asks, with its first frame). */
export async function loadHowLong(): Promise<void> {
  try {
    const kept = await AsyncStorage.getItem(HOW_LONG_KEY);
    if (touched || !isHowLong(kept) || kept === chosen) return;
    chosen = kept;
    changed();
  } catch (err) {
    logger.warn('Could not read how long things take', err);
  }
}

export async function setHowLong(next: HowLong): Promise<void> {
  touched = true;
  chosen = next;
  changed();
  try {
    await AsyncStorage.setItem(HOW_LONG_KEY, next);
  } catch (err) {
    logger.warn('Could not keep how long things take', err);
  }
}

/** For tests: as if this were chosen in Revisely Dev; undefined: as the app and the phone say. */
export function setHowLongForTests(next: HowLong | undefined): void {
  forTests = next;
  touched = false;
  asked = false;
  if (next === undefined) chosen = 'pace';
  changed();
}

export function howLong(): HowLong {
  if (forTests !== undefined) return forTests;
  if (!isDevVariant()) return 'pace';
  if (!asked) {
    asked = true;
    void loadHowLong();
  }
  return chosen;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useHowLong = (): HowLong => useSyncExternalStore(subscribe, howLong, howLong);
