// The changes the app makes to an account, as kept in the outbox until the
// server has them. Each one is plain JSON (times in milliseconds) and gives the
// same result when applied twice: values are absolute, page lists merge as
// sets, and a session's minutes are "at least" a number. Replaying the change
// at the head of the queue (the app closed after the server took it but before
// it was crossed off) changes nothing.
//
// The same pure functions show a pending change on the phone (overlay) and
// apply it on the server (sync.ts, inside a transaction for sessions), so what
// the user sees is what the server ends up with.

import type { TimedSitting } from '../../types/firestore';
import type { FirestorePage, FirestoreSession, FirestoreUser, PageStatus, WeaknessRating } from '../../types/firestore';
import type { JournalEntry, JournalNote } from '../../types';
import { journalDayFromEntries, LEGACY_NOTE_ID, legacyJournalNotes } from '../journal';
import { tsFromMillis } from './codec';
import { aheadWithin, mergeAhead, withoutCredit } from '../aheadCredit';
import { withPhone, type PageSecs } from '../time/pageSecs';

/** The `ahead` field only where there is credit: a session without it writes as before. */
const aheadField = (ahead: Record<string, number[]> | undefined) =>
  ahead && Object.keys(ahead).length > 0 ? { ahead } : {};
/** As aheadField, but a session that had credit (`existing`) is written even when none is left, to clear it. */
const sessionAheadField = (existing: Record<string, number[]> | undefined, ahead: Record<string, number[]>) =>
  existing !== undefined || Object.keys(ahead).length > 0 ? { ahead } : {};

/** User document fields: absolute values; "notifications.enabled" style keys for nested ones. */
export type UserFields = Record<string, unknown>;

export interface PageFields {
  pageNumber: number;
  status?: PageStatus;
  dateMemorized?: number | null;
  lastRevisedAt?: number | null;
  weaknessRating?: WeaknessRating;
  totalRevisionCount?: number;
  skipCount?: number;
  /** A partly memorized page's ayahs (MEM-1); null clears them (the page is whole, or none). */
  verses?: number[] | null;
}

export interface WeaknessChange {
  pageNumber: number;
  newRating: number;
  /** When the rating was given (ms): with the page, it identifies the change. */
  changedAt: number;
}

