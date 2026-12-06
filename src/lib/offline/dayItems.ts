// One Activity day's items with the changes still waiting in the outbox laid over them (ACT-13).
// An add from the day's + goes to the outbox first; the day shows it at once, online or not, the way
// the daily log shows a note still waiting (overlayJournal). Pure: the screens pass what they read.

import { readItemFor } from '../readItems';
import { memorizedMinutesAfter } from '../activityAdd';
import type { OutboxEntry, OutboxOp } from './ops';
import { ayahsOfPages, pageOfAyah, sortedAyahs } from '../ayahKeys';
import { entryAfterEdit } from '../memorizedEntry';
import { sessionsWith, type MemorizingSession } from '../memorizing/session';
import { isSessionItem, sessionDaysIn, type SessionOf } from './sessionItems';
import { revisionItemsFor } from '../revisionItems';

export interface DayItems {
  revisions: {
    id: string;
    day: string;
    countsFor: string;
    pages: number[];
    skipped: number[];
    assigned: number[];
    minutes: number | null;
  }[];
  memorized: {
    id: string;
    day: string;
    pages: number[];
    minutes?: number | null;
    updatedAt?: number | null;
    verses?: number[];
  }[];
  reads: { id: string; day: string; pages: number[]; minutes: number | null; occurredAt: number | null }[];
  doneAhead: { fromDay: string; pages: number[] }[];
  /** The day's memorizing sessions (MEM-19, Revisely Dev), oldest first; absent where nobody reads them. */
  sessions?: MemorizingSession[];
}

/**
 * Whether a change can alter what `day` shows in Activity: its items, its notes or its timed reads.
 * A change whose day can't be told from the change itself (a timed read's pages, pages un-memorized)
 * counts for every day.
 */
export function touchesDay(op: OutboxOp, day: string): boolean {
  switch (op.kind) {
    case 'revision.add':
      return op.item.day === day || op.item.countsFor === day;
    case 'revision.delete':
    case 'memorization.mark':
    case 'memorization.delete':
    case 'memorization.edit':
      return op.day === day;
    case 'memorization.unmark':
      return op.day == null || op.day === day;
    case 'memorizing.put':
      return op.session.day === day;
    case 'memorizing.delete':
    case 'reading.pages':
    case 'reading.delete':
      return true;
    case 'reading.add':
      return op.session.date === day;
    case 'session.add':
      return op.date === day || Object.keys(op.ahead ?? {}).includes(day);
    case 'session.edit':
    case 'session.delete':
    case 'session.assigned':
    case 'session.time':
      return op.id === day;
    case 'journal.entry.add':
    case 'journal.entry.edit':
    case 'journal.entry.delete':
    case 'journal.delete':
      return op.date === day;
    case 'journal.save':
      return op.entry.date === day;
    default:
      return false;
  }
}

/**
 * The changes to `day` the server has taken while a screen shows it, kept to lay over what the
 * server gives: a read can come back without a change it has just taken (seen on the Android
 * emulator: a Memorized add vanished until the day was opened again, Nov 2026). Every change here is
 * absolute, so laying one over a copy that has it already changes nothing.
 */
export function keepTaken(taken: OutboxEntry[], entry: OutboxEntry, day: string): void {
  if (touchesDay(entry.op, day) && !taken.some((e) => e.id === entry.id)) taken.push(entry);
}

/**
 * Whether a change touching `day` has joined the outbox since `before` (the ids it held then), and
 * the ids it holds now. A change that joined is laid over what's shown at once; one that left has
 * reached the server, and what's shown (which already has it) stays until the server's copy comes:
 * redrawn from an older copy, the add vanished until that read came back (Nov 2026).
 */
export function joinedSince(
  before: ReadonlySet<string>,
  entries: readonly OutboxEntry[],
  day: string,
): { joined: boolean; ids: Set<string> } {
  const ids = new Set(entries.filter((e) => touchesDay(e.op, day)).map((e) => e.id));
  return { joined: [...ids].some((id) => !before.has(id)), ids };
}

/** The ids of the waiting changes that touch `day`, in order: when it changes, the day reloads. */
export function dayChangesKey(entries: readonly OutboxEntry[], day: string): string {
  return entries
    .filter((e) => touchesDay(e.op, day))
    .map((e) => e.id)
    .join(',');
}

/**
 * `items` (what the server gave for `day`) with the waiting changes laid over them, oldest first:
 * a Revised item added by hand (or deleted), pages memorized (merged into the day's item, as the server merges
 * them), a memorization removed, pages un-memorized, and timed reads added, edited or deleted.
 */
