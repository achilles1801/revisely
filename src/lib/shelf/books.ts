// Coverage's shelf (ACT-60; Revisely Dev; Majd, Dec 1 2026, of the sun: "it's so hard to understand what i'm looking at and what each
// thing is telling me"; their pick: "A: your juz as books on a shelf"; ~/Documents/revisely-today-mocks/meaning-dec1, revised-a.html).
// A book for each juz they have, and on it how long since it was revised. Pure: what each book is and what the page says of them, in
// facts. Every day it says is Last revised's (ACT-30), so the two never disagree.

import { getJuzForPage, getPagesForJuz, getPagesForSurah } from '../quranData';
import { lastRevisedRows, pageRecency, type LastRevisedInput, type LastRevisedRow, type PageRecency } from '../lastRevised';

/** So many of the memorized pages not revised yet, and the page is about the first time round. */
export const FIRST_ROUND_FROM = 0.2;
/** "Revise these first tomorrow" for this many days' worth of late pages, or pages, whichever is more: past that it is another day. */
export const MOST_FIRST_DAYS = 2;
export const MOST_FIRST_PAGES = 20;

export interface ShelfInput extends LastRevisedInput {
  /** The days the plan takes to go round (lib/gapsCycle); null with no plan: nothing is late. */
  cycleDays: number | null;
  /** The day the plan brings each page it holds round next. */
  comesRound?: ReadonlyMap<number, string>;
}

/** A juz or a surah there is something memorized of. */
export interface Part {
  of: 'juz' | 'surah';
  number: number;
  /** Its memorized pages, and how many it has in all. */
  pages: number;
  total: number;
  /** The juz those pages are in. */
  juz: readonly number[];
  /** The one that has waited longest, which dates it (ACT-30). */
  oldest: PageRecency;
  /** Its pages never revised, and those that have waited longer than the plan takes to go round. */
  fresh: number;
  late: number;
  /** When the pages that date it come round; null when the plan doesn't hold them. */
  next: string | null;
}

/** A book: a juz, with its light, 1 the day it was revised and 0 when it has waited as long as the plan takes. */
export interface Book extends Part {
  of: 'juz';
  light: number;
}

export interface Shelf {
  books: Book[];
  /** The late pages, in the mushaf's order. */
  late: number[];
  /** The memorized pages, those never revised among them, and the last day one of those comes round. */
  pages: number;
  fresh: number;
  freshUntil: string | null;
  plan: boolean;
  /** The surahs there is something of, by number. */
  surahs: ReadonlyMap<number, Part>;
}

const earliest = (days: readonly (string | undefined)[]): string | null => days.reduce<string | null>((a, d) => (d != null && (a == null || d < a) ? d : a), null);
const latest = (days: readonly (string | undefined)[]): string | null => days.reduce<string | null>((a, d) => (d != null && (a == null || d > a) ? d : a), null);

export const isLate = (p: Pick<PageRecency, 'wait'>, cycleDays: number | null): boolean => cycleDays != null && p.wait > cycleDays;

function partOf<K extends Part['of']>(of: K, row: LastRevisedRow, total: number, input: ShelfInput): Part & { of: K } {
  return {
    of,
    number: row.number,
    pages: row.total,
    total,
    juz: [...new Set(row.pages.map((p) => getJuzForPage(p.page)))].sort((a, b) => a - b),
    oldest: row.oldest,
    fresh: row.pages.filter((p) => p.state !== 'dated').length,
    late: row.pages.filter((p) => isLate(p, input.cycleDays)).length,
    next: earliest(row.pages.filter((p) => p.wait === row.oldest.wait).map((p) => input.comesRound?.get(p.page))),
  };
}

