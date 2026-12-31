// Memorizing sessions as All activity lists them (MEM-19, Revisely Dev): what the server gave with the changes still waiting on this
// phone laid over them, as they come and go (ACT-13).

import { useCallback, useState } from 'react';
import { useActivityReload } from '../components/activity/useActivityReload';
import { shiftDay } from '../lib/dayKeys';
import { keepSame } from '../lib/sameData';
import { logger } from '../lib/logger';
import type { MemorizingSession } from '../lib/memorizing/session';
import { memorizingEnabled } from '../lib/release/memorizing';
import * as firestoreService from '../services/firestoreService';
import { SESSION_DAYS, useSessionsOver } from './useMemorizingYear';

const NONE: MemorizingSession[] = [];

/** Every session of the last SESSION_DAYS, read again as the screen comes into focus; none with the switch off. */
export function useMemorizingSessions(uid: string | null | undefined, today: string): MemorizingSession[] {
  const [served, setServed] = useState<MemorizingSession[]>(NONE);
  const load = useCallback(async () => {
    if (!memorizingEnabled() || !uid) return;
    await firestoreService
      .getMemorizingSessionsBetween(shiftDay(today, -SESSION_DAYS), today, uid)
      .then((sessions) => setServed((had) => keepSame(had, sessions)))
      .catch((err) => logger.warn('Could not read the memorizing sessions', err));
  }, [uid, today]);
  useActivityReload(load, undefined, true);
  return useSessionsOver(served, uid) as MemorizingSession[];
}
