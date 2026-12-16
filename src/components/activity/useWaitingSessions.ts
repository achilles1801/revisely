import { useCallback, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import type { ActivityItemsData } from '../../lib/activityKept';
import { pendingEntries } from '../../lib/offline/outbox';
import type { OutboxEntry } from '../../lib/offline/ops';
import { currentAccount } from '../../lib/offline/queue';
import { overlaySessionItems, sessionDaysIn } from '../../lib/offline/sessionItems';
import { onApplied } from '../../lib/offline/sync';

/**
 * Activity's items with the revision sessions this phone has changed laid over them (SYNC-9): a session finished shows at
 * once, offline too, whatever waits ahead of it in the outbox, as Home shows it. `lay` is new whenever the account's
 * sessions change (a change joins, or the server answers), so what draws from it draws again.
 *
 * A change the server has taken stays laid over until a read that started after it is in (`asking`, then `answered`): the
 * read before it doesn't have its items yet. Told apart by a count, not the clock, which can stand still (a test's).
 */
export function useWaitingSessions() {
  const { user, sessionFor, logs } = useApp();
  const taken = useRef<{ entry: OutboxEntry; n: number }[]>([]);
  const count = useRef(0);
  useEffect(
    () =>
      onApplied((uid, entry) => {
        if (uid === currentAccount() && sessionDaysIn([entry]).length > 0) taken.current.push({ entry, n: ++count.current });
      }),
    [],
  );
  /** A read starts: what it returns to `answered`. */
  const asking = useCallback(() => ++count.current, []);
  /** The read `asked` is in: the changes taken before it started are in it. */
  const answered = useCallback((asked: number) => {
    taken.current = taken.current.filter((t) => t.n > asked);
  }, []);
  const uid = user?.id ?? null;
  const lay = useCallback(
    (data: ActivityItemsData, from: string, to: string): ActivityItemsData => {
      if (!uid) return data;
      const entries = [...taken.current.map((t) => t.entry), ...pendingEntries(uid)].filter((e) =>
        sessionDaysIn([e]).some((day) => day >= from && day <= to),
      );
      if (entries.length === 0) return data;
      const revisions = overlaySessionItems(data.revisions, entries, sessionFor, uid, (i) => ({
        id: i.id,
        day: i.day,
        countsFor: i.countsFor,
        pages: i.pages,
        skipped: i.skipped,
        assigned: i.assigned,
        minutes: i.minutes,
        ...(i.timedPages ? { timedPages: i.timedPages } : {}),
        ...(i.pageSecs ? { pageSecs: i.pageSecs } : {}),
        occurredAt: i.occurredAt,
      }));
      return revisions === data.revisions ? data : { ...data, revisions: [...revisions] };
    },
    // `logs`: the account's sessions as this phone holds them changed, so lay them again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, sessionFor, logs],
  );
  return { lay, asking, answered };
}
