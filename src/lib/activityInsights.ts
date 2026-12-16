// Activity's Insights and calendar marks, from items (Activity spec section 5, C3).
// Pure: the screens pass in items and get the figures. Days are YYYY-MM-DD revision days.

import { timedPageCount } from './time/timed';
import { memorizedItemAyahs, memorizedItemShare } from './memorizedAyahs';
import { dayNumber, daysBetween } from './dayKeys';

export interface Revised { day: string; pages: number[]; assigned?: number[]; minutes: number | null; timedPages?: number[]; countsFor: string; }
/** A day's memorized entry: its pages, and the ayahs marked where only part of a page was (MEM-1). */
export interface Memorized { day: string; pages: number[]; verses?: number[]; }
export interface Read { day: string; pages: number[]; minutes: number | null; }

/** Pace shows only when at least this many items carry minutes (suggested; open point). */
export const PACE_MIN_ITEMS = 10;


/** The last day each page was revised (own or credited items, by the day it counts for). */
/**
 * Each page's last revision: the day it was revised, whatever day it was credited to (AHEAD-6). Pages
 * revised ahead (Keep going) or caught up are revised that day; they count for their own day only in the
 * schedule (lib/aheadCredit). Before Nov 9 2026 this read the credited day and skipped a credit for a later
 * day, so pages revised ahead were missing from Coverage until their day came.
 */
export function lastRevisedByPage(revised: Revised[], today: string): Map<number, string> {
  const last = new Map<number, string>();
  for (const r of revised) {
    const on = r.day ?? r.countsFor;
    if (daysBetween(on, today) < 0) continue;
    for (const p of r.pages) {
      const prev = last.get(p);
      if (prev == null || on > prev) last.set(p, on);
    }
  }
  return last;
}

/** Share of memorized pages revised within the last `window` days (today included). */
export function coverage(memorized: Set<number>, last: Map<number, string>, today: string, window: number): number {
  if (memorized.size === 0) return 0;
  let n = 0;
  for (const p of memorized) {
    const d = last.get(p);
    if (d != null && daysBetween(d, today) < window) n++;
  }
  return n / memorized.size;
}

/** The juz whose memorized pages were revised longest ago (or never). */
export function juzUntouchedLongest(
  juzOf: (page: number) => number,
  memorized: Set<number>,
  last: Map<number, string>,
  today: string,
): { juz: number; daysSince: number | null } | null {
  const oldest = new Map<number, number | null>(); // juz -> days since its newest revision (null: never)
  for (const p of memorized) {
    const j = juzOf(p);
    const d = last.get(p);
    const since = d == null ? null : daysBetween(d, today);
    if (!oldest.has(j)) oldest.set(j, since);
    else {
      const cur = oldest.get(j);
      // The juz is as untouched as its least recently revised page.
      if (since == null || (cur != null && since > cur)) oldest.set(j, since);
    }
  }
  let best: { juz: number; daysSince: number | null } | null = null;
  for (const [juz, since] of oldest) {
    if (best == null || (since == null && best.daysSince != null) || (since != null && best.daysSince != null && since > best.daysSince)) {
      best = { juz, daysSince: since };
    }
  }
  return best;
}

/** Days with any Revised or Read item in the window, and per weekday (0 = Sunday). */
export function consistency(
  items: { day: string }[],
  today: string,
  window: number,
): { days: number; of: number; perWeekday: number[] } {
  const seen = new Set<string>();
  for (const i of items) if (daysBetween(i.day, today) >= 0 && daysBetween(i.day, today) < window) seen.add(i.day);
  const perWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const d of seen) perWeekday[new Date(`${d}T00:00:00Z`).getUTCDay()]++;
  return { days: seen.size, of: window, perWeekday };
}

/** Pages memorized per month, from memorization items (YYYY-MM -> pages). */
export function growthByMonth(memorized: Memorized[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of memorized) {
    const month = m.day.slice(0, 7);
    out.set(month, (out.get(month) ?? 0) + m.pages.length);
  }
  return out;
}

