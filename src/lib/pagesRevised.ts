// How many pages an account has revised, kept on the phone (lib/accountJourney works it out).
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** accountJourney's older items, per account and start, for a run of the app. */
export const olderItems = new Map<string, unknown>();

// Pages revised as last worked out, per account, kept on the phone (HOME-8): Home's picture wears its latest badge from
// the first frame, before the history has been read from the server. Read as the app starts, as homePrefs does.
export const PAGES_REVISED_KEY = '@revisely_pages_revised:v1';
let revisedKept: Record<string, number> = {};
let revisedLoaded = false;
const revisedListeners = new Set<() => void>();
const reading = AsyncStorage.getItem(PAGES_REVISED_KEY)
  .then((raw) => {
    const v = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const out: Record<string, number> = {};
    for (const [uid, n] of Object.entries(v ?? {})) if (typeof n === 'number' && Number.isFinite(n)) out[uid] = n;
    revisedKept = { ...out, ...revisedKept };
  })
  .catch(() => undefined)
  .finally(() => {
    revisedLoaded = true;
    revisedListeners.forEach((l) => l());
  });

export function keepPagesRevised(uid: string, n: number): void {
  if (revisedKept[uid] === n) return;
  revisedKept = { ...revisedKept, [uid]: n };
  revisedListeners.forEach((l) => l());
  AsyncStorage.setItem(PAGES_REVISED_KEY, JSON.stringify(revisedKept)).catch(() => undefined);
}

/** The account's number goes from the phone, and the older items read for it. */
export async function forgetPagesRevised(uid: string): Promise<void> {
  // Before it has been read, what would be written back is without the other accounts' numbers.
  await reading;
  for (const k of [...olderItems.keys()]) if (k.startsWith(`${uid}:`)) olderItems.delete(k);
  const { [uid]: _gone, ...rest } = revisedKept;
  revisedKept = rest;
  revisedListeners.forEach((l) => l());
  const raw = await AsyncStorage.getItem(PAGES_REVISED_KEY);
  if (raw && raw.includes(`"${uid}"`)) await AsyncStorage.setItem(PAGES_REVISED_KEY, JSON.stringify(revisedKept));
}

/** Pages revised as this phone last worked them out for the account; null when it never has. */
export function usePagesRevisedOnPhone(uid: string | null | undefined): number | null {
  const kept = useSyncExternalStore(
    (l) => {
      revisedListeners.add(l);
      return () => void revisedListeners.delete(l);
    },
    () => (revisedLoaded ? revisedKept : null),
  );
  return uid && kept && typeof kept[uid] === 'number' ? kept[uid] : null;
}
