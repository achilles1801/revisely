// What the memorizing streak needs from before the year (MEM-18, Revisely Dev), kept on the phone per account: the days before it, read
// only while a streak goes on into them, and the longest streak once worked out, which those days may no longer hold.

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { shiftDay } from '../dayKeys';
import { sameStay, stayOf } from '../offline/stay';
import { logger } from '../logger';
import type { OutboxEntry } from '../offline/ops';
import { onApplied } from '../offline/sync';
import { nextIsoDay, previousIsoDay } from '../streak';
import * as firestoreService from '../../services/firestoreService';
import { sinceBack, type MemorizingKept } from './prefs';
import { sessionsWith, yearSession, type YearSession } from './session';
import { opensBefore, type StreakRun } from './streak';
import { changesMemorized, itemsWith, markedDays, type YearItem } from './year';

/** The days from `from` to `to`, whole. */
export interface Before {
  from: string;
  to: string;
  items: YearItem[];
  sessions: YearSession[];
  /** Nothing was ever marked before `from`. */
  begun: boolean;
}
export interface StreakKept {
  uid: string;
  before: Before | null;
  longest: StreakRun | null;
}

const KEY = '@revisely_memorizing_streak:v1';
/** As far as one reading goes: the year's own length. */
const PART = 400;

let kept: StreakKept | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Read as the app starts, as today's copy is (todayKept).
const loaded = AsyncStorage.getItem(KEY)
  .then((raw) => {
    const v = raw ? (JSON.parse(raw) as StreakKept) : null;
    if (!kept && v && typeof v.uid === 'string') kept = v;
  })
  .catch(() => undefined)
  .finally(emit);

export const useStreakKept = (uid: string | null | undefined): StreakKept | null => {
  const now = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => kept,
  );
  return now && now.uid === uid ? now : null;
};

function keep(uid: string, part: Partial<Omit<StreakKept, 'uid'>>): void {
  kept = { ...(kept?.uid === uid ? kept : { uid, before: null, longest: null }), ...part };
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(kept)).catch(() => undefined);
}

/**
 * The longest streak: the one worked out from what was read (from `from` on), or the one kept when it began before that and was longer.
 * One inside what was read is worked out again each time, so an entry changed there changes it. Keeps it when it is another.
 */
export function longestOf(was: StreakRun | null, now: StreakRun | null, from: string): StreakRun | null {
  return was && was.from < from && was.days > (now?.days ?? 0) ? was : now;
}
export function keepLongest(uid: string, run: StreakRun | null): void {
  const was = kept?.uid === uid ? kept.longest : null;
  if (was?.from === run?.from && was?.to === run?.to && was?.days === run?.days) return;
  keep(uid, { longest: run });
}

async function read(from: string, to: string, uid: string): Promise<Pick<Before, 'items' | 'sessions'>> {
  const [items, sessions] = await Promise.all([
    firestoreService.getMemorizationsBetween(from, to, uid, true),
    firestoreService.getMemorizingSessionsBetween(from, to, uid, true),
  ]);
  return { items, sessions: sessions.map(yearSession) };
}

/** Days with a change laid over them, as the server has taken it. */
function folded(before: Before, entry: OutboxEntry, uid: string): Before {
  const { op } = entry;
  const within = <T extends { day: string }>(list: T[]) => list.filter((x) => x.day >= before.from && x.day <= before.to);
  if (op.kind === 'memorizing.put' || op.kind === 'memorizing.delete')
    return { ...before, sessions: within(sessionsWith(before.sessions, [op]).map((s) => ('heldSecs' in s ? yearSession(s) : s))) };
  return changesMemorized(entry) ? { ...before, items: within(itemsWith(before.items, [entry], uid)) } : before;
}

/** The account's copy goes from the phone. */
export async function forgetStreak(uid: string): Promise<void> {
  await loaded;
  if (kept?.uid === uid) {
    kept = null;
    emit();
  }
  const raw = await AsyncStorage.getItem(KEY);
  if (raw && raw.includes(`"${uid}"`)) await AsyncStorage.removeItem(KEY);
}

let reading = false;
/** What the server took while a reading was under way: laid over what it brings, which may be from before them. */
let meanwhile: OutboxEntry[] = [];
/**
 * Reads back from `from`, where the year begins, a year at a time, for as long as a streak goes on before what was read (or nothing
 * was ever marked before it). What fell off the year since the last time is read alone. One reading at a time.
 */
export async function readBefore(uid: string, from: string, today: string, prefs: MemorizingKept, marked: ReadonlySet<string>, worked: ReadonlySet<string>): Promise<void> {
  if (reading) return;
  reading = true;
  meanwhile = [];
  const stay = stayOf(uid);
  try {
    await loaded;
    let before: Before | null = kept?.uid === uid ? kept.before : null;
    const last = previousIsoDay(from);
    if (before && before.to < last) {
      const gap = await read(nextIsoDay(before.to), last, uid);
      before = { ...before, to: last, items: [...before.items, ...gap.items], sessions: [...before.sessions, ...gap.sessions] };
    }
    for (;;) {
      const edge: string = before?.from ?? from;
      if (before?.begun) break;
      const m = new Set([...marked, ...markedDays(before?.items ?? [])]);
      const w = new Set([...worked, ...(before?.sessions ?? []).map((s) => s.day)]);
      if (!opensBefore(m, w, sinceBack(prefs, m), edge, today)) break;
      const [older] = await firestoreService.getMemorizationsBefore(edge, 1, uid);
      if (!older) {
        before = { from: edge, to: last, items: [], sessions: [], ...before, begun: true };
        break;
      }
      const start = shiftDay(edge, -PART);
      const part = await read(start, previousIsoDay(edge), uid);
      before = { from: start, to: last, items: [...part.items, ...(before?.items ?? [])], sessions: [...part.sessions, ...(before?.sessions ?? [])], begun: false };
    }
    if (before && sameStay(uid, stay)) keep(uid, { before: meanwhile.reduce((b, e) => folded(b, e, uid), before) });
  } catch (err) {
    // Offline: what is kept stays, and it is read the next time.
    logger.log('[memorizing] what is before the year was not read', err);
  } finally {
    reading = false;
  }
}

// A change the server takes is in the copy at once, as in the year's (yearKept).
onApplied((uid, entry) => {
  if (reading) meanwhile.push(entry);
  const before = kept?.uid === uid ? kept.before : null;
  const next = before && folded(before, entry, uid);
  if (next && next !== before) keep(uid, { before: next });
});

/** Tests only. */
export function resetStreakKeptForTests(): void {
  kept = null;
  reading = false;
  emit();
}