/** Minutes per page over the window, or null when too few items carry minutes. */
export function pace(items: { pages: number[]; timedPages?: number[]; minutes: number | null; day: string }[], today: string, window: number): number | null {
  const timed = items.filter((i) => i.minutes != null && i.minutes > 0 && daysBetween(i.day, today) >= 0 && daysBetween(i.day, today) < window);
  if (timed.length < PACE_MIN_ITEMS) return null;
  const minutes = timed.reduce((n, i) => n + (i.minutes ?? 0), 0);
  const pages = timed.reduce((n, i) => n + timedPageCount(i), 0);
  return pages > 0 ? minutes / pages : null;
}

/** Pages of the day's plan revised ahead on an earlier day (AHEAD-2), by the day they were revised, earliest first. */
export interface RevisedAhead { day: string; pages: number[]; }

/**
 * A day's revised pages against its plan (ACT-32): `assigned` is the day's plan, `done` how many of those pages were
 * revised, and `pages` every page revised on the day, the plan's and any others. Pages outside the plan never count
 * toward it. A planned page revised ahead on an earlier day counts for it too (AHEAD-2), in `done` and in `ahead`: a day
 * whose pages left were all revised is done, "10 of 10", not "9 of 10" as though one were missed (Majd, Dec 14 2026: "it
 * says 9/10 which is technically correct because i only had 9 left today since i revised ahead yesterday but reading 9/10
 * makes it seem like i missed a page today").
 */
function revisedAgainstPlan(
  own: Pick<Revised, 'pages' | 'assigned'>[],
  before: Pick<Revised, 'day' | 'pages'>[] = [],
  scheduled?: () => readonly number[],
  carried: readonly number[] = [],
): { done: number; assigned: number; pages: number[]; ahead: RevisedAhead[] } {
  const held = own.flatMap((r) => r.assigned ?? []);
  // No session of its own holds the day's plan (done ahead whole, or partly and then not opened): the schedule's. And the
  // pages added to it from earlier days, which its session holds too (ACT-32, CARRY-2): Home's "1 of 10".
  const plan = new Set([...(held.length === 0 && before.length > 0 && scheduled ? scheduled() : held), ...carried]);
  const pages = [...new Set(own.flatMap((r) => r.pages))].sort((a, b) => a - b);
  const onDay = new Set(pages);
  const aheadOn = new Map<number, string>();
  for (const r of before) {
    for (const p of r.pages) {
      // A page revised ahead twice is named by the later day.
      const at = aheadOn.get(p);
      if (plan.has(p) && !onDay.has(p) && (at == null || r.day > at)) aheadOn.set(p, r.day);
    }
  }
  const ahead = [...new Set(aheadOn.values())].sort().map((day) => ({
    day,
    pages: [...aheadOn].filter(([, d]) => d === day).map(([p]) => p).sort((a, b) => a - b),
  }));
  return { done: pages.filter((p) => plan.has(p)).length + aheadOn.size, assigned: plan.size, pages, ahead };
}

/**
 * What was revised ahead for a day on the days before it (AHEAD-2): their credit items for it. On the automatic plan, also
 * those for the `window` days before it (lib/aheadCredit creditWindow, AHEAD-4): a page memorized in between moves a page
 * revised ahead onto a later day, which then counts it done, as Home and the session do.
 */
const aheadFor = (revised: readonly Revised[], day: string, window = 0) =>
  revised.filter((r) => r.countsFor > r.day && r.countsFor <= day && daysBetween(r.countsFor, day) <= window);

/** What a day's figures are read from: the calendar's items, and how to read a day no session of its own holds. */
export interface DayInput {
  revised: Revised[];
  memorized: Memorized[];
  read: Read[];
  noteDays: Set<string>;
  worked?: ReadonlyMap<string, number>;
  /**
   * A day's plan where no session of its own holds one, as the streak reads it (lib/carryOver planDuePages); none after
   * today. Asked only for a day with pages revised ahead for it: a day done ahead whole is done, not empty (AHEAD-2).
   */
  planOf?: (day: string) => readonly number[];
  /** How many days a page revised ahead stays done after the day it counted for (lib/aheadCredit creditWindow). */
  aheadWindow?: number;
  /**
   * The pages added to a day from earlier days (its carry-over, CARRY-2, CARRY-3), which its session holds and Home's ring counts:
   * today's alone, while the account has them (ACT-32).
   */
  carriedOn?: (day: string) => readonly number[];
}

