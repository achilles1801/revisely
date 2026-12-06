// Memorization, "Surah as hero" (Revisely Dev, a choice of the Memorization page picker): the surah he is memorizing drawn as its
// own mushaf pages, the ayahs memorized written in gold, its pages memorized whole as gilt edges, and the days under it. Pure: what
// the page shows, what is new since it was last shown (the gold written in, a page turned, the surah closed into its card), and the
// days of the strip.

import { ayahCount, ayahKey, ayahsOnPage, pageOfAyah, suraOf, type AyahKey } from '../ayahKeys';
import { ayahRects, versesOnPage, type Rect } from '../ayahBounds';
import { daysBetween, shiftDay } from '../dayKeys';
import { ayahsOfItem, memorizedItemShare, type MemorizationItemLike } from '../memorizedAyahs';

/** A surah's first and last page in the print chosen. */
export function surahPages(surah: number): { first: number; last: number } {
  return { first: pageOfAyah(ayahKey(surah, 1)), last: pageOfAyah(ayahKey(surah, ayahCount(surah))) };
}

/** The surah's ayahs on a page, in order. */
export function surahAyahsOnPage(page: number, surah: number): AyahKey[] {
  return ayahsOnPage(page).filter((k) => suraOf(k) === surah);
}

/** Every ayah of the surah on the page is memorized: the page is gilt. */
export function pageWhole(page: number, surah: number, memorized: ReadonlySet<AyahKey>): boolean {
  const ayahs = surahAyahsOnPage(page, surah);
  return ayahs.length > 0 && ayahs.every((k) => memorized.has(k));
}

/** The pages of the surah memorized whole, from its first page. */
export function giltPages(surah: number, memorized: ReadonlySet<AyahKey>): boolean[] {
  const { first, last } = surahPages(surah);
  const out: boolean[] = [];
  for (let p = first; p <= last; p++) out.push(pageWhole(p, surah, memorized));
  return out;
}

export type InkState = 'gold' | 'grey' | 'other';

/** One ayah's place on a page: its boxes (bounds space, one a line) and how it is drawn. */
export interface PageAyah {
  key: AyahKey;
  rects: Rect[];
  state: InkState;
}

/** A page's ayahs in reading order: the surah's in gold or grey, another surah's (a page two share) set back. */
export function pageAyahs(page: number, surah: number, memorized: ReadonlySet<AyahKey>): PageAyah[] {
  return versesOnPage(page).map(({ sura, ayah }) => {
    const key = ayahKey(sura, ayah);
    return { key, rects: ayahRects(page, sura, ayah), state: sura !== surah ? 'other' : memorized.has(key) ? 'gold' : 'grey' };
  });
}

/** The first ayah of the surah not memorized, or null when it is all memorized. */
export function nextAyah(surah: number, memorized: ReadonlySet<AyahKey>): AyahKey | null {
  for (let a = 1; a <= ayahCount(surah); a++) if (!memorized.has(ayahKey(surah, a))) return ayahKey(surah, a);
  return null;
}

/** The page the hero opens on: the one holding the next ayah, else (all memorized) the last. */
export function openingPage(surah: number, memorized: ReadonlySet<AyahKey>): number {
  const next = nextAyah(surah, memorized);
  return next != null ? pageOfAyah(next) : surahPages(surah).last;
}

/** What was memorized of the surah since the page was last shown, a page at a time, and whether that finished it. */
export interface GildPlan {
  steps: { page: number; ayahs: AyahKey[] }[];
  /** The surah is all memorized now and wasn't before. */
  finished: boolean;
}

export function gildPlan(before: ReadonlySet<AyahKey>, after: ReadonlySet<AyahKey>, surah: number): GildPlan {
  const steps: GildPlan['steps'] = [];
  let wasWhole = true;
  let isWhole = true;
  for (let a = 1; a <= ayahCount(surah); a++) {
    const k = ayahKey(surah, a);
    if (!before.has(k)) wasWhole = false;
    if (!after.has(k)) isWhole = false;
    if (after.has(k) && !before.has(k)) {
      const page = pageOfAyah(k);
      const last = steps[steps.length - 1];
      if (last && last.page === page) last.ayahs.push(k);
      else steps.push({ page, ayahs: [k] });
    }
  }
  return { steps, finished: isWhole && !wasWhole && ayahCount(surah) > 0 };
}

/** The sweep that writes ayahs in gold: each box in reading order, where it starts on the way and how long it is (bounds units). */
export function sweepOf(rects: readonly Rect[]): { starts: number[]; total: number } {
  const starts: number[] = [];
  let total = 0;
  for (const r of rects) {
    starts.push(total);
    total += Math.max(1, r.x1 - r.x0);
  }
  return { starts, total };
}

/** How long writing that much gold takes: about half a second a line, never under half a second or over 2.4. */
export function sweepMs(units: number, lineUnits = 900): number {
  return Math.round(Math.max(500, Math.min(2400, (units / lineUnits) * 550)));
}

