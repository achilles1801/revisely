// What lib/reciteLive/where decides from: config/app's `recite.where` (read with the other switches, lib/whatsNew/
// killSwitch, and kept on the phone) and the account's pin (`entitlements/{uid}.reciteWhere`, lib/premium). With
// neither, takes run on the phone when it can (ONDEV-4).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { RunsOn, whereSetting, WhereSetting, wherePin, type WhereSettings } from './where';

export const RECITE_WHERE_KEY = '@revisely_recite_where';
/**
 * This phone's own choice on Settings → Testing, removed Dec 6 2026 (Majd: "the automatic checker thing in settings is
 * kinda flaky ... do we even need this anymore?"). A phone that still holds one forgets it at launch, so a "server" left
 * there can't keep its takes off the phone with no row to change it.
 */
export const RETIRED_TESTING_KEY = '@revisely_recite_runs_on';

let config: WhereSetting | null = null;
let configRead = false;
let pin: RunsOn | null = null;

export const reciteWhere = (): WhereSettings => ({ config, pin });

/** From a read of config/app. */
export function applyReciteWhereConfig(raw: unknown): void {
  config = whereSetting(raw);
  configRead = true;
  AsyncStorage.setItem(RECITE_WHERE_KEY, config ?? '').catch(() => undefined);
}

/** From the account's entitlements document; null when signed out. */
export function setReciteWherePin(raw: unknown): void {
  pin = wherePin(raw);
}

/** At launch: the phone's copy of config/app. A read of config/app that has already answered wins. */
export async function loadReciteWhere(): Promise<void> {
  AsyncStorage.removeItem(RETIRED_TESTING_KEY).catch(() => undefined);
  try {
    const savedConfig = await AsyncStorage.getItem(RECITE_WHERE_KEY);
    if (!configRead) config = whereSetting(savedConfig);
  } catch {
    // The phone's copy is only a head start.
  }
}

/** Tests only. */
export function resetReciteWhereForTests(): void {
  config = null;
  configRead = false;
  pin = null;
}
