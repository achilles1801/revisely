// A memorizing session (MEM-19): one opening of the memorizing page, from then to Mark or leaving it. Pure: what it has held so far,
// and the record of it (users/{uid}/memorizing/{id}, firestore.rules isValidMemorizingSession). What is memorized stays in the pages
// and the day's entry: a session says only how, and whether a day was marked or worked on is read from the entry, never from here.

import { minutesShown } from '../time/minutes';
import type { AyahKey } from '../ayahKeys';
import { MAX_STILL } from '../time/clock';
import { anyPageSecs, pageSecsFromMs, pageSecsOf, type PageSecs } from '../time/pageSecs';
import { elapsedMs, notePageOnScreen, notePageVisited, pagesHeld, pageTimesAt, pauseTimer, resumeTimer, startTimer, type ActiveReadingTimer } from '../readingTimer';

export interface MemorizingSession {
  v: 1;
  /** Made on the phone as the page opens, so a change sent twice writes one document. */
  id: string;
  /** The revision day it began on. */
  day: string;
  startedAt: number;
  endedAt: number;
  /** The timer's, 0 when not timed. */
  timedSecs: number;
  /** On screen, not while the app was away. */
  heldSecs: number;
  /** The pages on screen a minute or more. */
  pages: number[];
  /** What it marked; none: worked on. */
  ayahs: AyahKey[];
  recordings: string[];
  takes: string[];
  listened: { secs: number; reciter: string } | null;
  /** How long each page was in front, in seconds, where time was counted or timed (SESS-12, Revisely Dev). */
  pageSecs?: PageSecs;
}

/** What is held while the page is open, kept on the phone so that the app closing on it loses nothing. */
export interface SessionDraft {
  id: string;
  day: string;
  startedAt: number;
  /** When it was last kept: where it ends if the app never comes back to it. */
  seenAt: number;
  /** The screen's own clock (never the timer the user starts): how long, and which pages. */
  clock: ActiveReadingTimer;
  listenedMs: number;
  reciter: string | null;
  /** Time is counted by itself (SET-9); false: it keeps its pages and no time but the timer's. Absent: from before the switch. */
  counts?: boolean;
  /** The last sign that someone is there (SESS-10); absent, the clock runs on while the page is in front. */
  sign?: number;
}

/** The rules' own limits (firestore.rules): the record is cut to them, never refused for them. */
const MAX_SECS = 86_400;
const MAX_PAGES = 604;
const MAX_AYAHS = 2000;
const MAX_IDS = 50;
const MAX_RECITER = 60;
/** Listening shorter than this is a tap on play. */
const MIN_LISTENED_MS = 5_000;

export function startDraft(id: string, day: string, page: number, now: number, counts?: boolean): SessionDraft {
  const kept = counts === undefined ? {} : { counts, sign: now };
  return seePage({ id, day, startedAt: now, seenAt: now, clock: startTimer('stopwatch', null, day, now), listenedMs: 0, reciter: null, ...kept }, page, now);
}

/** Nobody there for MAX_STILL: its clock stopped then. A sign, or the page in front again, starts it. */
function stilled(d: SessionDraft, now: number): SessionDraft {
  if (d.sign === undefined || d.clock.runningSince == null || now - d.sign <= MAX_STILL.memorize) return d;
  return { ...d, clock: pauseTimer(d.clock, Math.max(d.clock.runningSince, d.sign + MAX_STILL.memorize)) };
}

/** What its clock has counted so far (ms), stopped where nobody was there: the clock on the page shows it (SESS-16). */
export const heldMs = (d: SessionDraft, now: number): number => elapsedMs(stilled(d, now).clock, now);

/** A touch, a page turned, or a sound: someone is there (SESS-10). Away, nothing. */
export function signOfLife(d: SessionDraft, now: number): SessionDraft {
  if (d.sign === undefined || d.clock.runningSince == null) return d;
  const was = stilled(d, now);
  return { ...was, sign: now, clock: resumeTimer(was.clock, now) };
}

export function seePage(before: SessionDraft, page: number, now: number): SessionDraft {
  const d = signOfLife(before, now);
  return { ...d, seenAt: now, clock: notePageOnScreen(notePageVisited(d.clock, page), page, now) };
}