export type OutboxOp =
  | { kind: 'user'; fields: UserFields }
  | { kind: 'pages'; pages: PageFields[] }
  /** A memorization item is removed (its pages are un-marked by the pages change beside it). */
  | { kind: 'memorization.delete'; day: string; id: string }
  /** Pages memorized today (the manager's "Today"): merged into the day's memorization item, with
   *  the minutes the Memorized add sheet was given, if any (they add to the day's). */
  | { kind: 'memorization.mark'; day: string; pages: number[]; at: number; minutes?: number | null; verses?: number[] }
  /** Pages un-memorized: removed from the items that hold them; `verses`, ayahs taken off (MEM-3), from theirs.
   *  With `day`, from that day's item alone (Undo of an add on the Day, ACT-7). */
  | { kind: 'memorization.unmark'; pages: number[]; verses?: number[]; day?: string }
  /** A day's Memorized entry edited (MEM-15): the ayahs that join it and those that leave it (nothing left: it goes), and
   *  its minutes when they changed (the number itself; null: none). `at`: an entry made again by an Undo is dated it. */
  | {
      kind: 'memorization.edit';
      day: string;
      id: string;
      add: number[];
      remove: number[];
      minutes?: number | null;
      at: number;
    }
  /** A Revised item added by hand (Activity's add sheet): one write, never merged. */
  | { kind: 'revision.add'; item: import('../revisionItems').RevisionItem }
  /** A Revised item added by hand, deleted from the day's Revised block (ACT-7). */
  | { kind: 'revision.delete'; day: string; id: string }
  | {
      kind: 'session.add';
      date: string;
      assignedPages: number[];
      pagesRevised: number[];
      pagesSkipped: number[];
      weaknessUpdates: WeaknessChange[];
      /** The session's minutes once this is in, as this phone sees it. */
      durationAtLeast: number;
      /**
       * The minutes this change adds. The server adds them to what it has
       * (another phone's minutes count too), unless it already has
       * `durationAtLeast`: then this change is in already (sent twice).
       */
      durationAdd?: number;
      /** Its minutes come in a change of their own (session.time, SET-9): this one leaves the session's as they are, none for a new one. */
      untimed?: boolean;
      /** Pages of this change credited to another day (lib/aheadCredit): day → pages. */
      ahead?: Record<string, number[]>;
      /**
       * Pages taken off a day's credit, merged against what the server has: a page from Insights that now counts for
       * its own later day (in `ahead`) instead of the day it was put in front of (AHEAD-3). Day → pages.
       */
      uncredit?: Record<string, number[]>;
      /** Every page this session holds as revised, catch-up pages included (SESS-7). Absent: pagesRevised and the ahead pages. */
      checked?: number[];
    }
  | {
      kind: 'session.edit';
      id: string;
      addRevised: number[];
      removeRevised: number[];
      pagesSkipped: number[];
      durationMinutes: number | null;
      weaknessUpdates: WeaknessChange[];
      /** The session's whole `ahead` map after the edit (absent: unchanged). */
      ahead?: Record<string, number[]>;
      /** Every page the session holds as revised after the edit, catch-up pages included (SESS-7). */
      checked?: number[];
    }
  | { kind: 'session.delete'; id: string }
  | {
      /**
       * The day's own pages now: the session's assignment keeps only those of its pages (SESS-2,
       * CARRY-2). Add to today with Keep daily amount moves the end of a day already started to
       * tomorrow. Only ever shrinks, which the rules allow; a change of its own, so a refusal
       * loses nothing else.
       */
      kind: 'session.assigned';
      id: string;
      assignedPages: number[];
    }
  | {
      /**
       * The day's time (SET-9): minutes its clock or timer counted, and the pages they went into. Added to what the session has,
       * unless it already has `atLeast`: then this is in already (sent twice). Nothing for a day with no session.
       */
      kind: 'session.time';
      id: string;
      minutes: number;
      atLeast: number;
      pages: number[];
      /** How long each page was in front today on the phone that sends it (SESS-12): all of its day so far, never a part. */
      pageSecs?: { phone: string; secs: PageSecs };
      /** Timers that ended in the revision, each its own row (ACT-64): added by id, so sent twice changes nothing. */
      timed?: TimedSitting[];
    }
  | {
      /** A timer of a revision, its minutes edited, or deleted (null) by hand (ACT-64): the revision's minutes change with it. */
      kind: 'session.timed';
      id: string;
      entry: string;
      minutes: number | null;
    }
  | {
      kind: 'reading.add';
      id: string;
      session: {
        date: string;
        startedAt: number;
        endedAt: number;
        durationSeconds: number;
        mode: 'stopwatch' | 'countUp' | 'countDown';
        targetSeconds: number | null;
        pages: number[];
        pagesVisited: number[];
        /** How long each page was in front (SESS-12, Revisely Dev). */
        pageSecs?: PageSecs;
      };
    }
  | { kind: 'reading.pages'; id: string; pages: number[] }
  /** A timed reading's minutes, edited by hand (ACT-64): its seconds, and its end as its start plus them. */
  | { kind: 'reading.time'; id: string; seconds: number }
  | { kind: 'reading.delete'; id: string }
  // A note in a day's log. Values are absolute, so each op is repeatable.
  | { kind: 'journal.entry.add'; date: string; entry: JournalNote }
  | { kind: 'journal.entry.edit'; date: string; entry: JournalNote }
  | { kind: 'journal.entry.delete'; date: string; id: string }
  // Changes queued before a day's log had timestamped entries (one block per
  // day): still applied, read as the day's legacy entry.
  | {
      kind: 'journal.save';
      entry: {
        date: string;
        memorization: string;
        memorizationMinutes: number | null;
        revision: string;
        revisionMinutes: number | null;
        notes: string;
      };
      isNew: boolean;
    }
  | { kind: 'journal.delete'; date: string }
  | { kind: 'usage'; seconds: number }
  /** Recite's memory (Revisely Dev): a take's record, or a word cleared by hand, written whole (lib/reciteMemory). */
  | { kind: 'reciteMemory.put'; record: import('../reciteMemory/record').MemoryRecord }
  /** A memorizing session (MEM-19), written whole under its own id; taken back by its Undo. */
  | { kind: 'memorizing.put'; session: import('../memorizing/session').MemorizingSession }
  | { kind: 'memorizing.delete'; id: string };

