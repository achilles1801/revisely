// A revision session's Activity items as they will be once its changes reach the server (SYNC-9).
//
// The server writes a session's items beside the session (lib/offline/apply, mirrorRevisionItems), so Activity, which
// reads items, only saw a finished session once the outbox had sent it. Behind a write that waited (a take's record,
// 1 min 45 s on Majd's phone, Dec 6 2026), Activity and the day's journal showed the session unfinished until the app
// was opened again. Home didn't wait: it lays the outbox over the account's sessions (AppContext). Now Activity does
// the same with the session as this phone holds it. Pure: the screens pass what they read.

import type { FirestoreSession } from '../../types/firestore';
import { revisionItemsFor, type RevisionItem } from '../revisionItems';
import type { OutboxEntry } from './ops';

/** The session as this phone holds it with the waiting changes in; null: it has none; undefined: it can't tell. */
export type SessionOf = (day: string) => FirestoreSession | null | undefined;

/** The days whose revision session one of `entries` changes. */
export function sessionDaysIn(entries: readonly OutboxEntry[]): string[] {
  const days = new Set<string>();
  for (const { op } of entries) {
    if (op.kind === 'session.add') days.add(op.date);
    else if (
      op.kind === 'session.edit' ||
      op.kind === 'session.delete' ||
      op.kind === 'session.assigned' ||
      op.kind === 'session.time' ||
      op.kind === 'session.timed'
    )
      days.add(op.id);
  }
  return [...days];
}

/** One of the items a session writes for its day `day`: its own, or one for a day it revised ahead of. */
export function isSessionItem(item: { id: string; day: string }, day: string): boolean {
  return item.day === day && (item.id === day || item.id.startsWith(`${day}-ahead-`));
}

/**
 * Revision items with each session `entries` change laid over them: that session's items as it will write them,
 * in place of the ones read. A session the phone can't tell (`sessionOf` undefined) keeps what was read.
 */
export function overlaySessionItems<T extends { id: string; day: string }>(
  items: readonly T[],
  entries: readonly OutboxEntry[],
  sessionOf: SessionOf,
  uid: string,
  shape: (item: RevisionItem) => T,
): readonly T[] {
  let out = items;
  for (const day of sessionDaysIn(entries)) {
    const session = sessionOf(day);
    if (session === undefined) continue;
    const written = session ? revisionItemsFor(session, uid) : [];
    out = [...out.filter((i) => !isSessionItem(i, day)), ...written.map(shape)];
  }
  return out;
}
