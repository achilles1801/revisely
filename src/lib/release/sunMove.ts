// Moving round the sun (ACT-55; Majd, Nov 30 2026, of the Pace options, the same day: "build both options and make a toggle for me to
// pick one in dev"). Revisely Dev only: Settings, Testing, Coverage's sun. A change shows at once, with no restart.
//
//   step    ‹ and › by the capsule; a tap lights what is at that angle; a drag on the sun is a wheel (the default)
//   turn    a sideways drag turns the sun under a mark (ACT-56)
//   before  a finger on a ray, gone when it lifts (ACT-48)
//
// The sun itself is Revisely Dev's, so the store app has none of it. Once picked, the others go.

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';
import { isDevVariant } from '../variant';

export const SUN_MOVES = ['step', 'turn', 'before'] as const;
export type SunMove = (typeof SUN_MOVES)[number];
export const SUN_MOVE_KEY = '@revisely_sun_move:v1';

const isSunMove = (v: unknown): v is SunMove => (SUN_MOVES as readonly unknown[]).includes(v);

let chosen: SunMove = 'step';
let forTests: SunMove | undefined;
/** Something was chosen here since the app started: what the phone kept, read late, doesn't undo it. */
let touched = false;
let asked = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export async function loadSunMove(): Promise<void> {
  try {
    const kept = await AsyncStorage.getItem(SUN_MOVE_KEY);
    if (touched || !isSunMove(kept) || kept === chosen) return;
    chosen = kept;
    changed();
  } catch (err) {
    logger.warn('Could not read how the sun moves', err);
  }
}

export async function setSunMove(next: SunMove): Promise<void> {
  touched = true;
  chosen = next;
  changed();
  try {
    await AsyncStorage.setItem(SUN_MOVE_KEY, next);
  } catch (err) {
    logger.warn('Could not keep how the sun moves', err);
  }
}

/** For tests: as if this were chosen in Revisely Dev; undefined: as the app and the phone say. */
export function setSunMoveForTests(next: SunMove | undefined): void {
  forTests = next;
  touched = false;
  asked = false;
  if (next === undefined) chosen = 'step';
  changed();
}

export function sunMove(): SunMove {
  if (forTests !== undefined) return forTests;
  // An E2E build has the one tab by a link (lib/e2e/insightsPages), and then what Revisely Dev has.
  if (!isDevVariant() && process.env.EXPO_PUBLIC_E2E !== '1') return 'before';
  if (!asked) {
    asked = true;
    void loadSunMove();
  }
  return chosen;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useSunMove = (): SunMove => useSyncExternalStore(subscribe, sunMove, sunMove);
