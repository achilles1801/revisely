// What was memorized before the year Activity keeps (MEM-14, Revisely Dev): the timeline goes on into it, a part at a time, when asked.

import { useCallback, useRef, useState } from 'react';
import { logger } from '../lib/logger';
import type { YearSession } from '../lib/memorizing/session';
import { yearSession } from '../lib/memorizing/session';
import type { YearItem } from '../lib/memorizing/year';
import * as firestoreService from '../services/firestoreService';

/** Days with something memorized, a tap. */
const PART = 120;

export interface EarlierMemorizing {
  items: readonly YearItem[];
  sessions: readonly YearSession[];
  /** The newest day older than all of them: null for none, undefined until asked. */
  next: string | null | undefined;
  loading: boolean;
  /** Asks whether there is anything older: one document. */
  look: () => void;
  /** Reads the part that begins there. */
  load: () => void;
}

/** `oldest`: the oldest day already here, or the day the year begins on when there is none. */
export function useEarlierMemorizing(uid: string | null | undefined, oldest: string | null): EarlierMemorizing {
  const [part, setPart] = useState<{
    uid: string;
    items: YearItem[];
    sessions: YearSession[];
    next: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const mine = part && part.uid === uid ? part : null;
  const before = mine && mine.items.length > 0 ? mine.items[0].day : oldest;

  const look = useCallback(() => {
    if (!uid || !oldest || busy.current) return;
    busy.current = true;
    firestoreService
      .getMemorizationsBefore(oldest, 1, uid)
      .then((found) => setPart({ uid, items: [], sessions: [], next: found[0]?.day ?? null }))
      // Offline: not known, so nothing is said of it; asked again the next time the page is opened.
      .catch((err) => logger.log('[memorizing] what is older was not read', err))
      .finally(() => {
        busy.current = false;
      });
  }, [uid, oldest]);

  const load = useCallback(() => {
    if (!uid || !before || busy.current) return;
    busy.current = true;
    setLoading(true);
    firestoreService
      .getMemorizationsBefore(before, PART + 1, uid)
      .then(async (found) => {
        // Newest first; one more than a part says whether there is another.
        const items = found.slice(0, PART).reverse();
        const next = found.length > PART ? found[PART].day : null;
        // The last part has every session before it too: worked on before anything was marked.
        const from = next == null ? FIRST : items[0].day;
        const sessions = await firestoreService.getMemorizingSessionsBetween(from, before, uid).catch(() => []);
        setPart((was) => {
          const had = was?.uid === uid ? was : null;
          return {
            uid,
            items: [...items, ...(had?.items ?? [])],
            sessions: [...sessions.filter((s) => s.day < before).map(yearSession), ...(had?.sessions ?? [])],
            next,
          };
        });
      })
      .catch((err) => logger.warn('Could not read what was memorized earlier', err))
      .finally(() => {
        busy.current = false;
        setLoading(false);
      });
  }, [uid, before]);

  return {
    items: mine?.items ?? NONE,
    sessions: mine?.sessions ?? NO_SESSIONS,
    next: mine ? mine.next : undefined,
    loading,
    look,
    load,
  };
}

/** Before any account. */
const FIRST = '2020-01-01';
const NONE: readonly YearItem[] = [];
const NO_SESSIONS: readonly YearSession[] = [];
