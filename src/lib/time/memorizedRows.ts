// A day's Memorized rows and what they add up to (MEM-19, ACT-64). Its minutes are its rows' added up, as Revised's are: each memorizing
// session's, each sitting's, and what the day's entry says that no row does. A session worked on with nothing marked, on a page the day
// marked, is one of them (Majd's Dec 8 2026: four sessions on Al-Isra's 3rd page under "Worked on · Nothing marked" beside the 15 minutes
// that marked it, 24 minutes of memorizing in all and no total anywhere).
import type { AyahKey } from '../ayahKeys';
import { isMarked, minutesOf, type MemorizingSession } from '../memorizing/session';
import { minutesShown } from './minutes';

/** The pages a session was on: those on screen a minute or more, and any its clock or timer gave time to, a few seconds' too. */
export function pagesOn(s: Pick<MemorizingSession, 'pages' | 'pageSecs'>): number[] {
  const timed = Object.keys(s.pageSecs ?? {})
    .map(Number)
    .filter((p) => Number.isInteger(p) && p >= 1 && p <= 604);
  return [...new Set([...s.pages, ...timed])].sort((a, b) => a - b);
}

/** Whether a session is a row of the day's Memorized: it marked what the entry still holds, or it was on a page the entry has. */
export function underMemorized(s: Pick<MemorizingSession, 'ayahs' | 'pages' | 'pageSecs'>, entryAyahs: ReadonlySet<AyahKey>, entryPages: ReadonlySet<number>): boolean {
  return isMarked(s, entryAyahs) || pagesOn(s).some((p) => entryPages.has(p));
}

/**
 * The entry's minutes no row has: less a timer's minutes a mark brought to it (its session's row says them) and a sitting's (its row
 * does), never below none. `sessions`: all the day's, wherever their rows are; `sittings`: the minutes of the sittings under Memorized.
 * Like lib/memorizing/session minutesWithSessions, a timer's minutes are in the entry while it still holds what that session marked, or
 * says as much as they all gave (an Undo leaves the entry's own minutes when other ayahs of it stay, MEM-19).
 */
export function entryRest(entryMinutes: number, sessions: readonly MemorizingSession[], entryAyahs: ReadonlySet<AyahKey>, sittings: number): number {
  if (entryMinutes <= 0) return 0;
  const joined = sessions.filter((s) => s.ayahs.length > 0 && s.timedSecs > 0);
  const all = joined.reduce((n, s) => n + minutesShown(s.timedSecs), 0);
  const inEntry = joined.filter((s) => isMarked(s, entryAyahs) || entryMinutes >= all).reduce((n, s) => n + minutesShown(s.timedSecs), 0);
  return Math.max(0, entryMinutes - inEntry - sittings);
}

/** Memorized's minutes: its sessions', its sittings' and the entry's rest, each moment once. */
export function memorizedTotal(rows: readonly Pick<MemorizingSession, 'timedSecs' | 'heldSecs'>[], sittings: number, rest: number): number {
  return rows.reduce((n, s) => n + minutesOf(s), 0) + sittings + rest;
}