export interface OutboxEntry {
  id: string;
  op: OutboxOp;
  /** When it was made (ms): also a new session's createdAt. */
  at: number;
  /** Refusals by the server so far (it is dropped after a few). */
  failures?: number;
}

// ============================================================================
// USER
// ============================================================================

export function overlayUser(user: FirestoreUser | null, fields: UserFields): FirestoreUser | null {
  if (!user) return user;
  const next: Record<string, unknown> = { ...user };
  for (const [key, value] of Object.entries(fields)) {
    const dot = key.indexOf('.');
    if (dot < 0) {
      next[key] = value;
    } else {
      const head = key.slice(0, dot);
      const parent = (next[head] as Record<string, unknown> | undefined) ?? {};
      next[head] = { ...parent, [key.slice(dot + 1)]: value };
    }
  }
  return next as unknown as FirestoreUser;
}

// ============================================================================
// PAGES
// ============================================================================

/** The Firestore fields for one page change (times as Timestamps). */
export function pageUpdateData(p: PageFields): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (p.status !== undefined) out.status = p.status;
  if (p.dateMemorized !== undefined) out.dateMemorized = tsFromMillis(p.dateMemorized);
  if (p.lastRevisedAt !== undefined) out.lastRevisedAt = tsFromMillis(p.lastRevisedAt);
  if (p.weaknessRating !== undefined) out.weaknessRating = p.weaknessRating;
  if (p.totalRevisionCount !== undefined) out.totalRevisionCount = p.totalRevisionCount;
  if (p.skipCount !== undefined) out.skipCount = p.skipCount;
  if (p.verses !== undefined) out.verses = p.verses;
  return out;
}

export function overlayPages(pages: FirestorePage[], changes: PageFields[]): FirestorePage[] {
  if (changes.length === 0) return pages;
  const byNumber = new Map(changes.map((c) => [c.pageNumber, c] as const));
  return pages.map((p) => {
    const c = byNumber.get(p.pageNumber);
    return c ? ({ ...p, ...pageUpdateData(c) } as FirestorePage) : p;
  });
}

// ============================================================================
// SESSIONS
// ============================================================================

/** Rules: 0–100. A stale session can have no assigned pages, or more revised than assigned. */
export function safePercent(revised: number, total: number): number {
  if (!total || total <= 0) return revised > 0 ? 100 : 0;
  const pct = (revised / total) * 100;
  if (!Number.isFinite(pct)) return 0;
  return Math.max(0, Math.min(100, pct));
}

const union = (a: number[], b: number[]) => [...a, ...b.filter((p) => !a.includes(p))];

/**
 * The pages a session change checks, for keeping its ahead credit: the checked pages it names (every
 * page held as revised, catch-up pages included), else its pagesRevised. Credit for an unchecked page
 * is dropped (aheadWithin).
 */
const checkedOf = (op: { checked?: number[] }, pagesRevised: number[]): number[] =>
  union(op.checked ?? [], pagesRevised);

