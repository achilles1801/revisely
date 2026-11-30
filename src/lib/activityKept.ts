// What Activity and Insights read from the server, kept on the phone per account (ACT-36; Majd, Nov 26 2026: "ideally
// someone just hops on the app swipes to insights and everything's already loaded"). On a cold start the tab mounts
// beside Home and reads the readings, the daily log, the items for its range and a year of memorization; the reads can
// come back before Auth has the account and fail, so the tab showed a spinner, then its outlines, and filled in only
// once it was swiped to and read again. Now the last answers are read as the app starts (as homePrefs is), the tab
// draws from them at once, and each fresh answer replaces them quietly and is kept for the next start.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { shiftDay } from './dayKeys';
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
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Read as the app starts, for the account last on this phone: the tab mounts right after Home's first frame.
AsyncStorage.getItem(LAST)
  .then(async (uid) => {
    if (!uid) return;
    const rows = await AsyncStorage.multiGet(PARTS.map((p) => key(uid, p)));
    const parts: ActivityKept = {};
    rows.forEach(([, raw], i) => {
      if (!raw) return;
      try {
        (parts as Record<string, unknown>)[PARTS[i]] = JSON.parse(raw);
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

/** Keeps a fresh answer for this account (and makes it the account read at the next start). */
export function keepActivity<P extends Part>(uid: string, part: P, value: NonNullable<ActivityKept[P]>): void {
  const parts = kept && kept.uid === uid ? kept.parts : {};
  kept = { uid, parts: { ...parts, [part]: value } };
  AsyncStorage.multiSet([
    [LAST, uid],
    [key(uid, part), JSON.stringify(value)],
  ]).catch(() => undefined);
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
export function keepItems(uid: string, fresh: ItemsCopy): void {
  const old = activityKept(uid)?.items;
  if (!old || old.from >= fresh.from || old.to < shiftDay(fresh.from, -1)) {
    keepActivity(uid, 'items', fresh);
    return;
  }
  const before = <T extends { day: string }>(list: T[]) => list.filter((x) => x.day < fresh.from);
  keepActivity(uid, 'items', {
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

/** Tests only. */
export function resetActivityKeptForTests(next: { uid: string; parts: ActivityKept } | null = null): void {
  kept = next;
  loaded = true;
  listeners.clear();
}
