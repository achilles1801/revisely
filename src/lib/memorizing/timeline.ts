// Memorization's timeline (MEM-14): what was memorized day by day, newest first, as one line. Stretches of a surah hold their
// days; a break between two is said once, with its dates and length. A day worked on with nothing marked (MEM-19) is a day of its
// stretch too. Pure: the items are the account's memorization items, the sessions its memorizing sessions.

import { suraOf, type AyahKey } from '../ayahKeys';
import { ayahsOfItem, memorizedItemShare, shareTenths, type MemorizationItemLike } from '../memorizedAyahs';
import { between } from '../../i18n/between';
import { describePassage, surahName } from '../passages';
import { nextIsoDay, previousIsoDay } from '../streak';

export interface TimelineItem extends MemorizationItemLike {
  day: string;
}

/** A memorizing session, as far as the timeline needs it. */
export interface TimelineSession {
  id: string;
  day: string;
  pages: readonly number[];
}

/** A day inside a stretch: something marked, worked on with nothing marked, a day off, or the one other empty day a stretch may hold. */
export interface TimelineDay {
  day: string;
  state: 'marked' | 'worked' | 'off' | 'empty';
  /** A day marked: its ayahs, and their pages by each one's share (MEM-2), so each day says how much (Majd, Dec 5 2026: "id wanna know
   * how much i memorized in those days ie i did 4 ayahs yesterday and today i did 1 ayah so far"). */
  ayahs?: number;
  share?: number;
}

export type TimelineBlock =
  /** `last`: the day they last marked anything; null when they have only ever worked on it. */
  | { kind: 'today'; key: string; last: string | null }
  | { kind: 'break'; key: string; first: string; last: string; days: number }
  /** `label`: null when nothing says where (a session with no page held a minute). `worked`, `off`: its days worked on, and its days off. */
  | { kind: 'stretch'; key: string; first: string; last: string; days: TimelineDay[]; label: string | null; pages: number; worked: number; off: number };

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

/** A day with something marked (`ayahs`), or worked on (none; `pages` where). */
interface Active {
  day: string;
  ayahs: AyahKey[];
  share: number;
  pages: number[];
}

