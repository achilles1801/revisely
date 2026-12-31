// What Activity and Insights read from the server, kept on the phone per account (ACT-36; Majd, Nov 26 2026: "ideally
// someone just hops on the app swipes to insights and everything's already loaded"). On a cold start the tab mounts
// beside Home and reads the readings, the daily log, the items for its range and a year of memorization; the reads can
// come back before Auth has the account and fail, so the tab showed a spinner, then its outlines, and filled in only
// once it was swiped to and read again. Now the last answers are read as the app starts (as homePrefs is), the tab
// draws from them at once, and each fresh answer replaces them quietly and is kept for the next start.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { shiftDay } from './dayKeys';
import { logger } from './logger';
import type { JournalEntry, ReadingSession } from '../types';
import type { YearSession } from './memorizing/session';
import type { getActivityItemsBetween } from '../services/firestoreService';

export type ActivityItemsData = Awaited<ReturnType<typeof getActivityItemsBetween>>;

export interface ActivityKept {
  readings?: ReadingSession[];
  journal?: JournalEntry[];
  /** The items for the days from `from` to `to`. */
  items?: { from: string; to: string; data: ActivityItemsData };
  /** Insights' year of memorization, and of memorizing sessions (MEM-19; what the timeline needs of each). */
  year?: { from: string; to?: string; list: { id?: string; day: string; pages: number[]; verses?: number[]; minutes?: number }[]; sessions?: YearSession[] };
}
type Part = keyof ActivityKept;
const PARTS: Part[] = ['readings', 'journal', 'items', 'year'];

const LAST = '@revisely_activity_kept:v1:last';
const key = (uid: string, part: Part) => `@revisely_activity_kept:v1:${uid}:${part}`;

let kept: { uid: string; parts: ActivityKept } | null = null;
let loaded = false;
/** How often an account's copy has been forgotten in this run: an answer asked for before the last time is not kept. */
const forgotten = new Map<string, number>();
/** One write at a time, in the order asked: one still on its way can't land after the copy was removed. */
let writes: Promise<unknown> = Promise.resolve();
function inOrder<T>(write: () => Promise<T>): Promise<T> {
  const next = writes.then(write, write);
  writes = next.catch(() => undefined);
  return next;
}
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
/** Each part as it was last written to (or read from) the phone, by its storage key: the same again is not written. */
const written = new Map<string, string>();

// Read as the app starts, for the account last on this phone: the tab mounts right after Home's first frame.
AsyncStorage.getItem(LAST)
  .then(async (uid) => {
    if (!uid) return;
    const rows = await AsyncStorage.multiGet(PARTS.map((p) => key(uid, p)));
    if (forgotten.has(uid)) return;
    const parts: ActivityKept = {};
    rows.forEach(([, raw], i) => {
      if (!raw) return;
      try {
        (parts as Record<string, unknown>)[PARTS[i]] = JSON.parse(raw);
        if (!written.has(key(uid, PARTS[i]))) written.set(key(uid, PARTS[i]), raw);
      } catch {
        // A broken part is left out; the next read writes it again.
      }
    });
    if (!kept || kept.uid !== uid) kept = { uid, parts: { ...parts, ...(kept?.uid === uid ? kept.parts : {}) } };
  })
  .catch(() => undefined)
  .finally(() => {
    loaded = true;
    emit();
  });

/** What is kept for this account now (null before the phone's copy is read, or for another account). */
export function activityKept(uid: string | null | undefined): ActivityKept | null {
  return uid && kept && kept.uid === uid ? kept.parts : null;
}

/** activityKept, and a render when the phone's copy has been read. */
export function useActivityKept(uid: string | null | undefined): ActivityKept | null {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => (loaded ? kept : null),
  );
  return activityKept(uid);
}

/** Who asks, and for which copy: taken before a read, given back with its answer. */
export interface ActivityAsk {
  uid: string;
  copy: number;
}
export const askActivity = (uid: string): ActivityAsk => ({ uid, copy: forgotten.get(uid) ?? 0 });

/**
 * Keeps a fresh answer for the account that asked (and makes it the account read at the next start). An answer that comes after the
 * copy was forgotten (signed out, deleted, the data reset) is the old data's, and is not kept.
 */
