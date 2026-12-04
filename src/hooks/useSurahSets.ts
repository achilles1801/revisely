// Your surahs for this account (SEAL-1 to SEAL-6, Revisely Dev): his picks, what is memorized, the days his ayahs were first marked
// (every memorization item, read once a visit), and the model; and the two ways what he chooses is kept, each a change of its own.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getMemorizationItems } from '../services/firestoreService';
import { queueChange } from '../lib/offline/queue';
import { surahSetsEnabled } from '../lib/release/surahSets';
import { firstMarkedDays, surahSets, type SurahSets } from '../lib/surahSets/model';
import { readPicks, readSealsSeen } from '../lib/surahSets/picks';
import { logger } from '../lib/logger';

export interface UseSurahSets {
  on: boolean;
  picks: number[];
  model: SurahSets;
  /** The juz whose sealing has been shown (SEAL-6). */
  seen: number[];
  savePicks: (picks: number[]) => Promise<void>;
  saveSeen: (seen: number[]) => Promise<void>;
}

const NO_DAYS: ReadonlyMap<number, string> = new Map();

export function useSurahSets(): UseSurahSets {
  const { user, pages } = useApp();
  const on = surahSetsEnabled() && user != null;
  const picks = useMemo(() => readPicks(user?.memorizingPicks), [user?.memorizingPicks]);
  const seen = useMemo(() => readSealsSeen(user?.sealsSeen), [user?.sealsSeen]);
  const [days, setDays] = useState<{ uid: string; days: ReadonlyMap<number, string> } | null>(null);
  const uid = user?.id ?? null;
  useEffect(() => {
    if (!on || !uid || picks.length === 0 || days?.uid === uid) return;
    let live = true;
    getMemorizationItems(uid)
      .then((items) => live && setDays({ uid, days: firstMarkedDays(items) }))
      .catch((err) => logger.warn('Could not read the memorization items for the pick numbers', err));
    return () => {
      live = false;
    };
  }, [on, uid, picks.length, days?.uid]);
  const model = useMemo(
    () => surahSets(pages, picks, days?.uid === uid ? days.days : NO_DAYS),
    [pages, picks, days, uid],
  );
  const savePicks = useCallback(async (next: number[]) => {
    await queueChange({ kind: 'user', fields: { memorizingPicks: readPicks(next) } });
  }, []);
  const saveSeen = useCallback(async (next: number[]) => {
    await queueChange({ kind: 'user', fields: { sealsSeen: readSealsSeen(next) } });
  }, []);
  return { on, picks, model, seen, savePicks, saveSeen };
}
