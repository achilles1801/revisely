// Pace (ACT-63; Revisely Dev; Majd, Dec 1 2026, of the time tab: "it's so hard to understand what i'm looking at"; their pick, "A: a
// question, answered on a clock"; ~/Documents/revisely-today-mocks/meaning-dec1, time-a.html): how long does revising, reading or
// memorizing a page, a surah, a juz or everything they have take, in a period. Pure. Every minute comes from lib/howLong, so nothing
// said here is of other minutes than Activity's; and an answer always has the days it is made of, so what little it is made of shows.

import { getJuzForPage } from '../quranData';
import { dayTimes, middle, SITTING_PAGES, TIME_KINDS, type DayTime, type Spent, type TimeKind, type TimeSources } from '../howLong/times';
import { pageTimes, parts, stretches, type Part, type PartCut, type Stretch } from '../howLong/parts';
import { surahSharesOfPage } from '../pageSurahs';
import type { PartialPages } from '../passages';
import type { Period } from './periods';

export type Thing = { of: 'page' } | { of: PartCut; n: number } | { of: 'all' };

export interface Ask {
  kind: TimeKind;
  thing: Thing;
}

/** The plan, for everything they have: its pages, and how many a day. */
export interface PacePlan {
  pages: number;
  perDay: number;
}

/** A day of it, and its minutes. */
export interface DayOf {
  day: string;
  minutes: number;
}

export interface Answer {
  /** Null: not known in that period. */
  minutes: number | null;
  /** A division, or of more than one day: said "about". */
  about: boolean;
  /** The days it comes from, the newest first. */
  days: DayOf[];
  /** A surah's or juz's: its pages they have of it, and how many of those were timed; null otherwise. */
  pages: { have: number; timed: number } | null;
}

/** What was kept of a kind in a period, worked out once for every question asked of it. */
export interface Kept {
  kind: TimeKind;
  days: DayTime[];
  list: Stretch[];
  /** Each juz and surah there is a time for. */
  parts: Record<PartCut, ReadonlyMap<number, Part>>;
  /** What they have of the Qur'an for the kind: revising, what is memorized; reading and memorizing, what was timed. */
  pages: readonly number[];
  /**
   * Revising's partly memorized pages and their memorized ayahs: a page two surahs share is a surah's only by its own memorized ayahs
   * (MEM-24). Reading and memorizing go through every ayah of a page, so theirs is none.
   */
  partial?: PartialPages;
}

export function keptIn(
  sources: TimeSources,
  kind: TimeKind,
  period: Pick<Period, 'from' | 'to'> & { every?: boolean },
  memorized: readonly number[],
  partial?: PartialPages,
): Kept {
  // `every`: every day of the period, however long (One number's all time, ACT-65); else three months of it at most.
  const days = dayTimes(sources, period.to, period.from, period.every ? null : undefined);
  const list = stretches(sources, kind, days);
  const pages = kind === 'revise' ? memorized : [...pageTimes(list).keys()].sort((a, b) => a - b);
  const mine = kind === 'revise' ? partial : undefined;
  const of = (cut: PartCut) => new Map(parts(cut, list, pages, mine).map((p) => [p.n, p]));
  return { kind, days, list, parts: { juz: of('juz'), surah: of('surah') }, pages, ...(mine ? { partial: mine } : {}) };
}

/** Whether there is any of the kind at all: what there is none of isn't offered. */
export const anyOf = (days: readonly DayTime[], kind: TimeKind): boolean => days.some((d) => d[kind].minutes > 0);

const timedDays = (k: Kept): DayOf[] => k.days.filter((d) => d[k.kind].minutes > 0).map((d) => ({ day: d.day, minutes: d[k.kind].minutes }));

/** Minutes a page: revising and reading, the middle of the days' and the sittings'; memorizing, all the time over all that was marked. */
function aPage(k: Kept): number | null {
  if (k.kind === 'memorize') {
    const marked = k.days.filter((d) => d.memorize.pages > 0 && d.memorize.minutes > 0);
    const pages = marked.reduce((n, d) => n + d.memorize.pages, 0);
    if (pages <= 0) return null;
    // Pages marked by hand with no minutes took time nobody kept; days worked on with nothing marked took time too.
    return k.days.filter((d) => d.memorize.pages === 0 || d.memorize.minutes > 0).reduce((n, d) => n + d.memorize.minutes, 0) / pages;
  }
  const spent: Spent[] = k.kind === 'read' ? k.days.flatMap((d) => d.sittings.filter((s) => s.pages >= SITTING_PAGES)) : k.days.map((d) => d.revise).filter((s) => s.minutes > 0 && s.pages > 0);
  return middle(spent.map((s) => s.minutes / s.pages));
}

