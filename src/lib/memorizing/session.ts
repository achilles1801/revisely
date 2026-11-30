// A memorizing session (MEM-19): one opening of the memorizing page, from then to Mark or leaving it. Pure: what it has held so far,
// and the record of it (users/{uid}/memorizing/{id}, firestore.rules isValidMemorizingSession). What is memorized stays in the pages
// and the day's entry: a session says only how, and whether a day was marked or worked on is read from the entry, never from here.

import type { AyahKey } from '../ayahKeys';
import { elapsedMs, notePageOnScreen, notePageVisited, pagesHeld, pauseTimer, resumeTimer, startTimer, type ActiveReadingTimer } from '../readingTimer';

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
}

/** The rules' own limits (firestore.rules): the record is cut to them, never refused for them. */
const MAX_SECS = 86_400;
const MAX_PAGES = 604;
const MAX_AYAHS = 2000;
const MAX_IDS = 50;
const MAX_RECITER = 60;
/** Listening shorter than this is a tap on play. */
const MIN_LISTENED_MS = 5_000;

export function startDraft(id: string, day: string, page: number, now: number): SessionDraft {
  return seePage({ id, day, startedAt: now, seenAt: now, clock: startTimer('stopwatch', null, day, now), listenedMs: 0, reciter: null }, page, now);
}

export function seePage(d: SessionDraft, page: number, now: number): SessionDraft {
  return { ...d, seenAt: now, clock: notePageOnScreen(notePageVisited(d.clock, page), page, now) };
}

/** The app away, or the page under another screen: nothing is held meanwhile. */
export const pauseDraft = (d: SessionDraft, now: number): SessionDraft => ({ ...d, seenAt: now, clock: pauseTimer(d.clock, now) });
export const resumeDraft = (d: SessionDraft, now: number): SessionDraft => ({ ...d, seenAt: now, clock: resumeTimer(d.clock, now) });

export const listenedTo = (d: SessionDraft, ms: number, reciter: string | null, now: number): SessionDraft =>
  ms > 0 ? { ...d, seenAt: now, listenedMs: d.listenedMs + ms, reciter: reciter ?? d.reciter } : d;

const secs = (ms: number) => Math.max(0, Math.min(MAX_SECS, Math.round(ms / 1000)));
const some = <T>(list: readonly T[], most: number): T[] => [...new Set(list)].slice(0, most);

/**
 * Its record as it ends at `now`; null when there is nothing to keep: under a minute on any page, nothing marked, timed, recorded or
 * recited, and nothing really listened to.
 */
export function sessionOf(
  d: SessionDraft,
  with_: { now: number; timedSecs: number; ayahs: readonly AyahKey[]; recordings: readonly string[]; takes: readonly string[] },
): MemorizingSession | null {
  const end = Math.max(d.startedAt, with_.now);
  const pages = some(pagesHeld(d.clock, end), MAX_PAGES).sort((a, b) => a - b);
  const listened = d.listenedMs >= MIN_LISTENED_MS ? { secs: secs(d.listenedMs), reciter: (d.reciter ?? '').slice(0, MAX_RECITER) } : null;
  // pagesHeld falls back on the pages merely opened when none was timed: here a page counts only for its minute.
  const held = Object.keys(d.clock.pageTimes ?? {}).length > 0 || d.clock.onPage ? pages : [];
  const record: MemorizingSession = {
    v: 1,
    id: d.id,
    day: d.day,
    startedAt: d.startedAt,
    endedAt: end,
    timedSecs: secs(with_.timedSecs * 1000),
    heldSecs: secs(elapsedMs(d.clock, end)),
    pages: held,
    ayahs: some(with_.ayahs, MAX_AYAHS).sort((a, b) => a - b),
    recordings: some(with_.recordings, MAX_IDS),
    takes: some(with_.takes, MAX_IDS),
    listened,
  };
  const anything = record.ayahs.length > 0 || record.timedSecs > 0 || record.recordings.length > 0 || record.takes.length > 0 || listened != null || held.length > 0;
  return anything ? record : null;
}
