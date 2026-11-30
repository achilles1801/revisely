// Memorizing sessions as a screen lists them (MEM-19, Revisely Dev): what the server gave with the changes still waiting on this
// phone laid over them, as they come and go (ACT-13).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useActivityReload } from '../components/activity/useActivityReload';
import { shiftDay } from '../lib/dayKeys';
import { logger } from '../lib/logger';
import { sessionsWith, type MemorizingSession } from '../lib/memorizing/session';
import type { OutboxEntry } from '../lib/offline/ops';
import { pendingEntries, subscribeOutbox } from '../lib/offline/outbox';
import { onApplied } from '../lib/offline/sync';
import { memorizingEnabled } from '../lib/release/memorizing';
import * as firestoreService from '../services/firestoreService';

/** As far back as Insights' year of memorization. */
export const SESSION_DAYS = 400;
const NO_ENTRIES: readonly OutboxEntry[] = [];
const NONE: MemorizingSession[] = [];

const ofSessions = (e: OutboxEntry) => e.op.kind === 'memorizing.put' || e.op.kind === 'memorizing.delete';

/**
 * Sessions with the changes waiting on this phone, and those the server has taken while the screen shows, laid over them: one
 * just sent is there before the read that has it (lib/offline/dayItems keepTaken).
 */
export function useSessionsOver<S extends Pick<MemorizingSession, 'id' | 'day'>>(
  served: readonly S[],
  uid: string | null | undefined,
): (S | MemorizingSession)[] {
  const [over, setOver] = useState<readonly OutboxEntry[]>(NO_ENTRIES);
  const on = memorizingEnabled();
  useEffect(() => {
    if (!on || !uid) return;
    const taken: OutboxEntry[] = [];
    const read = () => {
      const seen = new Set(taken.map((e) => e.id));
      const now = [...taken, ...pendingEntries(uid).filter((e) => ofSessions(e) && !seen.has(e.id))];
      setOver((had) => (had.length === now.length && had.every((e, i) => e.id === now[i].id) ? had : now));
    };
    read();
    const offApplied = onApplied((u, e) => {
      if (u === uid && ofSessions(e) && !taken.some((x) => x.id === e.id)) taken.push(e);
    });
    const off = subscribeOutbox((u) => {
      if (u === uid) read();
    });
    return () => {
      offApplied();
      off();
      setOver(NO_ENTRIES);
    };
  }, [on, uid]);
  return useMemo(
    () =>
      sessionsWith(
        served,
        over.map((e) => e.op),
      ),
    [served, over],
  );
}

/** Every session of the last SESSION_DAYS, read again as the screen comes into focus; none with the switch off. */
export function useMemorizingSessions(uid: string | null | undefined, today: string): MemorizingSession[] {
  const [served, setServed] = useState<MemorizingSession[]>(NONE);
  const load = useCallback(async () => {
    if (!memorizingEnabled() || !uid) return;
    await firestoreService
      .getMemorizingSessionsBetween(shiftDay(today, -SESSION_DAYS), today, uid)
      .then(setServed)
      .catch((err) => logger.warn('Could not read the memorizing sessions', err));
  }, [uid, today]);
  useActivityReload(load, undefined, true);
  return useSessionsOver(served, uid) as MemorizingSession[];
}
