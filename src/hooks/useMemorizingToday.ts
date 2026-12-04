// Home's memorizing today (HOME-11, Revisely Dev): today's memorized items, the server's (kept on the phone) with the changes
// still waiting laid over them, against the goal. Reads nothing for an account without a goal.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { getRevisionDayForUser } from '../lib/fajrBoundary';
import { memorizedAyahs } from '../lib/memorizedAyahs';
import { leftOffAyah } from '../lib/memorizedPick';
import { surahSetsEnabled } from '../lib/release/surahSets';
import { readPicks } from '../lib/surahSets/picks';
import { underWayAyah } from '../lib/surahSets/start';
import { withoutBreak } from '../lib/memorizing/prefs';
import { memorizingToday, type MemorizingToday } from '../lib/memorizing/today';
import { markedDays } from '../lib/memorizing/year';
import { keepMemorizedToday, NOTHING_TODAY, useMemorizedKept, withChanges } from '../lib/memorizing/todayKept';
import { dayChangesKey, keepTaken } from '../lib/offline/dayItems';
import type { OutboxEntry } from '../lib/offline/ops';
import { pendingEntries, subscribeOutbox } from '../lib/offline/outbox';
import { onApplied } from '../lib/offline/sync';
import { stayOf } from '../lib/offline/stay';
import { logger } from '../lib/logger';
import * as firestoreService from '../services/firestoreService';
import { useMemorizing } from './useMemorizing';
import { useMemorizingStreak } from './useMemorizingStreak';
import { useMemorizingYear } from './useMemorizingYear';

const NO_DAYS: ReadonlySet<string> = new Set();

export interface HomeMemorizingNow {
  now: MemorizingToday | null;
  /** "I'm back" (MEM-18). */
  endBreak: () => void;
}

export function useMemorizingToday(today: string): HomeMemorizingNow {
  const { user, pages, offline } = useApp();
  const { firebaseUser } = useAuth();
  const { prefs, save } = useMemorizing();
  const uid = user?.id ?? null;
  const active = prefs != null && !prefs.hidden;
  const kept = useMemorizedKept(uid, today);

  // A change that joins the outbox shows at once; one the server has just taken stays laid over what it gives (keepTaken).
  const [waiting, setWaiting] = useState('');
  const taken = useRef<{ day: string; entries: OutboxEntry[] }>({ day: today, entries: [] });
  // Signed in and connected, as it comes to be: a cold start draws the account before Auth has it, and a read then fails.
  const ready = active && firebaseUser?.uid === uid && !offline;
  const load = useCallback(() => {
    if (!ready || !uid) return;
    const stay = stayOf(uid);
    Promise.all([
      firestoreService.getMemorizationItemsForDay(today, uid),
      firestoreService.getMemorizingSessionsBetween(today, today, uid, true),
    ])
      .then(([items, sessions]) => keepMemorizedToday(uid, today, { items, sessions }, stay))
      // Offline, or before Auth: what is kept stays.
      .catch((err) => logger.log('[memorizing] today was not read', err));
  }, [ready, uid, today]);
  useFocusEffect(load);
  // The days before, for the streak and a break's end (MEM-18).
  const year = useMemorizingYear(uid, today, active, ready);
  // From the first, so a change the server takes before today was ever read is in it (todayKept).
  useEffect(() => {
    if (active && uid && kept === null) keepMemorizedToday(uid, today, NOTHING_TODAY);
  }, [active, uid, kept, today]);
  useEffect(() => {
    if (!active || !uid) return;
    taken.current = { day: today, entries: [] };
    const key = () => dayChangesKey(pendingEntries(uid), today);
    let last = key();
    setWaiting(last);
    const offApplied = onApplied((u, entry) => {
      if (u === uid) keepTaken(taken.current.entries, entry, today);
    });
    const off = subscribeOutbox((u) => {
      if (u !== uid) return;
      const next = key();
      if (next === last) return;
      last = next;
      setWaiting(next);
      load();
    });
    return () => {
      off();
      offApplied();
    };
  }, [active, uid, today, load]);

  const seen = useMemo(() => {
    if (!active || !uid) return null;
    const entries = [...(taken.current.day === today ? taken.current.entries : []), ...pendingEntries(uid)];
    const { items: memorized, sessions } = withChanges(kept ?? NOTHING_TODAY, entries, today, uid);
    // Today is what is worked out here; the year has the days before it.
    const marked = markedDays(year?.items ?? []);
    if (memorized.some((i) => i.pages.length > 0)) marked.add(today);
    else marked.delete(today);
    const worked = new Set(year?.sessions.map((s) => s.day) ?? []);
    if (sessions.length > 0) worked.add(today);
    else worked.delete(today);
    return { memorized, sessions, marked, worked };
    // `waiting` changes when a change joins or leaves the outbox.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, uid, today, kept, year, waiting]);
  const streak = useMemorizingStreak({
    uid,
    today,
    prefs: active ? prefs : null,
    marked: seen?.marked ?? NO_DAYS,
    worked: seen?.worked ?? NO_DAYS,
    from: year?.from ?? null,
    ready,
  });
  const now = useMemo(() => {
    if (!seen || !streak) return null;
    const { memorized, sessions, marked } = seen;
    // The day they last marked anything: the newest of those days and the pages' own dates (marked with no day's entry).
    let at = -Infinity;
    for (const p of pages)
      if (p.dateMemorized && p.status !== 'not_memorized') at = Math.max(at, Date.parse(p.dateMemorized) || -Infinity);
    let last = Number.isFinite(at) ? getRevisionDayForUser(user, new Date(at)) : null;
    for (const day of marked) if (day <= today && (last == null || day > last)) last = day;
    return memorizingToday({
      prefs: streak.held,
      items: memorized,
      sessions,
      streak: streak.streak,
      leftOff: (() => {
        const all = new Set(memorizedAyahs(pages));
        const at = leftOffAyah(pages, all, {
          // Today's entry from the year too: just after a goal is set, today hasn't been read yet.
          items: [...(year?.items ?? []), ...memorized],
          dayOf: (iso) => getRevisionDayForUser(user, new Date(iso)),
        });
        // With picks, Memorize goes to the pick under way (SEAL-9).
        return surahSetsEnabled() ? underWayAyah(pages, readPicks(user?.memorizingPicks), all, at) : at;
      })(),
      lastDay: last,
      today,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, streak, today, pages, year, user?.fajrBoundaryEnabled, user?.memorizingPicks]);
  const held = streak?.held;
  const endBreak = useCallback(() => {
    if (!held?.pausedOn) return;
    save(withoutBreak(held, today)).catch((err) => logger.warn('Could not end the break from memorizing', err));
  }, [held, save, today]);
  return { now, endBreak };
}
