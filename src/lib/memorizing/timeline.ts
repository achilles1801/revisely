// Memorization's timeline (MEM-14): what was memorized day by day, newest first, as one line. Stretches of a surah hold their
// days; a break between two is said once, with its dates and length. Pure: the items are the account's memorization items.

import { suraOf, type AyahKey } from '../ayahKeys';
import { ayahsOfItem, memorizedItemShare, shareTenths, type MemorizationItemLike } from '../memorizedAyahs';
import { describeAyahs } from '../passages';
import { nextIsoDay, previousIsoDay } from '../streak';

export interface TimelineItem extends MemorizationItemLike {
  day: string;
}

/** A day inside a stretch: marked, or the one empty day a stretch may hold. */
export interface TimelineDay {
  day: string;
  marked: boolean;
}

export type TimelineBlock =
  | { kind: 'today'; key: string; last: string }
  | { kind: 'break'; key: string; first: string; last: string; days: number }
  | { kind: 'stretch'; key: string; first: string; last: string; days: TimelineDay[]; label: string; pages: number };

export interface TimelineMonth {
  /** 'YYYY-MM'. */
  month: string;
  /** Pages memorized in it, a part of a page by its share (MEM-2), to one decimal. */
  pages: number;
  /** Newest first. */
  blocks: TimelineBlock[];
}

/** Calendar days from one ISO day to another. */
export function daysBetween(first: string, last: string): number {
  return Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86_400_000);
}

interface Marked {
  day: string;
  ayahs: AyahKey[];
  share: number;
}

/** The days with something memorized, oldest first; two items of one day are one day. */
function markedDays(items: readonly TimelineItem[], today: string): Marked[] {
  const byDay = new Map<string, Marked>();
  for (const item of items) {
    const ayahs = ayahsOfItem(item);
    if (ayahs.length === 0 || item.day > today) continue;
    const had = byDay.get(item.day);
    byDay.set(item.day, {
      day: item.day,
      ayahs: had ? [...new Set([...had.ayahs, ...ayahs])].sort((a, b) => a - b) : ayahs,
      share: (had?.share ?? 0) + memorizedItemShare(item),
    });
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

/**
 * The timeline, newest month first. A stretch is days in a row in one surah (the surah the day began in), in one month; one empty
 * day between two days of the same surah stays inside it, unmarked. Any other run of empty days is a break, in the newest month it
 * reaches, whole: its dates aren't cut at a month's edge. A month that is all break has no heading of its own.
 */
export function timelineMonths(items: readonly TimelineItem[], today: string): TimelineMonth[] {
  const marked = markedDays(items, today);
  if (marked.length === 0) return [];
  const months = new Map<string, TimelineMonth>();
  const monthOf = (day: string) => {
    const month = day.slice(0, 7);
    let m = months.get(month);
    if (!m) months.set(month, (m = { month, pages: 0, blocks: [] }));
    return m;
  };
  const addBreak = (first: string, last: string) =>
    monthOf(last).blocks.push({ kind: 'break', key: `break-${first}`, first, last, days: daysBetween(first, last) + 1 });

  const newest = marked[marked.length - 1];
  if (newest.day !== today) {
    monthOf(today).blocks.push({ kind: 'today', key: 'today', last: newest.day });
    if (daysBetween(newest.day, today) > 1) addBreak(nextIsoDay(newest.day), previousIsoDay(today));
  }
  let i = marked.length - 1;
  while (i >= 0) {
    const run: Marked[] = [marked[i]];
    const surah = suraOf(marked[i].ayahs[0]);
    const month = marked[i].day.slice(0, 7);
    let j = i - 1;
    while (j >= 0 && daysBetween(marked[j].day, run[0].day) <= 2 && suraOf(marked[j].ayahs[0]) === surah && marked[j].day.slice(0, 7) === month) {
      run.unshift(marked[j]);
      j--;
    }
    const days: TimelineDay[] = [];
    const held = new Set(run.map((d) => d.day));
    for (let day = run[0].day; day <= run[run.length - 1].day; day = nextIsoDay(day)) days.push({ day, marked: held.has(day) });
    const pages = run.reduce((n, d) => n + d.share, 0);
    const m = monthOf(run[0].day);
    m.blocks.push({
      kind: 'stretch',
      key: `stretch-${run[0].day}`,
      first: run[0].day,
      last: run[run.length - 1].day,
      days,
      label: describeAyahs(new Set(run.flatMap((d) => d.ayahs)), { max: 2 }),
      pages: shareTenths(pages),
    });
    m.pages += pages;
    if (j >= 0 && daysBetween(marked[j].day, run[0].day) > 1) addBreak(nextIsoDay(marked[j].day), previousIsoDay(run[0].day));
    i = j;
  }
  return [...months.values()].map((m) => ({ ...m, pages: shareTenths(m.pages) })).sort((a, b) => (a.month < b.month ? 1 : -1));
}

/** How many months to show first: this month, and on to the first with a stretch, so the line never opens on a break alone. */
export function monthsAtFirst(months: readonly TimelineMonth[]): number {
  const n = months.findIndex((m) => m.blocks.some((b) => b.kind === 'stretch'));
  return n < 0 ? months.length : n + 1;
}