/** The app away, or the page under another screen: nothing is held meanwhile. */
export function pauseDraft(before: SessionDraft, now: number): SessionDraft {
  const d = stilled(before, now);
  return { ...d, seenAt: now, clock: pauseTimer(d.clock, now) };
}
export const resumeDraft = (d: SessionDraft, now: number): SessionDraft => ({
  ...d,
  seenAt: now,
  clock: resumeTimer(d.clock, now),
  ...(d.sign === undefined ? {} : { sign: now }),
});

export const listenedTo = (d: SessionDraft, ms: number, reciter: string | null, now: number): SessionDraft =>
  ms > 0 ? { ...d, seenAt: now, listenedMs: d.listenedMs + ms, reciter: reciter ?? d.reciter } : d;

const secs = (ms: number) => Math.max(0, Math.min(MAX_SECS, Math.round(ms / 1000)));
const some = <T>(list: readonly T[], most: number): T[] => [...new Set(list)].slice(0, most);

/**
 * Its record as it ends at `now`; null when there is nothing to keep: under a minute on any page, nothing marked, timed, recorded or
 * recited, and nothing really listened to.
 */
export function sessionOf(
  open: SessionDraft,
  with_: { now: number; timedSecs: number; timedPages?: PageSecs; ayahs: readonly AyahKey[]; recordings: readonly string[]; takes: readonly string[] },
): MemorizingSession | null {
  const end = Math.max(open.startedAt, with_.now);
  const d = stilled(open, end);
  const pages = some(pagesHeld(d.clock, end), MAX_PAGES).sort((a, b) => a - b);
  const listened = d.listenedMs >= MIN_LISTENED_MS ? { secs: secs(d.listenedMs), reciter: (d.reciter ?? '').slice(0, MAX_RECITER) } : null;
  // pagesHeld falls back on the pages merely opened when none was timed: here a page counts only for its minute.
  const held = Object.keys(d.clock.pageTimes ?? {}).length > 0 || d.clock.onPage ? pages : [];
  // Counted by itself, its own clock's; not, the timer's alone; before the switch, none.
  const pageSecs = d.counts === undefined ? {} : d.counts ? pageSecsFromMs(pageTimesAt(d.clock, end)) : pageSecsOf(with_.timedPages);
  const record: MemorizingSession = {
    v: 1,
    id: d.id,
    day: d.day,
    startedAt: d.startedAt,
    endedAt: end,
    timedSecs: secs(with_.timedSecs * 1000),
    heldSecs: d.counts === false ? 0 : secs(elapsedMs(d.clock, end)),
    pages: held,
    ayahs: some(with_.ayahs, MAX_AYAHS).sort((a, b) => a - b),
    recordings: some(with_.recordings, MAX_IDS),
    takes: some(with_.takes, MAX_IDS),
    listened,
    ...(anyPageSecs(pageSecs) ? { pageSecs } : {}),
  };
  const anything = record.ayahs.length > 0 || record.timedSecs > 0 || record.recordings.length > 0 || record.takes.length > 0 || listened != null || held.length > 0;
  return anything ? record : null;
}

/** A document as the server gave it; null when it isn't one (never drawn rather than drawn wrong). */
export function readSession(id: string, data: Record<string, unknown>): MemorizingSession | null {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const list = <T>(v: unknown, is: (x: unknown) => x is T): T[] => (Array.isArray(v) ? v.filter(is) : []);
  const isNumber = (x: unknown): x is number => typeof x === 'number';
  const isString = (x: unknown): x is string => typeof x === 'string';
  if (typeof data.day !== 'string' || typeof data.startedAt !== 'number') return null;
  const pageSecs = pageSecsOf(data.pageSecs);
  const heard = data.listened as { secs?: unknown; reciter?: unknown } | null | undefined;
  return {
    v: 1,
    id,
    day: data.day,
    startedAt: data.startedAt,
    endedAt: Math.max(data.startedAt, n(data.endedAt)),
    timedSecs: n(data.timedSecs),
    heldSecs: n(data.heldSecs),
    pages: list(data.pages, isNumber),
    ayahs: list(data.ayahs, isNumber),
    recordings: list(data.recordings, isString),
    takes: list(data.takes, isString),
    listened: heard && n(heard.secs) > 0 ? { secs: n(heard.secs), reciter: isString(heard.reciter) ? heard.reciter : '' } : null,
    ...(anyPageSecs(pageSecs) ? { pageSecs } : {}),
  };
}

