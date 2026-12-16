// The year of memorized items and memorizing sessions (MEM-14, MEM-18, MEM-19, Revisely Dev): what the server gave, kept on the
// phone, with the changes still waiting on it laid over, as they come and go (ACT-13).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { getAuth } from 'firebase/auth';
import { activityKept, askActivity, keepActivity, useActivityKept } from '../lib/activityKept';
import { shiftDay } from '../lib/dayKeys';
import { logger } from '../lib/logger';
import { sessionsWith, yearSession, type MemorizingSession, type YearSession } from '../lib/memorizing/session';
import { changesMemorized, itemsWith, type YearItem } from '../lib/memorizing/year';
import { keptYear } from '../lib/memorizing/yearKept';
import type { OutboxEntry } from '../lib/offline/ops';
import { pendingEntries, subscribeOutbox } from '../lib/offline/outbox';
import { onApplied } from '../lib/offline/sync';
import { memorizingEnabled } from '../lib/release/memorizing';
import * as firestoreService from '../services/firestoreService';

/** As far back as Insights' year of memorization. */
export const SESSION_DAYS = 400;
const NO_ENTRIES: readonly OutboxEntry[] = [];
const NO_ITEMS: YearItem[] = [];
const NO_SESSION_DAYS: readonly YearSession[] = [];

const changesSessions = (e: OutboxEntry) => e.op.kind === 'memorizing.put' || e.op.kind === 'memorizing.delete';

/**
 * The changes of these kinds to lay over what the server gave: those waiting on this phone, and those it has taken while the screen
 * shows, so one just sent is there before the read that has it (lib/offline/dayItems keepTaken). `of` is the same function each time.
 */
function useChangesOver(uid: string | null | undefined, of: (e: OutboxEntry) => boolean): readonly OutboxEntry[] {
  const [over, setOver] = useState<readonly OutboxEntry[]>(NO_ENTRIES);
  const on = memorizingEnabled();
  useEffect(() => {
    if (!on || !uid) return;
    const taken: OutboxEntry[] = [];
    const read = () => {
      const seen = new Set(taken.map((e) => e.id));
      const now = [...taken, ...pendingEntries(uid).filter((e) => of(e) && !seen.has(e.id))];
      setOver((had) => (had.length === now.length && had.every((e, i) => e.id === now[i].id) ? had : now));
    };
    read();
    const offApplied = onApplied((u, e) => {
      if (u === uid && of(e) && !taken.some((x) => x.id === e.id)) taken.push(e);
    });
    const off = subscribeOutbox((u) => {
      if (u === uid) read();
    });
    return () => {
      offApplied();
      off();
      setOver(NO_ENTRIES);
    };
  }, [on, uid, of]);
  return over;
}

/** Sessions with the waiting changes laid over them. */
export function useSessionsOver<S extends Pick<MemorizingSession, 'id' | 'day'>>(
  served: readonly S[],
  uid: string | null | undefined,
): (S | MemorizingSession)[] {
  const over = useChangesOver(uid, changesSessions);
  return useMemo(
    () =>
      sessionsWith(
        served,
        over.map((e) => e.op),
      ),
    [served, over],
  );
}

/** Memorized items with the waiting changes laid over them: the timeline's and the streak's. */
export function useItemsOver(served: YearItem[], uid: string | null | undefined): YearItem[] {
  const over = useChangesOver(uid, changesMemorized);
  return useMemo(() => (uid && over.length > 0 ? itemsWith(served, over, uid) : served), [served, over, uid]);
}

/** Reads the year of memorized items and sessions (null: none were read), and keeps it on the phone. Throws when the items can't be read. */
export async function loadMemorizingYear(today: string): Promise<{ list: YearItem[]; sessions: YearSession[] | null }> {
  const from = shiftDay(today, -SESSION_DAYS);
  // Sessions that can't be read never keep the items from showing.
  const reading = memorizingEnabled()
    ? firestoreService
        .getMemorizingSessionsBetween(from, today, undefined, true)
        .then((all) => all.map(yearSession))
        .catch((err) => {
          logger.warn('Could not load the year of memorizing sessions', err);
          return null;
        })
    : null;
  // What the server takes while its answer is on the way may not be in it: laid over it, so the copy kept is never behind.
  const owner = getAuth().currentUser?.uid;
  const ask = owner ? askActivity(owner) : null;
  const meanwhile: OutboxEntry[] = [];
  const off = onApplied((u, e) => {
    if (u === owner) meanwhile.push(e);
  });
  try {
    const [found, sessions] = await Promise.all([
      firestoreService.getMemorizationsBetween(from, today, undefined, true),
      reading,
    ]);
    const list = owner && memorizingEnabled() && meanwhile.length > 0 ? itemsWith(found, meanwhile, owner) : found;
    const read = sessions
      ? sessionsWith(
          sessions,
          meanwhile.map((e) => e.op),
        ).map((s) => ('heldSecs' in s ? yearSession(s) : s))
      : null;
    if (owner && ask) {
      const known = read ?? activityKept(owner)?.year?.sessions;
      keepActivity(ask, 'year', { from, to: today, list, ...(known ? { sessions: known } : {}) });
    }
    return { list, sessions: read };
  } finally {
    off();
  }
}

export interface MemorizingYear {
  /** The day it begins on. */
  from: string;
  items: readonly YearItem[];
  sessions: readonly Pick<MemorizingSession, 'id' | 'day'>[];
}

/** The phone's copy of the year with the waiting changes laid over it; null until there is one. It reads nothing from the server. */
export function useKeptYear(uid: string | null | undefined, active: boolean): MemorizingYear | null {
  const kept = useActivityKept(active ? uid : null)?.year;
  const year = useMemo(() => (kept ? keptYear(uid) : null), [kept, uid]);
  const items = useItemsOver(year?.list ?? NO_ITEMS, active ? uid : null);
  const sessions = useSessionsOver(year?.sessions ?? NO_SESSION_DAYS, active ? uid : null);
  return useMemo(() => (year ? { from: year.from, items, sessions } : null), [year, items, sessions]);
}

/**
 * The year for the streak on Home (MEM-18): the phone's copy, read from the server once a day here (Activity reads it each time it
 * comes into view). Nothing is read while it isn't `active`; `ready`: signed in and connected, the server can be asked.
 */
export function useMemorizingYear(
  uid: string | null | undefined,
  today: string,
  active: boolean,
  ready: boolean,
): MemorizingYear | null {
  const year = useKeptYear(uid, active);
  const readFor = activityKept(active ? uid : null)?.year?.to;
  const [, redraw] = useState(0);
  const load = useCallback(() => {
    if (!active || !ready || readFor === today) return;
    loadMemorizingYear(today)
      .then(() => redraw((n) => n + 1))
      // Offline, or before Auth: what is kept stays.
      .catch((err) => logger.log('[memorizing] the year was not read', err));
  }, [active, ready, readFor, today]);
  useFocusEffect(load);
  return year;
}
