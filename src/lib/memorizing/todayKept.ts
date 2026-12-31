// Today's memorized items and memorizing sessions as the server last gave them, kept on the phone for Home's first frame (HOME-8,
// HOME-11): the inner ring is drawn from them at once, online or not, with the changes still waiting laid over them by whoever reads it.

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sameData } from '../sameData';
import { overlayDayItems, touchesDay } from '../offline/dayItems';
import type { OutboxEntry } from '../offline/ops';
import { sameStay, stayOf } from '../offline/stay';
import { onApplied } from '../offline/sync';
import type { MemorizingSession } from './session';

export interface KeptItem {
  id: string;
  day: string;
  pages: number[];
  minutes?: number | null;
  updatedAt?: number | null;
  verses?: number[];
}
export interface KeptToday {
  items: KeptItem[];
  sessions: MemorizingSession[];
}
interface Kept extends KeptToday {
  uid: string;
  day: string;
}

const KEY = '@revisely_memorized_today:v1';
let kept: Kept | null = null;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Read as the app starts, as Activity's copy is.
const reading = AsyncStorage.getItem(KEY)
  .then((raw) => {
    const v = raw ? (JSON.parse(raw) as Kept) : null;
    // A copy kept before sessions were (Nov 30 2026) has none.
    if (!kept && v && typeof v.uid === 'string' && typeof v.day === 'string' && Array.isArray(v.items)) kept = { ...v, sessions: Array.isArray(v.sessions) ? v.sessions : [] };
  })
  .catch(() => undefined)
  .finally(() => {
    loaded = true;
    emit();
  });

/** What is kept for this account and day: null for none (or another account's or day's), undefined until the phone was asked. */
export function useMemorizedKept(uid: string | null | undefined, day: string): KeptToday | null | undefined {
  const now = useSyncExternalStore<Kept | null | undefined>(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => kept ?? (loaded ? null : undefined),
  );
  return now === undefined ? undefined : now && now.uid === uid && now.day === day ? now : null;
}

export function keepMemorizedToday(uid: string, day: string, { items, sessions }: KeptToday, stay = stayOf(uid)): void {
  if (!sameStay(uid, stay)) return;
  // Home reads today again each time it comes into view: the same answer changes nothing, draws nothing and is not
  // written again (TAB-6).
  if (kept && kept.uid === uid && kept.day === day && sameData(kept.items, items) && sameData(kept.sessions, sessions)) return;
  kept = { uid, day, items, sessions };
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(kept)).catch(() => undefined);
}

/** The account's copy goes from the phone. */
export async function forgetMemorizedToday(uid: string): Promise<void> {
  await reading;
  if (kept?.uid === uid) {
    kept = null;
    emit();
  }
  const raw = await AsyncStorage.getItem(KEY);
  if (raw && raw.includes(`"${uid}"`)) await AsyncStorage.removeItem(KEY);
}

/** Today with these changes laid over it, as a day in Activity lays them (ACT-13). */
export function withChanges(today: KeptToday, entries: readonly OutboxEntry[], day: string, uid: string): KeptToday {
  const { memorized, sessions } = overlayDayItems({ revisions: [], memorized: today.items, reads: [], doneAhead: [], sessions: today.sessions }, entries, day, uid);
  return { items: memorized, sessions: sessions ?? [] };
}

export const NOTHING_TODAY: KeptToday = { items: [], sessions: [] };

// A change the server has taken is in the copy at once, whatever is on screen: one sent as the app started, with the read after it
// lost to the connection, left the ring without it. Only for an account that has a copy (one with a goal).
onApplied((uid, entry) => {
  if (!kept || kept.uid !== uid) return;
  const { op } = entry;
  // The first of a new day, before that day was read.
  const its = op.kind === 'memorization.mark' ? op.day : op.kind === 'memorizing.put' ? op.session.day : kept.day;
  const day = its > kept.day ? its : kept.day;
  if (!touchesDay(op, day)) return;
  keepMemorizedToday(uid, day, withChanges(day === kept.day ? kept : NOTHING_TODAY, [entry], day, uid));
});

/** Tests only. */
export function resetMemorizedKeptForTests(): void {
  kept = null;
  emit();
}
