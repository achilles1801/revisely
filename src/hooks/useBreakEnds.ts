// A break taken on a day already marked (MEM-18, Revisely Dev) begins tomorrow and is on from now, so that day's own mark doesn't end
// it. What happens to the day after that is said here, as it happens: something more marked ends it, and everything taken back makes
// the day part of it. The one place a mark writes the goal's prefs. Mounted with Home, which always is.

import { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { logger } from '../lib/logger';
import { beginsTomorrow, withBreak, withoutBreak } from '../lib/memorizing/prefs';
import { useMemorizedKept, withChanges } from '../lib/memorizing/todayKept';
import { changesMemorized } from '../lib/memorizing/year';
import { touchesDay } from '../lib/offline/dayItems';
import { pendingEntries, subscribeOutbox } from '../lib/offline/outbox';
import { useMemorizing } from './useMemorizing';

export function useBreakEnds(today: string): void {
  const { user } = useApp();
  const { prefs, save } = useMemorizing();
  const uid = user?.id ?? null;
  const kept = useMemorizedKept(uid, today);
  const now = useRef({ prefs, save, kept });
  now.current = { prefs, save, kept };
  const on = prefs != null && beginsTomorrow(prefs, today);
  useEffect(() => {
    if (!on || !uid) return;
    const seen = new Set(pendingEntries(uid).map((e) => e.id));
    return subscribeOutbox((u) => {
      const { prefs: held, save: put, kept: day } = now.current;
      if (u !== uid || !held || !beginsTomorrow(held, today)) return;
      const fresh = pendingEntries(uid).filter((e) => !seen.has(e.id));
      fresh.forEach((e) => seen.add(e.id));
      const touching = fresh.filter((e) => changesMemorized(e) && touchesDay(e.op, today));
      if (touching.length === 0) return;
      const left = day && withChanges(day, pendingEntries(uid), today, uid).items.some((i) => i.pages.length > 0);
      const next = touching.some((e) => e.op.kind === 'memorization.mark')
        ? withoutBreak(held, today)
        : left === false
          ? withBreak({ ...held, pausedOn: null }, today, false)
          : null;
      if (next) put(next).catch((err) => logger.warn('Could not move the break from memorizing', err));
    });
  }, [on, uid, today]);
}
