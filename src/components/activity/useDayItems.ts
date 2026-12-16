import { useEffect, useState } from 'react';
import * as firestoreService from '../../services/firestoreService';
import { logger } from '../../lib/logger';
import { dayChangesKey, joinedSince, overlayDayItems, type DayItems } from '../../lib/offline/dayItems';
import { pendingEntries, subscribeOutbox } from '../../lib/offline/outbox';
import { currentAccount } from '../../lib/offline/queue';

const withPending = (items: DayItems, day: string): DayItems => {
  const uid = currentAccount();
  return uid ? overlayDayItems(items, pendingEntries(uid), day, uid) : items;
};

/** How long the day's read goes unseen (a spinner only past it), and how long a sheet waits for it before it goes on without. */
export const READ_UNSEEN_MS = 300;
export const READ_WAIT_MS = 4000;

export interface DayRead {
  items: DayItems | null;
  /** This opening's read came, failed, or took longer than READ_WAIT_MS: what is offered can be shown, and added. */
  ready: boolean;
  /** Still reading past READ_UNSEEN_MS. */
  slow: boolean;
}

/**
 * One day's Activity items while `active` (an add sheet open): what the server has, with the changes
 * still waiting laid over it, read again when a change to that day joins or leaves the outbox.
 * Null until read.
 */
export function useDayItems(day: string, active: boolean): DayItems | null {
  return useDayRead(day, active).items;
}

/**
 * The same, and whether this opening's read is done: until it is, a page already added by hand isn't known, and would be offered
 * again (ACT-5). Never stuck: a read that fails or is slow ends it, with what there is.
 */
export function useDayRead(day: string, active: boolean): DayRead {
  const [items, setItems] = useState<DayItems | null>(null);
  // Each opening is told apart as it is first drawn, so nothing of the one before shows; while it closes it stays as it was.
  const [opening, setOpening] = useState({ n: 0, active: false });
  if (opening.active !== active) setOpening({ n: opening.n + (active ? 1 : 0), active });
  const [ended, setEnded] = useState(0);
  const [slow, setSlow] = useState(0);
  const { n: openingN } = opening;
  useEffect(() => {
    if (!active) return;
    const unseen = setTimeout(() => setSlow(openingN), READ_UNSEEN_MS);
    const wait = setTimeout(() => setEnded(openingN), READ_WAIT_MS);
    return () => {
      clearTimeout(unseen);
      clearTimeout(wait);
    };
  }, [active, openingN]);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let served: DayItems | null = null;
    let waiting = new Set<string>();
    let n = 0;
    const load = () => {
      const mine = ++n;
      // At once only when a change has joined; one that left is in what's shown already.
      const since = joinedSince(waiting, pendingEntries(currentAccount()), day);
      waiting = since.ids;
      if (since.joined && served) setItems(withPending(served, day));
      firestoreService
        .getActivityItemsForDay(day)
        .then((got) => {
          if (cancelled || mine !== n) return;
          served = got;
          setItems(withPending(got, day));
          setEnded(openingN);
        })
        .catch((err) => {
          logger.warn('Could not read the day’s Activity items', err);
          if (!cancelled && mine === n && !served) setItems(withPending({ revisions: [], memorized: [], reads: [], doneAhead: [] }, day));
          if (!cancelled && mine === n) setEnded(openingN);
        });
    };
    load();
    let key = dayChangesKey(pendingEntries(currentAccount()), day);
    const unsubscribe = subscribeOutbox((uid) => {
      if (uid !== currentAccount()) return;
      const next = dayChangesKey(pendingEntries(uid), day);
      if (next === key) return;
      key = next;
      load();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [day, active, openingN]);
  return { items, ready: ended === openingN, slow: slow === openingN };
}

/** The pages already revised for `day`: its own items' pages (the session's and those added by hand). */
export function revisedOnDay(items: DayItems | null, day: string): number[] {
  if (!items) return [];
  return [...new Set(items.revisions.filter((r) => r.day === day && r.countsFor === day).flatMap((r) => r.pages))];
}