export function keepActivity<P extends Part>({ uid, copy }: ActivityAsk, part: P, value: NonNullable<ActivityKept[P]>): void {
  if (copy !== (forgotten.get(uid) ?? 0)) return;
  const parts = kept && kept.uid === uid ? kept.parts : {};
  // The answer that is kept already (Activity reads everything again each time it comes into view, ACT-27) stays as it
  // is: the same object for what draws from it, and no write of a year of items to the phone's storage (TAB-6).
  const text = JSON.stringify(value);
  if (kept?.uid === uid && parts[part] !== undefined && written.get(key(uid, part)) === text) return;
  written.set(key(uid, part), text);
  kept = { uid, parts: { ...parts, [part]: value } };
  inOrder(() =>
    AsyncStorage.multiSet([
      [LAST, uid],
      [key(uid, part), text],
    ]),
  ).catch(() => {
    // Not written: the same answer is tried again next time.
    if (written.get(key(uid, part)) === text) written.delete(key(uid, part));
  });
}

/**
 * The account's copy goes from the phone: it signed out, was deleted, or its data was reset or replaced. Never thrown, so that nothing
 * of those waits or fails for it.
 */
export async function forgetActivity(uid: string): Promise<void> {
  forgotten.set(uid, (forgotten.get(uid) ?? 0) + 1);
  for (const p of PARTS) written.delete(key(uid, p));
  if (kept?.uid === uid) {
    kept = null;
    emit();
  }
  try {
    await inOrder(async () => {
      await AsyncStorage.multiRemove(PARTS.map((p) => key(uid, p)));
      if ((await AsyncStorage.getItem(LAST)) === uid) await AsyncStorage.removeItem(LAST);
    });
  } catch (err) {
    logger.warn('Could not forget Activity’s copy', err);
  }
}

/** The kept items for a range starting at `from`: those on or after it, if the copy reaches back that far. */
export function keptItemsFrom(k: ActivityKept | null, from: string): ActivityItemsData | null {
  const items = k?.items;
  if (!items || items.from > from) return null;
  const on = <T extends { day: string }>(list: T[]) => list.filter((x) => x.day >= from);
  return { revisions: on(items.data.revisions), memorized: on(items.data.memorized), reads: on(items.data.reads) };
}

/** Items read from the server (or kept): those of every day from `from` to `to`. */
export type ItemsCopy = NonNullable<ActivityKept['items']>;

/**
 * Keeps a fresh answer's items. What was kept from before the days it answers for stays, so a shorter read (the tab's 90
 * days) never makes the phone forget a longer one (Consistency's year): that page drew from none at every tap.
 */
export function keepItems(ask: ActivityAsk, fresh: ItemsCopy): void {
  const old = activityKept(ask.uid)?.items;
  if (!old || old.from >= fresh.from || old.to < shiftDay(fresh.from, -1)) {
    keepActivity(ask, 'items', fresh);
    return;
  }
  const before = <T extends { day: string }>(list: T[]) => list.filter((x) => x.day < fresh.from);
  keepActivity(ask, 'items', {
    from: old.from,
    to: fresh.to,
    data: {
      revisions: [...before(old.data.revisions), ...fresh.data.revisions],
      memorized: [...before(old.data.memorized), ...fresh.data.memorized],
      reads: [...before(old.data.reads), ...fresh.data.reads],
    },
  });
}

/**
 * The items a page is drawn from, and the day they go back to: the first copy that reaches back to a day in `needs`, in that
 * order; null when none does, and then the page says nothing (ACT-36). A copy that doesn't reach back would be drawn as if the
 * days before it were empty: "0 of 1 day" from none, or All time's figures from 90 days.
 */
export function itemsToDraw(copies: readonly (ItemsCopy | null | undefined)[], needs: readonly string[]): { from: string; data: ActivityItemsData } | null {
  for (const from of needs)
    for (const copy of copies) {
      const data = copy ? keptItemsFrom({ items: copy }, from) : null;
      if (data) return { from, data };
    }
  return null;
}

/** The first copy that reaches back to a day in `needs`, in that order; null when none does (as itemsToDraw, the copy whole). */
export function copyReaching(copies: readonly (ItemsCopy | null | undefined)[], needs: readonly string[]): ItemsCopy | null {
  for (const from of needs) for (const copy of copies) if (copy && copy.from <= from) return copy;
  return null;
}

/** Tests only. */
export function resetActivityKeptForTests(next: { uid: string; parts: ActivityKept } | null = null): void {
  kept = next;
  loaded = true;
  forgotten.clear();
  written.clear();
  listeners.clear();
}
