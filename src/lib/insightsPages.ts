// What Insights' own pages add to their sections (Revisely Dev; Majd, Nov 27 2026: "yes build all seven screens", boards in
// ~/Documents/revisely-today-mocks/insights-v2/). Each page starts from its point, then a figure with its trend against the
// same length of days before the range, then what to do about it. Pure: the screen passes the data in.
// Days are YYYY-MM-DD revision days, as in lib/insightsView.

import { timedPageCount } from './time/timed';
import { getPagesForJuz } from './quranData';
import { formatDate, formatDay, t } from '../i18n';

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
const shiftDay = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// ── Memorization (MEM-11) ────────────────────────────────────────────────

export interface JuzDoneBy {
  juz: number;
  /** Its pages not memorized yet. */
  left: number;
  /** Pages memorized a month lately, rounded ("about 10 a month"). */
  perMonth: number;
  /** The day it is done at that pace. */
  day: string;
}

/**
 * When the juz in progress is done at this pace (MEM-11): the juz the latest memorization went into that isn't all
 * memorized, at the pages memorized over the last 90 days (or since the account began, 30 days at least). Null with
 * no juz in progress, under a page a month, or two years or more away.
 */
export function juzDoneBy(input: {
  memorized: Set<number>;
  memorizations: { day: string; pages: number[] }[];
  today: string;
  firstDay?: string | null;
}): JuzDoneBy | null {
  const { memorized, memorizations, today, firstDay } = input;
  const juzOf = (page: number) => {
    for (let juz = 1; juz <= 30; juz++) if (getPagesForJuz(juz).includes(page)) return juz;
    return null;
  };
  const leftIn = (juz: number) => getPagesForJuz(juz).filter((p) => !memorized.has(p)).length;
  // The latest memorization into a juz still in progress.
  let juz: number | null = null;
  for (const m of [...memorizations].filter((x) => daysBetween(x.day, today) >= 0).sort((x, y) => (x.day < y.day ? 1 : -1))) {
    for (const p of m.pages) {
      const j = memorized.has(p) ? juzOf(p) : null;
      if (j != null && leftIn(j) > 0) {
        juz = j;
        break;
      }
    }
    if (juz != null) break;
  }
  if (juz == null) return null;
  const age = firstDay ? daysBetween(firstDay.slice(0, 10), today) + 1 : 90;
  const window = Math.max(30, Math.min(90, age));
  const lately = new Set<number>();
  for (const m of memorizations) {
    const since = daysBetween(m.day, today);
    if (since >= 0 && since < window) for (const p of m.pages) if (memorized.has(p)) lately.add(p);
  }
  const perDay = lately.size / window;
  const perMonth = Math.round(perDay * 30);
  if (perMonth < 1) return null;
  const left = leftIn(juz);
  const days = Math.ceil(left / perDay);
  if (days >= 730) return null;
  return { juz, left, perMonth, day: shiftDay(today, days) };
}