/** Whether the day's entry still holds any of what it marked: else it was worked on (MEM-19, never stored). */
export const isMarked = (s: Pick<MemorizingSession, 'ayahs'>, entry: ReadonlySet<AyahKey>): boolean => s.ayahs.some((k) => entry.has(k));

// To the nearest minute: a few seconds is no time to say, never "1 min" (Majd, Dec 4 2026: he waited a few seconds, and the day said
// "1 min").
const minutes = (secs: number): number => minutesShown(secs);

/** How long it took, as it is said: the timer's time when one was started on it, else its time on screen. */
export const minutesOf = (s: Pick<MemorizingSession, 'timedSecs' | 'heldSecs'>): number => minutes(s.timedSecs || s.heldSecs);

/** A session as the year keeps it (lib/activityKept): its day, where, and how long. One kept before it had its minutes has none. */
export interface YearSession {
  id: string;
  day: string;
  pages: number[];
  minutes?: number;
  pageSecs?: PageSecs;
  /**
   * The timer's minutes a mark brought to the day's entry (MEM-19): a session that marked something, timed; 0 for any other. Absent in
   * one kept before Dec 9 2026 (lib/time/memorizedRows reads that as maybe in the entry, never counted twice).
   */
  markTimed?: number;
}
/** The timer's minutes a session's mark brought to its day's entry: one that marked something, timed. */
export const markTimedOf = (s: Pick<MemorizingSession, 'ayahs' | 'timedSecs'>): number => (s.ayahs.length > 0 && s.timedSecs > 0 ? minutes(s.timedSecs) : 0);
export const yearSession = (s: MemorizingSession): YearSession => ({
  id: s.id,
  day: s.day,
  pages: s.pages,
  minutes: minutesOf(s),
  markTimed: markTimedOf(s),
  ...(s.pageSecs ? { pageSecs: s.pageSecs } : {}),
});

/** The days worked on with nothing marked (MEM-19), each with its minutes; `marked`: the days something is. */
export function workedDays(sessions: readonly (YearSession | MemorizingSession)[], marked: ReadonlySet<string>): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) {
    if (marked.has(s.day)) continue;
    out.set(s.day, (out.get(s.day) ?? 0) + ('heldSecs' in s ? minutesOf(s) : (s.minutes ?? 0)));
  }
  return out;
}

/**
 * A day's minutes for a goal in minutes: what its entry says, and the time of the sessions that isn't in it. A mark's timed minutes
 * joined the entry, so they aren't counted again; those of one undone since are in it only if it still says as much as they all gave.
 */
export function minutesWithSessions(entryMinutes: number, sessions: readonly MemorizingSession[], entry: ReadonlySet<AyahKey>): number {
  const joined = sessions.filter((s) => s.ayahs.length > 0 && s.timedSecs > 0);
  const all = joined.reduce((n, s) => n + minutes(s.timedSecs), 0);
  const inEntry = new Set(joined.filter((s) => isMarked(s, entry) || (entryMinutes > 0 && entryMinutes >= all)));
  return entryMinutes + sessions.reduce((n, s) => n + (inEntry.has(s) ? 0 : minutesOf(s)), 0);
}

/** Sessions with these changes laid over them (ACT-13), as much of each as is kept here; `day`: that day's alone. */
export function sessionsWith<S extends Pick<MemorizingSession, 'id' | 'day'>>(
  sessions: readonly S[],
  changes: readonly (SessionChange | { kind: string })[],
  day?: string,
): (S | MemorizingSession)[] {
  let out: (S | MemorizingSession)[] = [...sessions];
  for (const change of changes) {
    const c = change as SessionChange;
    if (c.kind === 'memorizing.delete') out = out.filter((s) => s.id !== c.id);
    else if (c.kind === 'memorizing.put' && (day == null || c.session.day === day)) out = [...out.filter((s) => s.id !== c.session.id), c.session];
  }
  return out;
}

/** The outbox's changes to a session (lib/offline/ops); others are passed over. */
export type SessionChange = { kind: 'memorizing.put'; session: MemorizingSession } | { kind: 'memorizing.delete'; id: string };
