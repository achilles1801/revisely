// The Memorized entries this phone knows, for where they left off (MEM-8, MEM-14): the year's copy and today's, with the changes still
// waiting laid over them. It reads nothing from the server, and has nothing while memorizing is off.

import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { getRevisionDayForUser } from '../lib/fajrBoundary';
import type { LatestEntries } from '../lib/memorizedPick';
import { useMemorizedKept, withChanges } from '../lib/memorizing/todayKept';
import { pendingEntries } from '../lib/offline/outbox';
import { memorizingEnabled } from '../lib/release/memorizing';
import { useKeptYear } from './useMemorizingYear';

export function useLatestEntries(): LatestEntries | undefined {
  const { user } = useApp();
  const uid = user?.id ?? null;
  const on = memorizingEnabled() && uid != null;
  const today = getRevisionDayForUser(user);
  const year = useKeptYear(uid, on);
  const kept = useMemorizedKept(on ? uid : null, today);
  return useMemo(() => {
    if (!on || !uid) return undefined;
    const items = year?.items ?? [];
    // Today's own copy has what the server took since the year was read: last, so it is the one taken for today.
    const todays = kept ? withChanges(kept, pendingEntries(uid), today, uid).items : null;
    return {
      items: todays ? [...items, ...todays] : items,
      dayOf: (iso) => getRevisionDayForUser(user, new Date(iso)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, uid, today, year, kept, user?.fajrBoundaryEnabled]);
}
