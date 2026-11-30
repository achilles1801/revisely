// Home's memorizing today (HOME-11, Revisely Dev): today's memorized items, the server's (kept on the phone) with the changes
// still waiting laid over them, against the goal. Reads nothing for an account without a goal.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { getRevisionDayForUser } from '../lib/fajrBoundary';
import { memorizedAyahs } from '../lib/memorizedAyahs';
import { leftOffAyah } from '../lib/memorizedPick';
import { memorizingToday, type MemorizingToday } from '../lib/memorizing/today';
import { keepMemorizedToday, NOTHING_TODAY, useMemorizedKept, withChanges } from '../lib/memorizing/todayKept';
import { dayChangesKey, keepTaken } from '../lib/offline/dayItems';
import type { OutboxEntry } from '../lib/offline/ops';
import { pendingEntries, subscribeOutbox } from '../lib/offline/outbox';
import { onApplied } from '../lib/offline/sync';
import { logger } from '../lib/logger';
import * as firestoreService from '../services/firestoreService';
import { useMemorizing } from './useMemorizing';

export function useMemorizingToday(today: string): MemorizingToday | null {
  const { user, pages, offline } = useApp();
  const { firebaseUser } = useAuth();
  const { prefs } = useMemorizing();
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
    Promise.all([
      firestoreService.getMemorizationItemsForDay(today, uid),
      firestoreService.getMemorizingSessionsBetween(today, today, uid, true),
    ])
      .then(([items, sessions]) => keepMemorizedToday(uid, today, { items, sessions }))
      // Offline, or before Auth: what is kept stays.
      .catch((err) => logger.log('[memorizing] today was not read', err));
  }, [ready, uid, today]);
  useFocusEffect(load);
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

  return useMemo(() => {
    if (!active || !uid) return null;
    const entries = [...(taken.current.day === today ? taken.current.entries : []), ...pendingEntries(uid)];
    const { items: memorized, sessions } = withChanges(kept ?? NOTHING_TODAY, entries, today, uid);
    // The day they last marked anything: the newest of the pages' own dates, or today's item.
    let at = -Infinity;
    for (const p of pages)
      if (p.dateMemorized && p.status !== 'not_memorized') at = Math.max(at, Date.parse(p.dateMemorized) || -Infinity);
    const last = memorized.length > 0 ? today : Number.isFinite(at) ? getRevisionDayForUser(user, new Date(at)) : null;
    return memorizingToday({
      prefs,
      items: memorized,
      sessions,
      leftOff: leftOffAyah(pages, new Set(memorizedAyahs(pages))),
      lastDay: last,
      today,
    });
    // `waiting` changes when a change joins or leaves the outbox.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, uid, today, kept, waiting, pages, prefs, user?.fajrBoundaryEnabled]);
}
