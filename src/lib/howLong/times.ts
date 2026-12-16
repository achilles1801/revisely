// How long things take (BEHAVIOUR.md ACT-49, Revisely Dev; Majd, Nov 30 2026: "it should be easy to open the page and figure out
// how long they typically spend on x"): revising, reading and memorizing, as Pace (ACT-63) and a part's time (ACT-58) say it. Pure: the
// screens pass in what Activity read. Boards, what the app keeps of time and why each rule is as it is: ~/Documents/revisely-today-mocks/pace-nov30/NOTE.md.
//
// Every minute said here, drawn or counted comes in through minutesOf and no other way. What counts as a minute is being decided
// (only with the timer, or by itself with a switch; asked Nov 30 2026), and whichever it is changes that function and its callers here
// alone.
//
// What is kept, and so all that can be said: revising, one number a day, and rough; reading, a timed sitting's; memorizing, a
// session's, and a page's own where it was kept (SESS-12). What is usual is the middle of many days, never the sum of them: one day
// left open for hours doesn't move it.

import { memorizedItemAyahs, memorizedItemShare } from '../memorizedAyahs';
import { daysBetween, shiftDay } from '../dayKeys';
import type { PageSecs } from '../time/pageSecs';

export type TimeKind = 'revise' | 'read' | 'memorize';
export const TIME_KINDS: readonly TimeKind[] = ['revise', 'read', 'memorize'];

/** The days looked at: three months of weeks, today's the last. */
export const TIME_DAYS = 91;
/** A sitting on one page is going over it, not reading on: it says nothing of how long a page takes. */
export const SITTING_PAGES = 2;

const DAY_MINUTES = 1440;

/** The one way a minute comes in: what the app kept of it, none when it kept none. `kind` is whose. */
export function minutesOf(kind: TimeKind, kept: { minutes?: number | null }): number {
  const m = kept.minutes;
  return typeof m === 'number' && Number.isFinite(m) && m > 0 ? Math.min(DAY_MINUTES, m) : 0;
}

export interface TimeSources {
  /** Activity's revised items: a day's own, and those revised ahead that day (`countsFor` another day, no minutes of their own). */
  revised: readonly { day: string; countsFor: string; pages: readonly number[]; timedPages?: readonly number[]; minutes: number | null; pageSecs?: PageSecs }[];
  read: readonly { day: string; pages: readonly number[]; minutes: number | null; pageSecs?: PageSecs }[];
  memorized: readonly { day: string; pages: readonly number[]; verses?: readonly number[] | null; minutes?: number | null }[];
  /** Memorizing sessions (MEM-19): a day worked on with nothing marked took time too. */
  sessions: readonly { day: string; minutes?: number; pageSecs?: PageSecs }[];
}

/** A day's minutes of a kind, and what they went into. */
export interface Spent {
  minutes: number;
  /** Pages: revised or read in those minutes; memorized, by their share (MEM-2). 0 when not known. */
  pages: number;
}

export interface DayTime extends Record<TimeKind, Spent> {
  day: string;
  /** Something was revised, with minutes or (logged by hand) without. */
  revised: boolean;
  /** Each sitting read, for how long a page takes. */
  sittings: readonly Spent[];
  ayahs: number;
}

const NOTHING: Spent = { minutes: 0, pages: 0 };

/**
 * The days from `from` (the first that counts, ACT-31), `most` of them at most (TIME_DAYS; null: every one since `from`, as Pace's
 * "One number" reads, ACT-65), newest first. A day after `today` is never counted, and nothing before `from`.
 */
export function dayTimes(sources: TimeSources, today: string, from: string | null, most: number | null = TIME_DAYS): DayTime[] {
  const oldest = most == null ? (from?.slice(0, 10) ?? today) : shiftDay(today, -(most - 1));
  const first = from != null && from.slice(0, 10) > oldest ? from.slice(0, 10) : oldest;
  const n = Math.max(0, daysBetween(first, today) + 1);
  const days = Array.from({ length: n }, (_, k): DayTime & { own: Set<number>; ahead: Set<number>; known: boolean; entry: number; held: number } => ({
    day: shiftDay(today, -k),
    revise: { ...NOTHING },
    read: { ...NOTHING },
    memorize: { ...NOTHING },
    revised: false,
    sittings: [],
    ayahs: 0,
    own: new Set(),
    ahead: new Set(),
    known: false,
    entry: 0,
    held: 0,
  }));
  const at = (day: string) => {
    const k = daysBetween(day, today);
    return k >= 0 && k < n ? days[k] : null;
  };
  for (const r of sources.revised) {
    const d = at(r.day);
    if (!d || r.pages.length === 0) continue;
    d.revised = true;
    const minutes = minutesOf('revise', r);
    d.revise.minutes += minutes;
    // The day's minutes are of its own pages and of those it revised ahead; pages logged by hand had none of them.
    if (minutes > 0) {
      for (const p of r.timedPages && r.timedPages.length > 0 ? r.timedPages : r.pages) d.own.add(p);
      // Which pages they went into is known (SESS-10): those revised ahead are among them, or had none of it.
      if (r.timedPages && r.timedPages.length > 0) d.known = true;
    } else if (r.countsFor !== r.day) for (const p of r.pages) d.ahead.add(p);
  }
  for (const r of sources.read) {
    const d = at(r.day);
    const minutes = minutesOf('read', r);
    if (!d || minutes === 0) continue;
    const sitting = { minutes, pages: new Set(r.pages).size };
    d.read.minutes += minutes;
    d.read.pages += sitting.pages;
    d.sittings = [...d.sittings, sitting];
  }
  for (const m of sources.memorized) {
    const d = at(m.day);
    if (!d || m.pages.length === 0) continue;
    const item = { day: m.day, pages: m.pages, verses: m.verses };
    d.memorize.pages += memorizedItemShare(item);
    d.ayahs += memorizedItemAyahs(item);
    d.entry += minutesOf('memorize', m);
  }
  for (const s of sources.sessions) {
    const d = at(s.day);
    if (d) d.held += minutesOf('memorize', s);
  }
  return days.map(({ own, ahead, known, entry, held, ...d }) => ({
    ...d,
    revise: { minutes: d.revise.minutes, pages: d.revise.minutes > 0 ? new Set(known ? own : [...own, ...ahead]).size : 0 },
    // A timed session's minutes joined the day's entry (MEM-16) and an untimed one's didn't: the larger holds both, never their sum.
    memorize: { minutes: Math.max(entry, held), pages: d.memorize.pages },
  }));
}

// ── What is usual ────────────────────────────────────────────────────────

/** The middle one, or between the two middle ones; null of none. */
export function middle(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const k = s.length >> 1;
  return s.length % 2 === 1 ? s[k] : (s[k - 1] + s[k]) / 2;
}

// ── What is said ─────────────────────────────────────────────────────────

/** Minutes as they are said: to 1 under 10, to 5 from there. What is kept is no finer than that. */
export function saidMinutes(minutes: number): number {
  return minutes < 9.5 ? Math.max(1, Math.round(minutes)) : Math.max(10, 5 * Math.round(minutes / 5));
}

/** The same in hours and minutes. */
export function hoursAndMinutes(minutes: number): { hours: number; minutes: number } {
  const said = saidMinutes(minutes);
  return { hours: Math.floor(said / 60), minutes: said % 60 };
}