/** How much of a page is the part's: a partly memorized page's, by its memorized ayahs (MEM-24). Every Pace version asks here. */
export const partShare = (cut: PartCut, n: number, page: number, partial?: PartialPages): number =>
  cut === 'juz' ? (getJuzForPage(page) === n ? 1 : 0) : (surahSharesOfPage(page, partial).get(n) ?? 0);
const shareOf = partShare;

/** A part's days, and what each gave it: its pages' own times, else their share of that day's. */
function partDays(k: Kept, cut: PartCut, n: number): DayOf[] {
  const by = new Map<string, number>();
  for (const s of k.list) {
    for (const p of s.pages) {
      const share = shareOf(cut, n, p, k.partial);
      if (share === 0) continue;
      const minutes = s.own?.get(p) ?? (!s.own || s.divides ? s.minutes / s.share : 0);
      if (minutes > 0) by.set(s.day, (by.get(s.day) ?? 0) + minutes * share);
    }
  }
  return [...by].map(([day, minutes]) => ({ day, minutes })).sort((a, b) => (a.day < b.day ? 1 : -1));
}

export function answer(k: Kept, thing: Thing, plan: PacePlan | null): Answer {
  if (thing.of === 'page' || thing.of === 'all') {
    const days = timedDays(k);
    const each = aPage(k);
    if (thing.of === 'page') return { minutes: each, about: true, days, pages: null };
    return { minutes: each != null && plan ? each * plan.pages : null, about: true, days, pages: null };
  }
  const part = k.parts[thing.of].get(thing.n);
  const days = partDays(k, thing.of, thing.n);
  const of = k.pages.filter((p) => shareOf(thing.of, thing.n, p, k.partial) > 0);
  const have = of.reduce((sum, p) => sum + shareOf(thing.of, thing.n, p, k.partial), 0);
  if (!part) {
    const timed = new Set(k.list.flatMap((s) => [...s.pages]));
    return { minutes: null, about: false, days, pages: { have, timed: of.filter((p) => timed.has(p)).reduce((sum, p) => sum + shareOf(thing.of, thing.n, p, k.partial), 0) } };
  }
  return { minutes: part.minutes, about: part.about, days, pages: { have: part.pages, timed: part.timed } };
}

/** Activity's row (ACT-63): the minutes of a usual day of what they do most, revising, else reading, else memorizing; null with none. */
export function paceDays(sources: TimeSources, today: string, from: string | null): number | null {
  const days = dayTimes(sources, today, from);
  for (const kind of TIME_KINDS) {
    const usual = middle(days.filter((d) => d[kind].minutes > 0).map((d) => d[kind].minutes));
    if (usual != null) return usual;
  }
  return null;
}

/** What can be asked of a kind: a page while there is one, each juz and surah with a time, all of it while there is a plan. */
export function things(k: Kept, plan: PacePlan | null): { page: boolean; juz: number[]; surah: number[]; all: boolean } {
  const page = aPage(k) != null;
  return { page, juz: [...k.parts.juz.keys()], surah: [...k.parts.surah.keys()], all: k.kind === 'revise' && page && plan != null && plan.pages > 1 };
}

/**
 * What it opens on: what was looked at last, where it still has an answer; else the juz timed most lately, else a surah, else a page.
 */
export function opening(k: Kept, plan: PacePlan | null, last: Thing | null): Thing {
  const can = things(k, plan);
  if (last) {
    if (last.of === 'page' ? can.page : last.of === 'all' ? can.all : can[last.of].includes(last.n)) return last;
  }
  const lately = (cut: PartCut): Thing | null => {
    let best: { n: number; day: string } | null = null;
    for (const n of can[cut]) {
      const day = partDays(k, cut, n)[0]?.day ?? '';
      if (best == null || day > best.day) best = { n, day };
    }
    return best ? { of: cut, n: best.n } : null;
  };
  return lately('juz') ?? lately('surah') ?? { of: 'page' };
}

/** What an amount a day asks: a full day's minutes, and the days it takes. Nothing is changed by it. */
export function atRate(minutes: number, pages: number, perDay: number): { aDay: number; days: number } {
  const days = Math.max(1, Math.ceil(pages / Math.max(1, perDay)));
  return { aDay: (minutes / Math.max(1, pages)) * Math.min(perDay, pages), days };
}

/** The amounts offered, theirs among them, from a quarter of it to four times it. */
export function rates(plan: PacePlan): number[] {
  const all = new Set([1, 2, 3, 5, 10, 15, 20, 30, 40, 60, 100, plan.perDay]);
  return [...all].filter((r) => r >= plan.perDay / 4 && r <= plan.perDay * 4 && r <= plan.pages).sort((a, b) => a - b);
}
