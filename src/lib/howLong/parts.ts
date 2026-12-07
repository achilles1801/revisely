// How long a part of the Qur'an takes (ACT-58, Revisely Dev; Majd, Dec 1 2026: "maybe someone is revising juz 25 and they want to see
// how long it takes them to go through juz 25 … It should be also for all three of these categories. They should have the same
// granularity, but we should only show the user metrics that they actually emit"). Pure, from the same times as lib/howLong/times.
//
// Since SESS-12 a page has a time of its own wherever time was counted or timed, and that is its time. Before it, what is kept is a day's, a
// sitting's or a marked day's minutes and the pages they went into, so a page's time is a share of those: the middle of how long a page
// took on the days that had it in them ("one tab and about is fine for now"). Never one rate for everything, or a surah's time would only
// be its length. Two things are said: 'exact', a day that was that part and nothing else, or every page of it timed by itself; 'about', a
// division. A part with less than half of it ever timed says nothing rather than a guess.

import { ayahSharesOnPage, suraOf } from '../ayahKeys';
import { getMushafEdition, type MushafEditionId } from '../mushafEdition';
import { getJuzForPage } from '../quranData';
import { surahSharesOfPage } from '../pageSurahs';
import type { PartialPages } from '../passages';
import { TOTAL_QURAN_PAGES } from '../../types/firestore';
import { anyPageSecs, pageSecsOf, type PageSecs } from '../time/pageSecs';
import { middle, SITTING_PAGES, type DayTime, type TimeKind, type TimeSources, minutesOf } from './times';

export type PartCut = 'juz' | 'surah';

export interface Part {
  cut: PartCut;
  /** The juz or the surah. */
  n: number;
  /** Minutes. */
  minutes: number;
  /** Neither from a day that was exactly it nor from its pages' own times: a division, said "about". */
  about: boolean;
  /** Its pages (by share), and those ever timed. */
  pages: number;
  timed: number;
  /** The days it was exactly, or the days its pages were timed on. */
  days: number;
}

/** Under this much of a part ever timed, nothing is said of it. */
export const ENOUGH_OF = 0.5;

/** A stretch of minutes and the pages it went into. */
export interface Stretch {
  day: string;
  minutes: number;
  pages: readonly number[];
  /** How many pages that is: for what was memorized, by share; else as many as there are. */
  share: number;
  /** How long each page of it took by itself (SESS-12), those that were in front long enough to be one; none: not kept. */
  own?: ReadonlyMap<number, number>;
  /** Its pages with no time of their own may still have a share of it. */
  divides?: boolean;
}

/** In front for less than this, a page was passed over and not revised or read in it: its time says nothing (minutes). */
export const LEAST = 15 / 60;

/** The times of its own that each of these pages has; undefined where none was kept at all. */
function ownOf(pageSecs: PageSecs | undefined, pages: readonly number[]): ReadonlyMap<number, number> | undefined {
  const secs = pageSecsOf(pageSecs);
  if (!anyPageSecs(secs)) return undefined;
  return new Map(pages.flatMap((p) => (secs[p] / 60 >= LEAST ? [[p, secs[p] / 60] as const] : [])));
}

/** How much of a page an entry marked: all of it, or the ayahs it names. */
function shareMarked(page: number, verses: readonly number[] | null | undefined): number {
  if (verses == null) return 1;
  const its = new Set(verses);
  return [...ayahSharesOnPage(page)].reduce((sum, [k, share]) => sum + (its.has(k) ? share : 0), 0);
}