export function shelfOf(input: ShelfInput): Shelf {
  const memorized = [...new Set(input.memorized)].filter((p) => p >= 1 && p <= 604).sort((a, b) => a - b);
  const asked = { ...input, memorized };
  // Each page's recency worked out once, for the pages and both views: it was three times (Activity's first visit, TAB-7).
  const recency = new Map<number, PageRecency>();
  const pages = memorized.map((p) => {
    const r = pageRecency(p, input);
    recency.set(p, r);
    return r;
  });
  const juz = lastRevisedRows('juz', asked, { sort: 'mushaf', recency });
  const surahs = lastRevisedRows('surah', asked, { sort: 'mushaf', recency });
  // With no plan, against the longest wait there is.
  const days = Math.max(1, input.cycleDays ?? Math.max(0, ...pages.filter((p) => p.state === 'dated').map((p) => p.wait)));
  const fresh = pages.filter((p) => p.state !== 'dated');
  return {
    books: juz.map((row) => ({
      ...partOf('juz', row, getPagesForJuz(row.number).length, input),
      light: 1 - Math.min(1, row.oldest.wait / days),
    })),
    late: pages.filter((p) => isLate(p, input.cycleDays)).map((p) => p.page),
    pages: pages.length,
    fresh: fresh.length,
    freshUntil: latest(fresh.map((p) => input.comesRound?.get(p.page))),
    plan: input.cycleDays != null,
    surahs: new Map(surahs.map((row) => [row.number, partOf('surah', row, getPagesForSurah(row.number).length, input)])),
  };
}

/** By what dates each, the longest wait first; equals keep the mushaf's order. */
const byWait = (wait: (p: Part) => number) => (a: Part, b: Part) => {
  const x = wait(a);
  const y = wait(b);
  return x === y ? a.number - b.number : y > x ? 1 : -1;
};
/** Never revised waits longest. One not revised yet hasn't waited by a date, so it comes last where nothing is late. */
const longestWait = byWait((p) => (p.oldest.state === 'dated' ? p.oldest.wait : p.oldest.state === 'never' ? Infinity : -1));

/** The late books, the longest wait first. */
export const lateBooks = (shelf: Pick<Shelf, 'books'>): Book[] =>
  shelf.books.filter((b) => b.late > 0).sort(byWait((p) => (p.oldest.state === 'never' ? Infinity : p.oldest.wait)));

export type ShelfSays =
  | { kind: 'empty' }
  | { kind: 'late'; books: Book[] }
  /** The first time round: over a fifth of the pages isn't revised yet. */
  | { kind: 'first'; done: number; of: number; until: string | null }
  /** One book, and it isn't late: it is all there is to say. */
  | { kind: 'one'; plan: boolean; book: Book }
  /** Nothing is late, or with no plan nobody can say what is. */
  | { kind: 'onTime'; plan: boolean; longest: Book };

export function shelfSays(shelf: Shelf): ShelfSays {
  if (shelf.books.length === 0) return { kind: 'empty' };
  const late = lateBooks(shelf);
  if (late.length > 0) return { kind: 'late', books: late };
  if (shelf.fresh > shelf.pages * FIRST_ROUND_FROM) return { kind: 'first', done: shelf.pages - shelf.fresh, of: shelf.pages, until: shelf.freshUntil };
  if (shelf.books.length === 1) return { kind: 'one', plan: shelf.plan, book: shelf.books[0] };
  return { kind: 'onTime', plan: shelf.plan, longest: [...shelf.books].sort(longestWait)[0] };
}

/** The one action under it: the late pages first tomorrow (ACT-24) while they are few, or today's pages when over half is late. */
export function shelfAction(shelf: Shelf, { perDay, todayLeft }: { perDay: number; todayLeft: boolean }): { kind: 'first'; pages: number[] } | { kind: 'today' } | null {
  if (shelf.late.length === 0) return null;
  if (shelf.late.length <= Math.max(MOST_FIRST_DAYS * perDay, MOST_FIRST_PAGES)) return { kind: 'first', pages: shelf.late };
  return todayLeft && shelf.late.length > shelf.pages / 2 ? { kind: 'today' } : null;
}

/** The surahs of a juz there is something of, in the mushaf's order. */
export const surahsIn = (shelf: Pick<Shelf, 'surahs'>, juz: number): Part[] => [...shelf.surahs.values()].filter((s) => s.juz.includes(juz));

/** What is picked: a book, or a surah (its own name and days, and every book it is in). */
export type Picked = { of: 'juz' | 'surah'; number: number; from?: number };

/** What is picked, if it is still there (a page can be taken off the memorized ones while the page is open). */
export const pickedPart = (shelf: Shelf, picked: Picked | null): Part | null =>
  picked == null ? null : (picked.of === 'juz' ? shelf.books.find((b) => b.number === picked.number) : shelf.surahs.get(picked.number)) ?? null;