export function overlayDayItems(
  items: DayItems,
  entries: readonly OutboxEntry[],
  day: string,
  uid: string,
  sessionOf?: SessionOf,
): DayItems {
  let { revisions, memorized, reads, sessions, doneAhead } = items;
  const seen = new Set<string>();
  for (const e of entries) {
    // A change taken by the server and still in the outbox is listed twice: once is enough.
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const op = e.op;
    if (op.kind === 'revision.add' && op.item.day === day) {
      const { id, countsFor, pages, skipped, assigned, minutes } = op.item;
      revisions = [...revisions.filter((r) => r.id !== id), { id, day, countsFor, pages, skipped, assigned, minutes }];
    } else if (op.kind === 'revision.delete' && op.day === day) {
      revisions = revisions.filter((r) => r.id !== op.id);
    } else if (op.kind === 'memorization.mark' && op.day === day) {
      const prev = memorized.find((m) => m.id === day);
      const pages = [...new Set([...(prev?.pages ?? []), ...op.pages])].sort((a, b) => a - b);
      // Minutes join once, as the server joins them (ACT-5): laid over a copy that has them already
      // (a change the server has taken), they add nothing.
      const timed = memorizedMinutesAfter(prev ?? null, { minutes: op.minutes ?? null, at: op.at });
      // Ayahs merge as the server merges them (firestoreService.addMemorizationPages).
      const byAyah = (op.verses && op.verses.length > 0) || (prev?.verses && prev.verses.length > 0);
      const verses = byAyah
        ? sortedAyahs([
            ...(prev?.verses ?? []),
            ...(op.verses ?? []),
            ...(op.verses && op.verses.length > 0 ? [] : ayahsOfPages(op.pages)),
          ])
        : undefined;
      memorized = [
        ...memorized.filter((m) => m.id !== day),
        { id: day, day, pages, minutes: timed.minutes, updatedAt: timed.updatedAt, ...(verses ? { verses } : {}) },
      ];
    } else if (op.kind === 'memorization.delete' && op.day === day) {
      memorized = memorized.filter((m) => m.id !== op.id);
    } else if (op.kind === 'memorization.edit' && op.day === day) {
      // In its place: the entry keeps its id, so its notes stay under it (MEM-15).
      const prev = memorized.find((m) => m.id === op.id);
      const after = entryAfterEdit(prev ?? null, op);
      const { verses: _old, ...rest } = prev ?? { id: op.id, day };
      const now = after && { ...rest, ...after, ...(op.minutes !== undefined ? { minutes: op.minutes } : {}) };
      memorized = prev
        ? memorized.flatMap((m) => (m.id !== op.id ? [m] : now ? [now] : []))
        : now
          ? [...memorized, now]
          : memorized;
    } else if (op.kind === 'memorization.unmark') {
      // As the server does it (firestoreService.removeMemorizationPages): from that day's item alone
      // when the change names one (an Undo, ACT-7), else from every item.
      const drop = new Set(op.pages);
      const dropAyahs = new Set(op.verses ?? []);
      memorized = memorized
        .map((m) => {
          if (op.day != null && m.day !== op.day) return m;
          const verses = m.verses?.filter((k) => !dropAyahs.has(k) && !drop.has(pageOfAyah(k)));
          const hadAyahs = new Set((m.verses ?? []).map((k) => pageOfAyah(k)));
          const keepsAyahs = new Set((verses ?? []).map((k) => pageOfAyah(k)));
          const pages = m.pages.filter((p) => !drop.has(p) && (!hadAyahs.has(p) || keepsAyahs.has(p)));
          const { verses: _old, ...rest } = m;
          return { ...rest, pages, ...(verses && verses.length > 0 ? { verses } : {}) };
        })
        .filter((m) => m.pages.length > 0);
    } else if (op.kind === 'reading.add' && op.session.date === day) {
      const r = readItemFor(op.id, uid, op.session);
      reads = [
        ...reads.filter((x) => x.id !== op.id),
        { id: r.id, day: r.day, pages: r.pages, minutes: r.minutes, occurredAt: r.occurredAt },
      ];
    } else if (op.kind === 'reading.pages') {
      reads = reads.map((x) => (x.id === op.id ? { ...x, pages: op.pages } : x));
    } else if (op.kind === 'reading.delete') {
      reads = reads.filter((x) => x.id !== op.id);
    } else if (sessions && (op.kind === 'memorizing.put' || op.kind === 'memorizing.delete')) {
      sessions = sessionsWith(sessions, [op], day);
    }
  }
  // A revision session with a change here: its items as it will write them (SYNC-9), from the session as this phone holds
  // it. The day's own session gives its Revised items; an earlier day's gives the pages it revised ahead of this one.
  if (sessionOf) {
    for (const from of sessionDaysIn(entries)) {
      const session = sessionOf(from);
      if (session === undefined) continue;
      const written = session ? revisionItemsFor(session, uid) : [];
      if (from === day) {
        revisions = [
          ...revisions.filter((r) => !isSessionItem(r, day)),
          ...written.map(({ id, countsFor, pages, skipped, assigned, minutes }) => ({
            id,
            day,
            countsFor,
            pages,
            skipped,
            assigned,
            minutes,
          })),
        ];
      } else {
        const ahead = written.filter((i) => i.countsFor === day).map((i) => ({ fromDay: from, pages: i.pages }));
        if (ahead.length > 0 || doneAhead.some((d) => d.fromDay === from))
          doneAhead = [...doneAhead.filter((d) => d.fromDay !== from), ...ahead];
      }
    }
  }
  return revisions === items.revisions &&
    memorized === items.memorized &&
    reads === items.reads &&
    sessions === items.sessions &&
    doneAhead === items.doneAhead
    ? items
    : { ...items, revisions, memorized, reads, doneAhead, ...(sessions ? { sessions } : {}) };
}