const weaknessKey = (w: { pageNumber: number; newRating: number; changedAt: unknown }) =>
  `${w.pageNumber}:${w.newRating}:${
    typeof w.changedAt === 'number' ? w.changedAt : (w.changedAt as { toMillis?: () => number })?.toMillis?.()
  }`;

function weaknessDocs(changes: WeaknessChange[]): FirestoreSession['weaknessUpdates'] {
  return changes.map((w) => ({
    pageNumber: w.pageNumber,
    previousRating: 4 as WeaknessRating,
    newRating: w.newRating as WeaknessRating,
    changedAt: tsFromMillis(w.changedAt),
  }));
}

type SessionAdd = Extract<OutboxOp, { kind: 'session.add' }>;

/** The session's minutes with `op`'s added once (see durationAdd). */
function addedMinutes(current: number, op: SessionAdd): number {
  if (op.durationAdd === undefined) return Math.max(current, op.durationAtLeast);
  return current >= op.durationAtLeast ? current : current + op.durationAdd;
}
type SessionEdit = Extract<OutboxOp, { kind: 'session.edit' }>;
type SessionAssigned = Extract<OutboxOp, { kind: 'session.assigned' }>;
type SessionTime = Extract<OutboxOp, { kind: 'session.time' }>;
type SessionTimed = Extract<OutboxOp, { kind: 'session.timed' }>;

/** The session with a stretch of its time in it, once (session.time). A session that's gone stays gone. */
export function applySessionTime(existing: FirestoreSession | null, op: SessionTime): FirestoreSession | null {
  if (!existing) return null;
  const had = existing.durationMinutes ?? 0;
  const minutes = had >= op.atLeast ? had : had + op.minutes;
  const pages = union(existing.timedPages ?? [], op.pages);
  // Left out with the rules' most phones there already: refused, the minutes would go with it.
  const pageSecs = op.pageSecs ? withPhone(existing.pageSecs, op.pageSecs.phone, op.pageSecs.secs) : null;
  const had2 = existing.timed ?? [];
  const timed =
    op.timed && op.timed.length > 0
      ? [...had2, ...op.timed.filter((x) => !had2.some((y) => y.id === x.id))].slice(-MAX_TIMED)
      : null;
  return {
    ...existing,
    // The rules take minutes above 0, or none.
    durationMinutes: minutes > 0 ? minutes : null,
    ...(pages.length > 0 ? { timedPages: pages } : {}),
    ...(pageSecs ? { pageSecs: pageSecs as FirestoreSession['pageSecs'] } : {}),
    ...(timed ? { timed } : {}),
  };
}

/** The most timers a revision lists (firestore.rules). */
export const MAX_TIMED = 100;

/** A timer's minutes edited, or the timer deleted (ACT-64): the revision's minutes go up or down by what changed, never below none. */
export function applySessionTimed(existing: FirestoreSession | null, op: SessionTimed): FirestoreSession | null {
  const entry = existing?.timed?.find((x) => x.id === op.entry);
  if (!existing || !entry) return existing;
  const had = existing.durationMinutes ?? 0;
  if (op.minutes == null) {
    const minutes = Math.max(0, had - entry.added);
    return {
      ...existing,
      durationMinutes: minutes > 0 ? minutes : null,
      timed: (existing.timed ?? []).filter((x) => x.id !== op.entry),
    };
  }
  const delta = op.minutes - entry.minutes;
  if (delta === 0) return existing;
  const minutes = Math.max(0, had + delta);
  return {
    ...existing,
    durationMinutes: minutes > 0 ? minutes : null,
    timed: (existing.timed ?? []).map((x) =>
      x.id === op.entry ? { ...x, minutes: op.minutes!, added: Math.max(0, x.added + delta) } : x,
    ),
  };
}

/**
 * The session with its assignment cut down to the day's own pages now (session.assigned): only
 * pages it already has, never none, never more (the rules let the list shrink or grow, not
 * both). A session that's gone stays gone; nothing to drop changes nothing.
 */