/** The edges either side of the page: up to `most` on each, each standing for its share of the pages there, gilt where they all are. */
export function edgesOf(gilt: readonly boolean[], at: number, most: number): { before: boolean[]; after: boolean[] } {
  const squeeze = (pages: boolean[]): boolean[] => {
    if (pages.length <= most) return pages;
    const out: boolean[] = [];
    for (let i = 0; i < most; i++) {
      const from = Math.floor((i * pages.length) / most);
      const to = Math.floor(((i + 1) * pages.length) / most);
      out.push(pages.slice(from, Math.max(from + 1, to)).every(Boolean));
    }
    return out;
  };
  return { before: squeeze(gilt.slice(0, at)), after: squeeze(gilt.slice(at + 1)) };
}

/** A day of the strip. */
export interface StripDay {
  day: string;
  /** What was marked memorized that day, in mushaf order. */
  ayahs: AyahKey[];
  /** Those ayahs in pages, each by its share (MEM-2). */
  share: number;
  /** A memorizing session that day (MEM-19). */
  worked: boolean;
}

/** The days of the strip, oldest first, in whole weeks ending today: back to the first memorizing, and at least `weeks` weeks. */
export function stripDays(
  items: readonly (MemorizationItemLike & { day: string })[],
  today: string,
  sessions: readonly { day: string }[] = [],
  weeks = 5,
): StripDay[] {
  const byDay = new Map<string, { ayahs: Set<AyahKey>; share: number; worked: boolean }>();
  const dayOf = (day: string) => {
    let d = byDay.get(day);
    if (!d) byDay.set(day, (d = { ayahs: new Set(), share: 0, worked: false }));
    return d;
  };
  for (const item of items) {
    if (item.day > today) continue;
    const ayahs = ayahsOfItem(item);
    if (ayahs.length === 0) continue;
    const d = dayOf(item.day);
    for (const a of ayahs) d.ayahs.add(a);
    d.share += memorizedItemShare(item);
  }
  for (const s of sessions) if (s.day <= today) dayOf(s.day).worked = true;
  // Whole weeks ending today, so each swipe back is seven days and the latest view ends on today.
  const earliest = [...byDay.keys()].sort()[0];
  const span = earliest ? daysBetween(earliest, today) + 1 : 0;
  const start = shiftDay(today, -(Math.max(weeks, Math.ceil(span / 7)) * 7 - 1));
  const out: StripDay[] = [];
  for (let day = start; day <= today; day = shiftDay(day, 1)) {
    const d = byDay.get(day);
    out.push({ day, ayahs: d ? [...d.ayahs].sort((a, b) => a - b) : [], share: d?.share ?? 0, worked: d?.worked ?? false });
  }
  return out;
}

/** Something happened that day: marked, or worked on. */
export const active = (d: StripDay): boolean => d.ayahs.length > 0 || d.worked;

/** Runs of at least `min` days with nothing, between two days with something (or up to today): the breaks the strip names. */
export function stripBreaks(days: readonly StripDay[], today: string, min = 7): { from: number; to: number; days: number }[] {
  const out: { from: number; to: number; days: number }[] = [];
  let seen = false;
  let run: number | null = null;
  for (let i = 0; i < days.length && days[i].day <= today; i++) {
    if (active(days[i])) {
      if (run != null && seen && i - run >= min) out.push({ from: run, to: i - 1, days: i - run });
      seen = true;
      run = null;
    } else if (run == null) run = i;
  }
  const last = days.findIndex((d) => d.day === today);
  if (run != null && seen && last >= run && last - run + 1 >= min) out.push({ from: run, to: last, days: last - run + 1 });
  return out;
}

/** The latest day with something in days [from, to] up to today, or null. */
export function latestActive(days: readonly StripDay[], from: number, to: number, today: string): number | null {
  for (let i = Math.min(to, days.length - 1); i >= Math.max(0, from); i--) if (days[i].day <= today && active(days[i])) return i;
  return null;
}

/** A day's bar: taller for more, by the square root, so a big day doesn't flatten the rest (0 to 1). */
export function barHeight(d: StripDay): number {
  const n = d.share >= 1 ? d.share * 15 : d.ayahs.length;
  return n <= 0 ? 0 : Math.min(1, Math.sqrt(n / 20));
}

/** The weeks back the strip can go: the whole weeks before the last `shown` weeks. */
export function stripWeeks(days: readonly StripDay[], shown = 5): number {
  return Math.max(0, Math.floor(days.length / 7) - shown);
}

/** Days from the strip's first to `day`. */
export function stripIndex(days: readonly StripDay[], day: string): number {
  return days.length > 0 ? daysBetween(days[0].day, day) : -1;
}

/** The surah to draw a day's ayahs in: its first ayah's, when it is the hero's (the page turns to it), else null. */
export function dayPageIn(d: StripDay, surah: number): number | null {
  const mine = d.ayahs.find((k) => suraOf(k) === surah);
  return mine != null ? pageOfAyah(mine) : null;
}

/**
 * With no surah chosen, the one to show closed into its gold card: the surah of the latest day's marks that is memorized whole now
 * (memorizing it whole leaves none chosen, SEAL-3), or null.
 */
export function lastFinished(items: readonly (MemorizationItemLike & { day: string })[], memorized: ReadonlySet<AyahKey>): number | null {
  const byDay = [...items].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  for (const item of byDay) {
    const ayahs = ayahsOfItem(item);
    for (let i = ayahs.length - 1; i >= 0; i--) {
      const s = suraOf(ayahs[i]);
      if (nextAyah(s, memorized) == null) return s;
    }
    if (ayahs.length > 0) return null;
  }
  return null;
}