/** The days with something memorized, or worked on, oldest first; two items of one day are one day, and a mark is what shows. */
function activeDays(items: readonly TimelineItem[], sessions: readonly TimelineSession[], today: string): Active[] {
  const byDay = new Map<string, Active>();
  for (const item of items) {
    const ayahs = ayahsOfItem(item);
    if (ayahs.length === 0 || item.day > today) continue;
    const had = byDay.get(item.day);
    byDay.set(item.day, {
      day: item.day,
      ayahs: had ? [...new Set([...had.ayahs, ...ayahs])].sort((a, b) => a - b) : ayahs,
      share: (had?.share ?? 0) + memorizedItemShare(item),
      pages: [],
    });
  }
  for (const s of sessions) {
    if (s.day > today) continue;
    const had = byDay.get(s.day);
    if (!had) byDay.set(s.day, { day: s.day, ayahs: [], share: 0, pages: [...s.pages] });
    else if (had.ayahs.length === 0) had.pages = [...had.pages, ...s.pages];
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

/**
 * The timeline, newest month first. A stretch is days in a row in one surah (the surah the day began in), in one month; one empty
 * day between two days of the same surah stays inside it, unmarked. A day worked on belongs to the stretch after it (they were on
 * their way to it), or before it with none. Any other run of empty days is a break, in the newest month it reaches, whole: its
 * dates aren't cut at a month's edge. A month that is all break has no heading of its own. Days off (`isOff`, MEM-18) stay in their
 * stretch however many they are, and a break neither begins nor ends on one.
 */
export function timelineMonths(
  items: readonly TimelineItem[],
  today: string,
  sessions: readonly TimelineSession[] = [],
  isOff: (day: string) => boolean = () => false,
): TimelineMonth[] {
  const active = activeDays(items, sessions, today);
  if (active.length === 0) return [];
  const months = new Map<string, TimelineMonth>();
  const monthOf = (day: string) => {
    const month = day.slice(0, 7);
    let m = months.get(month);
    if (!m) months.set(month, (m = { month, pages: 0, blocks: [] }));
    return m;
  };
  const addBreak = (from: string, to: string) => {
    let first = from;
    let last = to;
    while (first <= last && isOff(first)) first = nextIsoDay(first);
    while (last >= first && isOff(last)) last = previousIsoDay(last);
    if (first <= last) monthOf(last).blocks.push({ kind: 'break', key: `break-${first}`, first, last, days: daysBetween(first, last) + 1 });
  };
  /** The days with nothing between two, those off aside. */
  const missedBetween = (from: string, to: string) => {
    let n = 0;
    for (let day = nextIsoDay(from); day < to && n < 2; day = nextIsoDay(day)) if (!isOff(day)) n += 1;
    return n;
  };

  const newest = active[active.length - 1];
  if (newest.day !== today) {
    const marked = active.filter((d) => d.ayahs.length > 0);
    monthOf(today).blocks.push({ kind: 'today', key: 'today', last: marked[marked.length - 1]?.day ?? null });
    if (daysBetween(newest.day, today) > 1) addBreak(nextIsoDay(newest.day), previousIsoDay(today));
  }
  const surahOf = (d: Active) => (d.ayahs.length > 0 ? suraOf(d.ayahs[0]) : null);
  let i = active.length - 1;
  while (i >= 0) {
    const run: Active[] = [active[i]];
    let surah = surahOf(active[i]);
    const month = active[i].day.slice(0, 7);
    let j = i - 1;
    while (j >= 0 && missedBetween(active[j].day, run[0].day) < 2 && active[j].day.slice(0, 7) === month) {
      const of = surahOf(active[j]);
      if (of != null && surah != null && of !== surah) break;
      surah ??= of;
      run.unshift(active[j]);
      j--;
    }
    const days: TimelineDay[] = [];
    const held = new Map(run.map((d) => [d.day, d]));
    for (let day = run[0].day; day <= run[run.length - 1].day; day = nextIsoDay(day)) {
      const d = held.get(day);
      days.push(d ? (d.ayahs.length > 0 ? { day, state: 'marked', ayahs: d.ayahs.length, share: d.share } : { day, state: 'worked' }) : { day, state: isOff(day) ? 'off' : 'empty' });
    }
    const pages = run.reduce((n, d) => n + d.share, 0);
    const ayahs = new Set(run.flatMap((d) => d.ayahs));
    const on = [...new Set(run.flatMap((d) => d.pages))].sort((a, b) => a - b);
    const m = monthOf(run[0].day);
    m.blocks.push({
      kind: 'stretch',
      key: `stretch-${run[0].day}`,
      first: run[0].day,
      last: run[run.length - 1].day,
      days,
      // By its surahs, not where on the page (Majd, Dec 5 2026: "the 1st page start and 1st page end isnt rly telling me anything").
      label: ayahs.size > 0 ? [...new Set([...ayahs].map(suraOf))].sort((a, b) => a - b).map((s) => surahName(s)).join(between()) : on.length > 0 ? describePassage(on) : null,
      pages: shareTenths(pages),
      worked: days.filter((d) => d.state === 'worked').length,
      off: days.filter((d) => d.state === 'off').length,
    });
    m.pages += pages;
    if (j >= 0 && daysBetween(active[j].day, run[0].day) > 1) addBreak(nextIsoDay(active[j].day), previousIsoDay(run[0].day));
    i = j;
  }
  return [...months.values()].map((m) => ({ ...m, pages: shareTenths(m.pages) })).sort((a, b) => (a.month < b.month ? 1 : -1));
}

/** How many months to show first: this month, and on to the first with a stretch, so the line never opens on a break alone. */
export function monthsAtFirst(months: readonly TimelineMonth[]): number {
  const n = months.findIndex((m) => m.blocks.some((b) => b.kind === 'stretch'));
  return n < 0 ? months.length : n + 1;
}

/** The first day on the line: the oldest stretch's. */
export function firstDayOf(months: readonly TimelineMonth[]): string {
  const days = months.flatMap((m) => m.blocks.flatMap((b) => (b.kind === 'stretch' ? [b.first] : [])));
  return days.sort()[0] ?? '';
}