export function applySessionAssigned(existing: FirestoreSession | null, op: SessionAssigned): FirestoreSession | null {
  if (!existing) return null;
  const before = existing.assignedPages ?? [];
  const assignedPages = before.filter((p) => op.assignedPages.includes(p));
  if (assignedPages.length === 0 || assignedPages.length === before.length) return existing;
  const revisedHere = countOf(assignedPages, revisedIn(existing.pagesRevised ?? [], existing.ahead));
  const completed = existing.state === 'COMPLETED' || revisedHere >= assignedPages.length;
  return {
    ...existing,
    assignedPages,
    totalAssignedPages: assignedPages.length,
    state: completed ? 'COMPLETED' : existing.state,
    completionPercentage: safePercent(revisedHere, assignedPages.length),
  };
}

/**
 * Every page a session revised: its own pagesRevised and its credit for other days. Catch-up pages
 * sit only in the credit (SESS-7), and are a day's assignment when Keep daily amount filled the day
 * with them (lib/carryOver duePagesOf), so they count toward the session's completion there.
 */
function revisedIn(pagesRevised: readonly number[], ahead: Record<string, number[]> | undefined): number[] {
  return [...pagesRevised, ...Object.values(ahead ?? {}).flat()];
}

/** How many of `list` are in `revised`. */
function countOf(list: readonly number[], revised: readonly number[]): number {
  const set = new Set(revised);
  return list.filter((p) => set.has(p)).length;
}

/**
 * A day's session with `op` merged in: what addLog has always written (revised
 * pages joined, assigned pages only grow, a completed session stays completed),
 * made repeatable: the same op on its own result changes nothing.
 */
export function mergeSessionAdd(existing: FirestoreSession | null, op: SessionAdd, at: number): FirestoreSession {
  const newWeakness = weaknessDocs(op.weaknessUpdates);
  if (existing) {
    const pagesRevised = union(existing.pagesRevised ?? [], op.pagesRevised);
    const pagesSkipped = op.pagesSkipped.filter((p) => !pagesRevised.includes(p));
    const seen = new Set((existing.weaknessUpdates ?? []).map(weaknessKey));
    const weaknessUpdates = [
      ...(existing.weaknessUpdates ?? []),
      ...newWeakness.filter((w) => !seen.has(weaknessKey(w))),
    ];
    // Pages carried into the day after the session started join its
    // assignment, so tomorrow's carry-over and completion see them.
    const existingAssigned = existing.assignedPages ?? [];
    const added = op.assignedPages.filter((p) => !existingAssigned.includes(p));
    const assignedPages = [...existingAssigned, ...added];
    const totalAssignedPages =
      (added.length > 0 ? assignedPages.length : existing.totalAssignedPages) || pagesRevised.length;
    // Credit only for pages this session has revised (see aheadWithin).
    const ahead = aheadWithin(
      withoutCredit(mergeAhead(existing.ahead, op.ahead), op.uncredit),
      checkedOf(op, pagesRevised),
    );
    // Pages revised ahead are in pagesRevised too: only this day's assigned pages count here.
    const revisedHere = countOf(assignedPages, revisedIn(pagesRevised, ahead));
    const completed = existing.state === 'COMPLETED' || revisedHere >= totalAssignedPages;
    return {
      ...existing,
      assignedPages,
      totalAssignedPages,
      pagesRevised,
      pagesSkipped,
      weaknessUpdates,
      ...sessionAheadField(existing.ahead, ahead),
      durationMinutes: op.untimed
        ? (existing.durationMinutes ?? null)
        : Math.max(1, addedMinutes(existing.durationMinutes ?? 0, op)),
      // The rules forbid going back from completed.
      state: completed ? 'COMPLETED' : 'IN_PROGRESS',
      completionPercentage: safePercent(revisedHere, totalAssignedPages),
    };
  }
  // A new session. Prefer the caller's assignedPages (the day's assignment)
  // over revised+skipped: intermediate saves don't fill skipped and would
  // otherwise make a session that "forgets" pending pages.
  const fallback = [...op.pagesRevised, ...op.pagesSkipped];
  const assignedPages =
    op.assignedPages.length > 0 ? op.assignedPages : fallback.length > 0 ? fallback : op.pagesRevised;
  const created = tsFromMillis(at);
  const base: FirestoreSession = {
    id: op.date,
    date: op.date,
    state: 'NOT_STARTED',
    createdAt: created,
    updatedAt: created,
    completedAt: null,
    durationMinutes: null,
    assignedPages,
    totalAssignedPages: assignedPages.length,
    pagesRevised: [],
    pagesSkipped: [],
    weaknessUpdates: [],
    completionPercentage: 0,
  };
  const ahead = aheadWithin(
    withoutCredit(mergeAhead(undefined, op.ahead), op.uncredit),
    checkedOf(op, op.pagesRevised),
  );
  // Nothing revised: an empty session. A first save of catch-up pages alone (credited to the days
  // they were missed, SESS-7) keeps them: it returned the empty session and lost their credit.
  if (op.pagesRevised.length === 0 && Object.keys(ahead).length === 0) return base;
  const total = base.totalAssignedPages || op.pagesRevised.length;
  const revisedHere = countOf(assignedPages, revisedIn(op.pagesRevised, ahead));
  return {
    ...base,
    pagesRevised: [...new Set(op.pagesRevised)],
    pagesSkipped: op.pagesSkipped,
    ...aheadField(ahead),
    durationMinutes: op.untimed ? null : Math.max(1, op.durationAtLeast || 1),
    // Catch-up pages alone on a day with nothing assigned (a day off): started, not complete.
    state: total > 0 && revisedHere >= total ? 'COMPLETED' : 'IN_PROGRESS',
    completionPercentage: safePercent(revisedHere, total),
    weaknessUpdates: newWeakness,
  };
}

