// Which way the sun is cut (ACT-54), kept on the phone for the account: Juz until they choose (its petals are the size of a thumb), or
// with a few pages Page, which only they have. The page and the list button beside its name read the same one.

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from './logger';
import { isSunCut, SUN_CUTS, type SunCut } from './sunCut';

export const sunCutKey = (uid: string) => `activity.sunCut:${uid}`;

const chosen = new Map<string, SunCut>();
const asked = new Set<string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

async function load(uid: string): Promise<void> {
  try {
    const kept = await AsyncStorage.getItem(sunCutKey(uid));
    // Chosen meanwhile: what the phone kept doesn't undo it.
    if (chosen.has(uid) || !isSunCut(kept)) return;
    chosen.set(uid, kept);
    changed();
  } catch (err) {
    logger.warn('Could not read how the sun is cut', err);
  }
}

/** For tests: nothing chosen and nothing read. */
export function forgetSunCuts(): void {
  chosen.clear();
  asked.clear();
  changed();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The cuts there are: Page is for a few pages (lib/sunCut pageCutOffered). */
export const cutsFor = (few: boolean): readonly SunCut[] => (few ? SUN_CUTS : SUN_CUTS.filter((c) => c !== 'page'));

export function useSunCut(uid: string | null, few: boolean): [SunCut, (next: SunCut) => void] {
  const kept = useSyncExternalStore(
    subscribe,
    () => (uid ? chosen.get(uid) : undefined),
    () => undefined,
  );
  // Chosen while there were few, and there are more now: Juz.
  const cut = kept && cutsFor(few).includes(kept) ? kept : few ? 'page' : 'juz';
  useEffect(() => {
    if (!uid || asked.has(uid)) return;
    asked.add(uid);
    void load(uid);
  }, [uid]);
  const set = useCallback(
    (next: SunCut) => {
      if (!uid) return;
      chosen.set(uid, next);
      changed();
      AsyncStorage.setItem(sunCutKey(uid), next).catch((err) => logger.warn('Could not keep how the sun is cut', err));
    },
    [uid],
  );
  return [cut, set];
}