/** A day's revision against its plan, from what was revised on it and ahead for it. */
const countedOn = (input: DayInput, day: string) =>
  revisedAgainstPlan(
    doneOn(input.revised, day),
    aheadFor(input.revised, day, input.aheadWindow),
    input.planOf && (() => input.planOf!(day)),
    input.carriedOn?.(day),
  );

/**
 * What was revised on a day: its own items, and the pages of earlier days caught up on it (SESS-7, AHEAD-6). Its own
 * items alone left a day Keep daily amount filled with yesterday's pages (CARRY-2), all revised, unshaded: a session that
 * caught up only earlier days has no item of its own (Majd, Dec 11 2026: "make sure that revising ahead or revising
 * things that you missed from before, is all being taken into account ... on the activity page").
 */
const doneOn = (revised: readonly Revised[], day: string) => revised.filter((r) => r.day === day && r.countsFor <= day);

/**
 * One calendar day's marks (C3): the ring is the share of assigned pages revised. A day with pages logged and no plan
 * is a revised day too, its ring whole (ACT-5).
 */
export function dayMarks(
  day: string,
  input: DayInput,
): { ring: number | null; memorized: boolean; read: boolean; note: boolean; worked?: boolean } {
  const { done, assigned, pages } = countedOn(input, day);
  return {
    // A plan none of whose pages were revised (only pages of another day's, revised ahead for it): nothing to draw.
    ring: assigned > 0 && (done > 0 || pages.length > 0) ? done / assigned : pages.length > 0 ? 1 : null,
    memorized: input.memorized.some((m) => m.day === day),
    read: input.read.some((r) => r.day === day),
    note: input.noteDays.has(day),
    // Worked on with nothing marked (MEM-19): what is marked is the stronger.
    worked: input.worked?.has(day) && !input.memorized.some((m) => m.day === day) ? true : undefined,
  };
}

/** What a calendar day previews under the grid: the blocks it holds, with their figures. */
function memorizedOn(items: readonly Memorized[]): { ayahs: number; share: number } | null {
  if (items.length === 0) return null;
  return { ayahs: items.reduce((n, m) => n + memorizedItemAyahs(m), 0), share: items.reduce((n, m) => n + memorizedItemShare(m), 0) };
}

export function dayPreview(
  day: string,
  input: DayInput,
): { workedMinutes?: number; revised: { done: number; assigned: number; pages: number[]; ahead: RevisedAhead[]; minutes: number | null } | null; memorizedPages: number; memorized: { ayahs: number; share: number } | null; readPages: number; readMinutes: number | null; notes: boolean } {
  const own = input.revised.filter((r) => r.day === day && r.countsFor === day);
  const counted = countedOn(input, day);
  const minutes = own.reduce<number | null>((n, r) => (r.minutes == null ? n : (n ?? 0) + r.minutes), null);
  const reads = input.read.filter((r) => r.day === day);
  const readMinutes = reads.reduce<number | null>((n, r) => (r.minutes == null ? n : (n ?? 0) + r.minutes), null);
  return {
    revised: (counted.assigned > 0 && counted.done > 0) || counted.pages.length > 0 ? { ...counted, minutes } : null,
    // None: not worked on, or something is marked.
    workedMinutes: dayMarks(day, input).worked ? (input.worked?.get(day) ?? 0) : undefined,
    memorizedPages: input.memorized.filter((m) => m.day === day).reduce((n, m) => n + m.pages.length, 0),
    // How much, by each ayah's share (MEM-2): one ayah is never "1 page".
    memorized: memorizedOn(input.memorized.filter((m) => m.day === day)),
    readPages: reads.reduce((n, r) => n + r.pages.length, 0),
    readMinutes,
    notes: input.noteDays.has(day),
  };
}

/** The window's days, oldest first, each with whether it had a revision or a read (the consistency picture). */
export function dayPattern(items: { day: string }[], today: string, window: number): boolean[] {
  const had = new Set(items.map((i) => i.day));
  const out: boolean[] = [];
  for (let k = window - 1; k >= 0; k--) {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - k);
    out.push(had.has(d.toISOString().slice(0, 10)));
  }
  return out;
}