/** Every stretch kept of a kind, in the days looked at. A sitting on one page is going over it, not reading on (SITTING_PAGES). */
export function stretches(sources: TimeSources, kind: TimeKind, days: readonly DayTime[]): Stretch[] {
  const seen = new Map(days.map((d) => [d.day, d]));
  if (kind === 'revise') {
    const out: Stretch[] = [];
    for (const r of sources.revised) {
      const minutes = minutesOf('revise', r);
      if (minutes === 0 || !seen.has(r.day)) continue;
      // Pages revised ahead that day are in its minutes, unless which pages they went into is known (SESS-10).
      const named = r.timedPages && r.timedPages.length > 0;
      const ahead = named ? [] : sources.revised.filter((o) => o.day === r.day && o.countsFor !== o.day).flatMap((o) => [...o.pages]);
      const pages = [...new Set([...(named ? (r.timedPages as readonly number[]) : r.pages), ...ahead])];
      const own = ownOf(r.pageSecs, pages);
      if (pages.length > 0) out.push({ day: r.day, minutes, pages, share: pages.length, ...(own ? { own } : {}) });
    }
    return out;
  }
  if (kind === 'read') {
    return sources.read.flatMap((r) => {
      const minutes = minutesOf('read', r);
      const pages = [...new Set(r.pages)];
      if (minutes === 0 || pages.length < SITTING_PAGES || !seen.has(r.day)) return [];
      const own = ownOf(r.pageSecs, pages);
      return [{ day: r.day, minutes, pages, share: pages.length, ...(own ? { own } : {}) }];
    });
  }
  // Memorizing: a marked day's minutes over what was marked (the entry's or its sessions', as the day counts them). A page is learned over
  // days, so its own time is all of what its sessions up to that day gave it; it is said of the last day it was marked.
  const [spent, marked] = [new Map<number, number>(), new Map<number, number>()];
  return [...days].reverse().flatMap((d): Stretch[] => {
    for (const s of sources.sessions) {
      if (s.day !== d.day) continue;
      for (const [p, secs] of Object.entries(pageSecsOf(s.pageSecs))) spent.set(Number(p), (spent.get(Number(p)) ?? 0) + secs / 60);
    }
    const items = sources.memorized.filter((m) => m.day === d.day);
    const pages = [...new Set(items.flatMap((m) => [...m.pages]))];
    for (const m of items) for (const p of m.pages) marked.set(p, Math.min(1, (marked.get(p) ?? 0) + shareMarked(p, m.verses)));
    const share = d.memorize.pages;
    if (d.memorize.minutes === 0 || share === 0 || pages.length === 0) return [];
    // Only of a page memorized whole since: part of one took part of its time.
    const own = new Map(pages.flatMap((p) => ((marked.get(p) ?? 0) > 1 - 1e-6 && (spent.get(p) ?? 0) >= LEAST ? [[p, spent.get(p) as number] as const] : [])));
    return [{ day: d.day, minutes: d.memorize.minutes, pages, share, ...(own.size > 0 ? { own, divides: true } : {}) }];
  });
}

/** A page's minutes, and whether they are its own (SESS-12) or a share of a day's. */
export interface PageTime {
  minutes: number;
  own: boolean;
}

/**
 * Minutes a page, for each page ever timed: the middle of the times of its own; of one with none, the middle of how long a page took in the
 * stretches that had it. Where each page's time was kept, one that has none there was passed over: nothing is divided over it.
 */
export function pageTimes(list: readonly Stretch[]): Map<number, PageTime> {
  const [own, shared] = [new Map<number, number[]>(), new Map<number, number[]>()];
  const add = (to: Map<number, number[]>, p: number, minutes: number) => (to.get(p) ?? to.set(p, []).get(p)!).push(minutes);
  for (const s of list) {
    for (const p of s.pages) {
      const its = s.own?.get(p);
      if (its != null) add(own, p, its);
      else if (!s.own || s.divides) add(shared, p, s.minutes / s.share);
    }
  }
  const out = new Map<number, PageTime>([...shared].map(([p, all]) => [p, { minutes: middle(all) as number, own: false }]));
  for (const [p, all] of own) out.set(p, { minutes: middle(all) as number, own: true });
  return out;
}

/** The surahs on a page, each by its share of the page. */
export function surahsOnPage(page: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const [ayah, share] of ayahSharesOnPage(page)) out.set(suraOf(ayah), (out.get(suraOf(ayah)) ?? 0) + share);
  return out;
}

