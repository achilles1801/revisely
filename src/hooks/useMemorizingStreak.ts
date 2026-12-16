// The memorizing streak (MEM-18, Revisely Dev) for Home and Memorization's page: from the year's days, and from before it for as long
// as a streak goes on into them.

import { useEffect, useMemo, useRef } from 'react';
import { sinceBack, type MemorizingPrefs } from '../lib/memorizing/prefs';
import type { YearSession } from '../lib/memorizing/session';
import { longestRun, memorizingStreak, opensBefore, type MemorizingStreak } from '../lib/memorizing/streak';
import { keepLongest, longestOf, readBefore, useStreakKept } from '../lib/memorizing/streakKept';
import { markedDays, type YearItem } from '../lib/memorizing/year';
import { previousIsoDay } from '../lib/streak';
import { useItemsOver, useSessionsOver } from './useMemorizingYear';

const NO_ITEMS: YearItem[] = [];
const NO_SESSIONS: YearSession[] = [];
const NO_RUN = { from: '', to: '', days: 0 };

export interface StreakNow {
  /** The prefs with a break that a mark has ended already ended (prefs.sinceBack). */
  held: MemorizingPrefs;
  /** Null until the year is here. */
  streak: MemorizingStreak | null;
}

export function useMemorizingStreak({
  uid,
  today,
  prefs,
  marked,
  worked,
  from,
  ready,
}: {
  uid: string | null | undefined;
  today: string;
  prefs: MemorizingPrefs | null;
  /** The days with something marked, and those with a session, from `from` on. */
  marked: ReadonlySet<string>;
  worked: ReadonlySet<string>;
  /** The day the year begins on; null: it isn't here yet. */
  from: string | null;
  /** Signed in and connected: the server can be asked. */
  ready: boolean;
}): StreakNow | null {
  const kept = useStreakKept(prefs ? uid : null);
  // Only while a streak could go on before the year, and only days that join on to it.
  const open = useMemo(
    () => prefs != null && from != null && opensBefore(marked, worked, sinceBack(prefs, marked), from, today),
    [prefs, marked, worked, from, today],
  );
  const before = open && from != null && kept?.before && kept.before.to >= previousIsoDay(from) ? kept.before : null;
  const items = useItemsOver(before?.items ?? NO_ITEMS, before ? uid : null);
  const sessions = useSessionsOver(before?.sessions ?? NO_SESSIONS, before ? uid : null);
  const all = useMemo(
    () =>
      before
        ? {
            marked: new Set([...marked, ...[...markedDays(items)].filter((d) => d <= before.to)]),
            worked: new Set([...worked, ...sessions.map((s) => s.day).filter((d) => d <= before.to)]),
            from: before.from,
          }
        : { marked, worked, from },
    [before, marked, worked, items, sessions, from],
  );
  const now = useMemo(() => {
    if (!prefs) return null;
    const held = sinceBack(prefs, all.marked);
    if (all.from == null) return { held, streak: null, longest: null };
    const longest = longestOf(kept?.longest ?? null, longestRun(all.marked, all.worked, held, today), all.from);
    const streak = memorizingStreak(all.marked, all.worked, held, today);
    return { held, streak: { ...streak, longest: longest?.days ?? 0 }, longest };
  }, [prefs, all, kept?.longest, today]);

  // Read back once for each place it comes to; what couldn't be read is asked for again the next time the screen is opened.
  const asked = useRef('');
  const needs =
    open &&
    ready &&
    from != null &&
    (!before || (!before.begun && opensBefore(all.marked, all.worked, now?.held ?? prefs!, before.from, today)));
  const place = `${uid}:${from}:${before?.from ?? ''}:${before?.to ?? ''}`;
  useEffect(() => {
    if (!needs || !uid || !prefs || from == null || asked.current === place) return;
    asked.current = place;
    void readBefore(uid, from, today, prefs, marked, worked);
  }, [needs, place, uid, prefs, from, today, marked, worked]);

  // Not before what it goes on into is here: a streak cut at the year's edge is nobody's longest. Kept when it is another than this
  // screen had, never because another screen kept one: two that read different days would undo each other without end.
  const settled = !needs && now?.streak != null;
  const { from: longestFrom, to: longestTo, days: longestDays } = now?.longest ?? NO_RUN;
  useEffect(() => {
    if (uid && settled)
      keepLongest(uid, longestDays > 0 ? { from: longestFrom, to: longestTo, days: longestDays } : null);
  }, [uid, settled, longestFrom, longestTo, longestDays]);

  return now;
}
