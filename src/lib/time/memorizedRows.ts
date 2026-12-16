// A day's Memorized rows and what they add up to (MEM-19, ACT-64). Its minutes are its rows' added up, as Revised's are: each memorizing
// session's, each sitting's, and what the day's entry says that no row does. A session worked on with nothing marked, on a page the day
// marked, is one of them (Majd's Dec 8 2026: four sessions on Al-Isra's 3rd page under "Worked on · Nothing marked" beside the 15 minutes
// that marked it, 24 minutes of memorizing in all and no total anywhere).
import type { AyahKey } from '../ayahKeys';
import { isMarked, markTimedOf, minutesOf, type MemorizingSession, type YearSession } from '../memorizing/session';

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

/** A session's minutes as the day says them: a whole session's, or what the year kept of it. */
const sessionMinutes = (s: MemorizingSession | YearSession): number => ('heldSecs' in s ? minutesOf(s) : (s.minutes ?? 0));
/** The timer's minutes its mark brought to the entry; one kept before they were (no markTimed): all of its, maybe in the entry. */
const markTimed = (s: MemorizingSession | YearSession): number => ('heldSecs' in s ? markTimedOf(s) : (s.markTimed ?? s.minutes ?? 0));

/**
 * The entry's minutes no row has: less the timer's minutes a mark brought to it (its session's row says them) and a sitting's (its row
 * does), never below none. `sessions`: all the day's, wherever their rows are; `sittings`: the minutes of the sittings under Memorized.
 * A mark undone leaves the entry's own minutes while other ayahs of it stay (MEM-19), so its timer's still count as the entry's.
 */
export function entryRest(entryMinutes: number, sessions: readonly (MemorizingSession | YearSession)[], sittings: number): number {
  if (entryMinutes <= 0) return 0;
  return Math.max(0, entryMinutes - sessions.reduce((n, s) => n + markTimed(s), 0) - sittings);
}

/**
 * A day's memorizing minutes, each moment once (ACT-64's card; Majd, Dec 5 2026: "just add up all the time spent from today's journal
 * … mindful of duplicates"): every session's, Memorized's and Worked on's, and the entry's rest. Not its sittings': the card has them as
 * readings. `sittings`: the minutes of the day's readings that stand under Memorized.
 */
export function dayMemorizingMinutes(entryMinutes: number, sessions: readonly (MemorizingSession | YearSession)[], sittings: number): number {
  return sessions.reduce((n, s) => n + sessionMinutes(s), 0) + entryRest(entryMinutes, sessions, sittings);
}

/** Whether a reading stands under the day's Memorized: every page it held was memorized that day (DayBlocks nestsUnderMemorized). */
export const sittingUnderMemorized = (reading: { pages: readonly number[] }, entryPages: ReadonlySet<number>): boolean =>
  entryPages.size > 0 && reading.pages.length > 0 && reading.pages.every((p) => entryPages.has(p));

/** Each day's memorizing minutes (dayMemorizingMinutes), for the days that have any. */
export function memorizingByDay(
  entries: readonly { day: string; pages: readonly number[]; minutes?: number | null }[],
  sessions: readonly (MemorizingSession | YearSession)[],
  reads: readonly { day: string; pages: readonly number[]; minutes: number | null }[],
): Map<string, number> {
  const days = new Set([...entries.map((e) => e.day), ...sessions.map((s) => s.day)]);
  const out = new Map<string, number>();
  for (const day of days) {
    const own = entries.filter((e) => e.day === day);
    const pages = new Set(own.flatMap((e) => e.pages));
    const sittings = reads.filter((r) => r.day === day && sittingUnderMemorized(r, pages)).reduce((n, r) => n + (r.minutes ?? 0), 0);
    const minutes = dayMemorizingMinutes(
      own.reduce((n, e) => n + (e.minutes ?? 0), 0),
      sessions.filter((s) => s.day === day),
      sittings,
    );
    if (minutes > 0) out.set(day, minutes);
  }
  return out;
}

/** Memorized's minutes: its sessions', its sittings' and the entry's rest, each moment once. */
export function memorizedTotal(rows: readonly Pick<MemorizingSession, 'timedSecs' | 'heldSecs'>[], sittings: number, rest: number): number {
  return rows.reduce((n, s) => n + minutesOf(s), 0) + sittings + rest;
}
