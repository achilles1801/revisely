// How long a part of the Qur'an takes (ACT-58, Revisely Dev; Majd, Dec 1 2026: "maybe someone is revising juz 25 and they want to see
// how long it takes them to go through juz 25 … It should be also for all three of these categories. They should have the same
// granularity, but we should only show the user metrics that they actually emit"). Pure, from the same times as lib/howLong/times.
//
// No page has a time of its own yet (SESS-12). What is kept is a day's, a sitting's or a marked day's minutes and the pages they went
// into, so a page's time is a share of those: the middle of how long a page took on the days that had it in them ("one tab and about is
// fine for now"). Never one rate for everything, or a surah's time would only be its length. Two things are said: 'exact', a day that
// was that part and nothing else; 'about', a division. A part with less than half of it ever timed says nothing rather than a guess.

import { ayahSharesOnPage, suraOf } from '../ayahKeys';
import { getMushafEdition, type MushafEditionId } from '../mushafEdition';
import { getJuzForPage } from '../quranData';
import { SUN_PAGES } from '../sunView';
import { middle, SITTING_PAGES, type DayTime, type TimeKind, type TimeSources, minutesOf } from './times';

export type PartCut = 'juz' | 'surah';

export interface Part {
  cut: PartCut;
  /** The juz or the surah. */
  n: number;
  /** Minutes. */
  minutes: number;
  /** Not from a day that was exactly it: a division, said "about". */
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
      if (pages.length > 0) out.push({ day: r.day, minutes, pages, share: pages.length });
    }
    return out;
  }
  if (kind === 'read') {
    return sources.read.flatMap((r) => {
      const minutes = minutesOf('read', r);
      const pages = [...new Set(r.pages)];
      return minutes > 0 && pages.length >= SITTING_PAGES && seen.has(r.day) ? [{ day: r.day, minutes, pages, share: pages.length }] : [];
    });
  }
  // Memorizing: a marked day's minutes over what was marked (the entry's or its sessions', as the day counts them).
  return days.flatMap((d) => {
    const pages = [...new Set(sources.memorized.filter((m) => m.day === d.day).flatMap((m) => [...m.pages]))];
    const share = d.memorize.pages;
    return d.memorize.minutes > 0 && share > 0 && pages.length > 0 ? [{ day: d.day, minutes: d.memorize.minutes, pages, share }] : [];
  });
}

/** Minutes a page, for each page ever timed: the middle of how long a page took in the stretches that had it. */
export function pageMinutes(list: readonly Stretch[]): Map<number, number> {
  const rates = new Map<number, number[]>();
  for (const s of list) {
    const rate = s.minutes / s.share;
    for (const p of s.pages) (rates.get(p) ?? rates.set(p, []).get(p)!).push(rate);
  }
  return new Map([...rates].map(([p, all]) => [p, middle(all) as number]));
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
    for (let p = 1; p <= SUN_PAGES; p++) for (const [n, share] of surahsOnPage(p)) all.set(n, (all.get(n) ?? 0) + share);
    allOfSurahs.set(edition, all);
  }
  return all.get(surah) ?? 0;
}

/** Each part's pages, with the share of each that is the part's. */
function partsOf(cut: PartCut, pages: readonly number[]): Map<number, Map<number, number>> {
  const out = new Map<number, Map<number, number>>();
  const add = (n: number, page: number, share: number) => (out.get(n) ?? out.set(n, new Map()).get(n)!).set(page, share);
  for (const page of pages) {
    if (cut === 'juz') add(getJuzForPage(page), page, 1);
    else for (const [surah, share] of surahsOnPage(page)) add(surah, page, share);
  }
  return out;
}

const same = (a: readonly number[], b: ReadonlySet<number>) => a.length === b.size && a.every((p) => b.has(p));

/**
 * How long each part takes, in the mushaf's order: those with enough of them timed. `pages`: what they have of the Qur'an for the kind
 * (revising, the pages memorized; reading and memorizing, the pages ever timed): a part is what they have of it.
 */
export function parts(cut: PartCut, list: readonly Stretch[], pages: readonly number[]): Part[] {
  const minutes = pageMinutes(list);
  const out: Part[] = [];
  for (const [n, of] of [...partsOf(cut, pages)].sort(([a], [b]) => a - b)) {
    const whole = [...of.values()].reduce((sum, s) => sum + s, 0);
    const timed = [...of].filter(([p]) => minutes.has(p));
    const timedShare = timed.reduce((sum, [, s]) => sum + s, 0);
    if (whole === 0 || timedShare < whole * ENOUGH_OF) continue;
    // Days that were exactly it, whole pages of its own: its time as it was.
    const mine = new Set([...of].filter(([, s]) => s > 1 - 1e-6).map(([p]) => p));
    const exact = mine.size === of.size ? list.filter((s) => same(s.pages, mine)) : [];
    if (exact.length > 0) {
      out.push({ cut, n, minutes: middle(exact.map((s) => s.minutes)) as number, about: false, pages: whole, timed: timedShare, days: new Set(exact.map((s) => s.day)).size });
      continue;
    }
    // What was never timed of it takes as long as the rest of it does.
    const known = timed.reduce((sum, [p, s]) => sum + (minutes.get(p) as number) * s, 0);
    const days = new Set(list.filter((s) => s.pages.some((p) => of.has(p))).map((s) => s.day)).size;
    out.push({ cut, n, minutes: (known / timedShare) * whole, about: true, pages: whole, timed: timedShare, days });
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