/** An edited session (Activity, Home's edit sheet, unchecking pages in a session). Null if it's gone. */
export function applySessionEdit(existing: FirestoreSession | null, op: SessionEdit): FirestoreSession | null {
  if (!existing) return null;
  const remove = new Set(op.removeRevised);
  const pagesRevised = union(existing.pagesRevised ?? [], op.addRevised).filter((p) => !remove.has(p));
  return {
    ...existing,
    pagesRevised,
    pagesSkipped: op.pagesSkipped,
    ...(op.ahead !== undefined ? { ahead: aheadWithin(op.ahead, checkedOf(op, pagesRevised)) } : {}),
    // The rules take minutes above 0, or none.
    durationMinutes: op.durationMinutes != null && op.durationMinutes > 0 ? op.durationMinutes : null,
    weaknessUpdates: weaknessDocs(op.weaknessUpdates),
  };
}

/** The fields a session update may change (firestore.rules sessionMutableFields), minus updatedAt. */
export function sessionUpdateData(s: FirestoreSession): Record<string, unknown> {
  return {
    state: s.state,
    pagesRevised: s.pagesRevised,
    pagesSkipped: s.pagesSkipped,
    weaknessUpdates: s.weaknessUpdates,
    durationMinutes: s.durationMinutes,
    completionPercentage: s.completionPercentage,
    assignedPages: s.assignedPages,
    totalAssignedPages: s.totalAssignedPages,
    ...(s.ahead !== undefined ? { ahead: s.ahead } : {}),
  };
}