/** "early January", "mid-February", "late March", with the year when it isn't this one ("mid-January 2028" next year too). */
export function partOfMonth(day: string, today: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const d = date.getUTCDate();
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  const month = formatDate(date, sameYear ? { month: 'long', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' });
  if (d <= 10) return t('activity.insights.monthEarly', { month });
  if (d <= 20) return t('activity.insights.monthMid', { month });
  return t('activity.insights.monthLate', { month });
}

/** Memorization's line: "At this pace, Juz 29 is done in mid-January" over "11 pages to go, at about 10 a month." */
export function doneByWords(done: JuzDoneBy, today: string): { title: string; detail: string } {
  return {
    title: t('activity.insights.doneBy', { juz: done.juz, when: partOfMonth(done.day, today) }),
    detail: t('activity.insights.doneByDetail', { count: done.left, perMonth: done.perMonth }),
  };
}

// ── Weak spots (ACT-39) ──────────────────────────────────────────────────

type RatingLog = { date: string; weaknessUpdates?: { page: number; rating: number }[] };

/** Weak is a rating of 1–2, moderate 3 (an unrated page counts as strong). */
const isWeak = (r: number | undefined) => r != null && r <= 2;
const isModerate = (r: number | undefined) => r === 3;

/**
 * Each memorized page's rating at the end of `day`: its last session rating on or before it; a page rated only after it
 * counts as strong then (pages start strong); a page no session in the logs rated keeps its rating now.
 */
export function ratingsOn(input: { logs: RatingLog[]; memorized: Set<number>; rating: (page: number) => number | undefined; day: string }): Map<number, number | undefined> {
  const { logs, memorized, rating, day } = input;
  const until = new Map<number, number>();
  const later = new Set<number>();
  for (const log of [...logs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    for (const w of log.weaknessUpdates ?? []) {
      if (log.date <= day) until.set(w.page, w.rating);
      else later.add(w.page);
    }
  }
  const out = new Map<number, number | undefined>();
  for (const p of memorized) out.set(p, until.has(p) ? until.get(p) : later.has(p) ? undefined : rating(p));
  return out;
}

/** Memorized pages weak now, and as the range began (null over All time, or with no session before it in the logs). */
export function weakCount(input: {
  logs: RatingLog[];
  memorized: Set<number>;
  rating: (page: number) => number | undefined;
  today: string;
  window: number | null;
}): { now: number; before: number | null } {
  const { logs, memorized, rating, today, window } = input;
  const now = [...memorized].filter((p) => isWeak(rating(p))).length;
  if (window == null) return { now, before: null };
  const start = shiftDay(today, -window);
  if (!logs.some((l) => l.date <= start)) return { now, before: null };
  const then = ratingsOn({ logs, memorized, rating, day: start });
  return { now, before: [...then.values()].filter(isWeak).length };
}

/** Weak and moderate pages at the end of each of the last `weeks` weeks, oldest first, the last ending today. */
export function strengthWeeks(input: {
  logs: RatingLog[];
  memorized: Set<number>;
  rating: (page: number) => number | undefined;
  today: string;
  weeks: number;
}): { end: string; weak: number; moderate: number }[] {
  const out: { end: string; weak: number; moderate: number }[] = [];
  for (let k = input.weeks - 1; k >= 0; k--) {
    const end = shiftDay(input.today, -7 * k);
    const on = k === 0 ? new Map([...input.memorized].map((p) => [p, input.rating(p)])) : ratingsOn({ ...input, day: end });
    const values = [...on.values()];
    out.push({ end, weak: values.filter(isWeak).length, moderate: values.filter(isModerate).length });
  }
  return out;
}

/** The memorized page rated weak most often in the range (at least twice), the first by page on a tie. */
export function weakMostOften(ratedWeak: Map<number, number>, memorized: Set<number>): { page: number; times: number } | null {
  let best: { page: number; times: number } | null = null;
  for (const [page, times] of ratedWeak) {
    if (!memorized.has(page) || times < 2) continue;
    if (!best || times > best.times || (times === best.times && page < best.page)) best = { page, times };
  }
  return best;
}

// ── Weekly charts (ACT-39, ACT-40) ───────────────────────────────────────

const weekStartWords = (end: string) => formatDay(shiftDay(end, -6), { day: 'numeric', month: 'short' }, 'en-GB');

/** A week of a weekly chart, ending `end`: "This week", or "Week of 3 Nov" by its first day (the line over the chart). */
export function weekName(end: string, today: string): string {
  return end === today ? t('activity.insights.weekThis') : t('activity.insights.weekOf', { day: weekStartWords(end) });
}

/**
 * Under a week's bar. `short` (every bar labelled, 10 bars or fewer): its first day's number, "16", the line above naming
 * the week; "16 Nov" and "This wk" were cut on an SE at the largest text, in a 32 pt slot. Otherwise "16 Nov", and "This
 * wk" for the newest: only the ends and the pick are labelled then, each with room of its own.
 */
export function weekBarLabel(end: string, today: string, short: boolean): string {
  if (short) return formatDay(shiftDay(end, -6), { day: 'numeric' });
  return end === today ? t('activity.insights.weekThisShort') : weekStartWords(end);
}

// ── Pace (ACT-40) ────────────────────────────────────────────────────────

export type DayPart = 'dawn' | 'morning' | 'afternoon' | 'evening' | 'night';

/** Before 7 AM, 7 to noon, noon to 5 PM, 5 to 9 PM, after 9 PM: by the hour a session began, on the phone's clock. */
export function dayPartOf(hour: number): DayPart {
  return hour < 7 ? 'dawn' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night';
}

/** A part needs this many timed revisions in the range to count. */
export const PART_MIN_ITEMS = 3;

/**
 * When they're quickest (ACT-40): minutes a page of the timed revisions in the range by the part of the day each began,
 * the quickest part and the slowest, from two parts with PART_MIN_ITEMS each, at least 0.2 min a page apart. Null otherwise.
 */
export function quickestPart(
  revised: { day: string; countsFor?: string; pages: number[]; minutes: number | null; occurredAt?: number | null }[],
  today: string,
  window: number,
): { quickest: { part: DayPart; perPage: number }; slowest: { part: DayPart; perPage: number } } | null {
  const sums = new Map<DayPart, { minutes: number; pages: number; items: number }>();
  for (const r of revised) {
    if (r.countsFor != null && r.countsFor !== r.day) continue;
    if (r.occurredAt == null || r.minutes == null || r.minutes <= 0 || r.pages.length === 0) continue;
    const age = daysBetween(r.day, today);
    if (age < 0 || age >= window) continue;
    const part = dayPartOf(new Date(r.occurredAt).getHours());
    const s = sums.get(part) ?? { minutes: 0, pages: 0, items: 0 };
    s.minutes += r.minutes;
    s.pages += timedPageCount(r);
    s.items += 1;
    sums.set(part, s);
  }
  const parts = [...sums.entries()].filter(([, s]) => s.items >= PART_MIN_ITEMS).map(([part, s]) => ({ part, perPage: s.minutes / s.pages }));
  if (parts.length < 2) return null;
  parts.sort((a, b) => a.perPage - b.perPage);
  const quickest = parts[0];
  const slowest = parts[parts.length - 1];
  if (slowest.perPage - quickest.perPage < 0.2) return null;
  return { quickest, slowest };
}
