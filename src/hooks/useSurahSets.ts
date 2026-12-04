// Your surahs for this account (SEAL-1 to SEAL-9, Revisely Dev): his picks, the surah he is memorizing, what is memorized, the days his
// ayahs were first marked (every memorization item, read once a visit), and the model; and the ways what he chooses is kept.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getMemorizationItems } from '../services/firestoreService';
import { queueChange } from '../lib/offline/queue';
import { surahSetsEnabled } from '../lib/release/surahSets';
import { firstMarkedDays, surahSets, type SurahSets } from '../lib/surahSets/model';
import { readActive, readPicks, readSealsSeen, togglePick } from '../lib/surahSets/picks';
import { logger } from '../lib/logger';

export interface UseSurahSets {
  on: boolean;
  picks: number[];
  /** The surah he chose to memorize, as kept (SEAL-3); the model's `current` is it while it is a pick not memorized whole. */
  active: number | null;
  model: SurahSets;
  /** The juz whose sealing has been shown (SEAL-6). */
  seen: number[];
  /** A pick added or taken away (Edit, Add); taking away the surah he is memorizing leaves none chosen. */
  togglePick: (surah: number) => Promise<void>;
  /** He chooses a surah to memorize (SEAL-8): it is the one now, and one of his picks; the one before keeps what is memorized. */
  choose: (surah: number) => Promise<void>;
  /** None chosen: the one he was memorizing is memorized whole (SEAL-6). */
  clearActive: () => Promise<void>;
  saveSeen: (seen: number[]) => Promise<void>;
}

const NO_DAYS: ReadonlyMap<number, string> = new Map();

export function useSurahSets(): UseSurahSets {
  const { user, pages } = useApp();
  const on = surahSetsEnabled() && user != null;
  const picks = useMemo(() => readPicks(user?.memorizingPicks), [user?.memorizingPicks]);
  const seen = useMemo(() => readSealsSeen(user?.sealsSeen), [user?.sealsSeen]);
  const active = readActive(user?.activeSurah);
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
    () => surahSets(pages, picks, days?.uid === uid ? days.days : NO_DAYS, undefined, active),
    [pages, picks, days, uid, active],
  );
  const toggle = useCallback(
    async (surah: number) => {
      const next = togglePick(picks, surah);
      const off = active === surah && !next.includes(surah);
      await queueChange({ kind: 'user', fields: { memorizingPicks: next, ...(off ? { activeSurah: null } : {}) } });
    },
    [picks, active],
  );
  const choose = useCallback(
    async (surah: number) => {
      if (active === surah && picks.includes(surah)) return;
      await queueChange({
        kind: 'user',
        fields: {
          activeSurah: surah,
          ...(picks.includes(surah) ? {} : { memorizingPicks: readPicks([...picks, surah]) }),
        },
      });
    },
    [picks, active],
  );
  const clearActive = useCallback(async () => {
    await queueChange({ kind: 'user', fields: { activeSurah: null } });
  }, []);
  const saveSeen = useCallback(async (next: number[]) => {
    await queueChange({ kind: 'user', fields: { sealsSeen: readSealsSeen(next) } });
  }, []);
  return { on, picks, active, model, seen, togglePick: toggle, choose, clearActive, saveSeen };
}