/** A surah's pages, by its share of each, in the edition they read. */
const allOfSurahs = new Map<MushafEditionId, Map<number, number>>();
export function surahPages(surah: number): number {
  const edition = getMushafEdition();
  let all = allOfSurahs.get(edition);
  if (!all) {
    all = new Map();
    for (let p = 1; p <= TOTAL_QURAN_PAGES; p++) for (const [n, share] of surahsOnPage(p)) all.set(n, (all.get(n) ?? 0) + share);
    allOfSurahs.set(edition, all);
  }
  return all.get(surah) ?? 0;
}

/**
 * Each part's pages, with the share of each that is the part's. A partly memorized page (`partial`, revising's) is a surah's only by its
 * memorized ayahs there (MEM-24): Yusuf begun on page 235 gives Hud none of it.
 */
function partsOf(cut: PartCut, pages: readonly number[], partial?: PartialPages): Map<number, Map<number, number>> {
  const out = new Map<number, Map<number, number>>();
  const add = (n: number, page: number, share: number) => (out.get(n) ?? out.set(n, new Map()).get(n)!).set(page, share);
  for (const page of pages) {
    if (cut === 'juz') add(getJuzForPage(page), page, 1);
    else for (const [surah, share] of surahSharesOfPage(page, partial)) add(surah, page, share);
  }
  return out;
}

const same = (a: readonly number[], b: ReadonlySet<number>) => a.length === b.size && a.every((p) => b.has(p));

/**
 * How long each part takes, in the mushaf's order: those with enough of them timed. `pages`: what they have of the Qur'an for the kind
 * (revising, the pages memorized; reading and memorizing, the pages ever timed): a part is what they have of it.
 */
export function parts(cut: PartCut, list: readonly Stretch[], pages: readonly number[], partial?: PartialPages): Part[] {
  const times = pageTimes(list);
  const out: Part[] = [];
  for (const [n, of] of [...partsOf(cut, pages, partial)].sort(([a], [b]) => a - b)) {
    const whole = [...of.values()].reduce((sum, s) => sum + s, 0);
    const timed = [...of].filter(([p]) => times.has(p));
    const timedShare = timed.reduce((sum, [, s]) => sum + s, 0);
    if (whole === 0 || timedShare < whole * ENOUGH_OF) continue;
    const mine = new Set([...of].filter(([, s]) => s > 1 - 1e-6).map(([p]) => p));
    // Every page of it timed by itself, and whole: nothing in it is a share of anything, and it is what was really given to it (a sitting's
    // minutes are also those the page was left in).
    const byPage = mine.size === of.size && [...of.keys()].every((p) => times.get(p)?.own === true);
    // Days that were exactly it, whole pages of its own: its time as it was. Not one where pages were passed over: it wasn't gone through.
    const exact = mine.size === of.size && !byPage ? list.filter((s) => (!s.own || s.divides) && same(s.pages, mine)) : [];
    if (exact.length > 0) {
      out.push({ cut, n, minutes: middle(exact.map((s) => s.minutes)) as number, about: false, pages: whole, timed: timedShare, days: new Set(exact.map((s) => s.day)).size });
      continue;
    }
    // What was never timed of it takes as long as the rest of it does.
    const known = timed.reduce((sum, [p, s]) => sum + (times.get(p) as PageTime).minutes * s, 0);
    const days = new Set(list.filter((s) => s.pages.some((p) => of.has(p))).map((s) => s.day)).size;
    out.push({ cut, n, minutes: (known / timedShare) * whole, about: !byPage, pages: whole, timed: timedShare, days });
  }
  return out;
}

/** How long everything they set takes: a day's pages, and the whole round of them. Null until a page's time is known. */
export interface Whole {
  day: number;
  round: number;
  /** The days the round takes. */
  days: number;
  pages: number;
}
export function whole(aPage: number | null, perDay: number, memorized: number, days: number): Whole | null {
  if (aPage == null || perDay <= 0 || memorized <= 0 || days <= 0) return null;
  return { day: aPage * perDay, round: aPage * memorized, days, pages: memorized };
}