const byDateDesc = (a: FirestoreSession, b: FirestoreSession) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/** Sessions as they will be once these changes are in (newest first). */
export function overlaySessions(sessions: FirestoreSession[], entries: OutboxEntry[]): FirestoreSession[] {
  let list = sessions;
  for (const e of entries) {
    const op = e.op;
    if (op.kind === 'session.add') {
      const existing = list.find((s) => s.id === op.date) ?? null;
      const merged = mergeSessionAdd(existing, op, e.at);
      list = existing ? list.map((s) => (s.id === op.date ? merged : s)) : [...list, merged].sort(byDateDesc);
    } else if (op.kind === 'session.edit') {
      const existing = list.find((s) => s.id === op.id) ?? null;
      const edited = applySessionEdit(existing, op);
      if (edited) list = list.map((s) => (s.id === op.id ? edited : s));
    } else if (op.kind === 'session.delete') {
      list = list.filter((s) => s.id !== op.id);
    } else if (op.kind === 'session.assigned') {
      const existing = list.find((s) => s.id === op.id) ?? null;
      const cut = applySessionAssigned(existing, op);
      if (cut && cut !== existing) list = list.map((s) => (s.id === op.id ? cut : s));
    } else if (op.kind === 'session.time') {
      const timed = applySessionTime(list.find((s) => s.id === op.id) ?? null, op);
      if (timed) list = list.map((s) => (s.id === op.id ? timed : s));
    } else if (op.kind === 'session.timed') {
      const edited = applySessionTimed(list.find((s) => s.id === op.id) ?? null, op);
      if (edited) list = list.map((s) => (s.id === op.id ? edited : s));
    }
  }
  return list;
}

/** The account as it will be once these changes are in. */
export function overlayAccount(
  base: { user: FirestoreUser | null; pages: FirestorePage[]; sessions: FirestoreSession[] },
  entries: OutboxEntry[],
): { user: FirestoreUser | null; pages: FirestorePage[]; sessions: FirestoreSession[] } {
  if (entries.length === 0) return base;
  let user = base.user;
  let pages = base.pages;
  for (const e of entries) {
    if (e.op.kind === 'user') user = overlayUser(user, e.op.fields);
    else if (e.op.kind === 'pages') pages = overlayPages(pages, e.op.pages);
  }
  return { user, pages, sessions: overlaySessions(base.sessions, entries) };
}

// ============================================================================
// JOURNAL
// ============================================================================

/**
 * The day summaries with the journal changes still waiting laid over them
 * (added, edited and deleted notes; a day's block from an older change). A
 * day with no notes left is dropped. `date` limits the result to that day.
 */
export function overlayJournal(days: JournalEntry[], entries: OutboxEntry[], date?: string): JournalEntry[] {
  const notesByDay = new Map<string, JournalNote[]>();
  for (const d of days) notesByDay.set(d.date, [...d.entries]);
  const touched = new Set<string>();
  const notesOf = (day: string) => notesByDay.get(day) ?? [];
  for (const e of entries) {
    const op = e.op;
    if (op.kind === 'journal.entry.add' || op.kind === 'journal.entry.edit') {
      notesByDay.set(op.date, [...notesOf(op.date).filter((n) => n.id !== op.entry.id), op.entry]);
      touched.add(op.date);
    } else if (op.kind === 'journal.entry.delete') {
      notesByDay.set(
        op.date,
        notesOf(op.date).filter((n) => n.id !== op.id),
      );
      touched.add(op.date);
    } else if (op.kind === 'journal.save') {
      const others = notesOf(op.entry.date).filter((n) => n.id !== LEGACY_NOTE_ID);
      notesByDay.set(op.entry.date, [...others, ...legacyJournalNotes(op.entry, e.at)]);
      touched.add(op.entry.date);
    } else if (op.kind === 'journal.delete') {
      notesByDay.set(op.date, []);
      touched.add(op.date);
    }
  }
  if (touched.size === 0 && date === undefined) return days;

  const out: JournalEntry[] = [];
  for (const d of days) {
    if (touched.has(d.date)) continue;
    if (date === undefined || d.date === date) out.push(d);
  }
  for (const day of touched) {
    if (date !== undefined && day !== date) continue;
    const notes = notesOf(day);
    if (notes.length > 0) out.push(journalDayFromEntries(day, notes));
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
