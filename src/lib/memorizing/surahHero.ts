// Memorization, "Surah as hero" (Revisely Dev, a choice of the Memorization page picker): the surah he is memorizing drawn as its
// own mushaf pages, the ayahs memorized written in gold, its pages memorized whole as gilt edges, and the days under it. Pure: what
// the page shows, what is new since it was last shown (the gold written in, a page turned, the surah closed into its card), the
// days memorizing, and a day's portion page by page (what a day picked lights up, and where the page lands).

import { ayahCount, ayahKey, ayahOf, ayahsOnPage, pageOfAyah, suraOf, type AyahKey } from '../ayahKeys';
import { ayahRects, versesOnPage, type Rect } from '../ayahBounds';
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

/** A day of memorizing. */
export interface MemorizingDay {
  day: string;
  /** What was marked memorized that day, in mushaf order. */
  ayahs: AyahKey[];
  /** Those ayahs in pages, each by its share (MEM-2). */
  share: number;
  /** A memorizing session that day (MEM-19). */
  worked: boolean;
}

/** The days with something memorized or a memorizing session, up to today. */
export function memorizingDays(
  items: readonly (MemorizationItemLike & { day: string })[],
  today: string,
  sessions: readonly { day: string }[] = [],
): Map<string, MemorizingDay> {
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
  const out = new Map<string, MemorizingDay>();
  for (const day of [...byDay.keys()].sort()) {
    const d = byDay.get(day)!;
    out.set(day, { day, ayahs: [...d.ayahs].sort((a, b) => a - b), share: d.share, worked: d.worked });
  }
  return out;
}

/** The first day with anything, or null. */
export const firstDayOf = (days: ReadonlyMap<string, MemorizingDay>): string | null => days.keys().next().value ?? null;

/** Where the page lands with no day picked: the latest day with ayahs of the surah memorized, or null (Majd, Dec 7 2026). */
export function defaultDay(days: ReadonlyMap<string, MemorizingDay>, surah: number): string | null {
  const list = [...days.values()];
  for (let i = list.length - 1; i >= 0; i--) if (list[i].ayahs.some((k) => suraOf(k) === surah)) return list[i].day;
  return null;
}

/** A page of a day's portion: the page, the surah it is drawn for, and the portion's ayahs on it in order. */
export interface PortionStep {
  page: number;
  surah: number;
  ayahs: AyahKey[];
}

/**
 * A day's portion a page at a time, in mushaf order: the 2nd half of a page and the 1st of the next are two steps (Majd, Dec 7
 * 2026: "clicking tuesday should essentially show me an animation of those two half pages being highlighted"). Each page is drawn
 * for `prefer` (the surah being memorized) where the portion has some of it there, else for the surah of its last ayah there.
 */
export function portionSteps(ayahs: readonly AyahKey[], prefer: number | null): PortionStep[] {
  const steps: PortionStep[] = [];
  for (const k of [...ayahs].sort((a, b) => a - b)) {
    const page = pageOfAyah(k);
    const last = steps[steps.length - 1];
    if (last && last.page === page) last.ayahs.push(k);
    else steps.push({ page, surah: suraOf(k), ayahs: [k] });
  }
  for (const s of steps) s.surah = prefer != null && s.ayahs.some((k) => suraOf(k) === prefer) ? prefer : suraOf(s.ayahs[s.ayahs.length - 1]);
  return steps;
}

/** Where a portion ends: its last page, in the surah being memorized where it has some of it (the page the hero lands on). */
export function portionEnd(ayahs: readonly AyahKey[], surah: number): PortionStep | null {
  const own = ayahs.filter((k) => suraOf(k) === surah);
  const steps = portionSteps(own.length > 0 ? own : ayahs, surah);
  return steps[steps.length - 1] ?? null;
}

/**
 * How long a page of a day's portion takes to light up: about a third of a second a line, from 0.3 s to 1.1 s; quicker a page
 * when the day is many pages, so the whole of it stays under about 2.6 s of lighting.
 */
export function lightMs(units: number, steps: number, lineUnits = 900): number {
  const own = Math.max(300, Math.min(1100, (units / lineUnits) * 330));
  return Math.round(Math.min(own, Math.max(220, 2600 / Math.max(1, steps))));
}

/** How far into the portion's boxes on a page: their total width (bounds units), the sweep's length. */
export function portionUnits(step: PortionStep): number {
  return step.ayahs.reduce((n, k) => n + ayahRects(step.page, suraOf(k), ayahOf(k)).reduce((m, r) => m + Math.max(1, r.x1 - r.x0), 0), 0);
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
