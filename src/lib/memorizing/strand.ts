// Memorization, "Collect and seal" (MEM-21; Revisely Dev, one of Settings › Testing's Memorization pages): the days of memorizing as
// one line that ends at today. A day is a coin with its ayahs; a day worked on with nothing marked, a small ring; a day with nothing,
// a dot; a week or more with nothing between two days is one gap. A day joins the one before when both have something marked, and a
// day a surah was finished on carries it. Pure: the items are the account's memorization items, the sessions its memorizing sessions
// (MEM-19), `memorized` what is memorized now.

import { ayahCount, suraOf, type AyahKey } from '../ayahKeys';
import { ayahsOfItem, memorizedItemShare, type MemorizationItemLike } from '../memorizedAyahs';
import { nextIsoDay, previousIsoDay } from '../streak';

export interface StrandDay {
  kind: 'day';
  day: string;
  /** What was marked memorized that day, in mushaf order. */
  ayahs: AyahKey[];
  /** Those ayahs in pages, each by its share (MEM-2). */
  share: number;
  /** A memorizing session that day (MEM-19). */
  worked: boolean;
  /** The day before has something marked too: the two are joined in gold. */
  joined: boolean;
  /** The surahs whose last ayah still to memorize was marked that day. */
  finished: number[];
}

/** Days with nothing, `days` of them, from `first` to `last`. */
export interface StrandGap {
  kind: 'gap';
  first: string;
  last: string;
  days: number;
}

export type StrandCell = StrandDay | StrandGap;

export interface StrandItem extends MemorizationItemLike {
  day: string;
}

/** A run of days with nothing this long or longer is one gap. */
export const GAP_FROM_DAYS = 7;
/** The line always has this many days, today the last, however new the account. */
export const DAYS_AT_LEAST = 7;

function back(day: string, n: number): string {
  let d = day;
  for (let i = 0; i < n; i++) d = previousIsoDay(d);
  return d;
}

/** The line's cells, the earliest first, today the last. */
export function memorizingStrand(
  items: readonly StrandItem[],
  today: string,
  sessions: readonly { day: string }[] = [],
  memorized: ReadonlySet<AyahKey> = new Set(),
): StrandCell[] {
  const byDay = new Map<string, { ayahs: Set<AyahKey>; share: number; worked: boolean }>();
  const dayOf = (day: string) => {
    let d = byDay.get(day);
    if (!d) byDay.set(day, (d = { ayahs: new Set(), share: 0, worked: false }));
    return d;
  };
  const inItems = new Set<AyahKey>();
  for (const item of items) {
    if (item.day > today) continue;
    const ayahs = ayahsOfItem(item);
    if (ayahs.length === 0) continue;
    const d = dayOf(item.day);
    for (const a of ayahs) {
      d.ayahs.add(a);
      inItems.add(a);
    }
    d.share += memorizedItemShare(item);
  }
  for (const s of sessions) if (s.day <= today) dayOf(s.day).worked = true;

  // A surah is finished the day the items, with what was memorized outside any item, first hold all of it.
  const held = new Set<AyahKey>();
  for (const a of memorized) if (!inItems.has(a)) held.add(a);
  const whole = (s: number) => {
    for (let a = 1; a <= ayahCount(s); a++) if (!held.has(s * 1000 + a)) return false;
    return true;
  };
  const finishedOn = new Map<string, number[]>();
  for (const day of [...byDay.keys()].sort()) {
    const d = byDay.get(day)!;
    const touched = [...new Set([...d.ayahs].map(suraOf))].sort((a, b) => a - b);
    const open = touched.filter((s) => !whole(s));
    for (const a of d.ayahs) held.add(a);
    const done = open.filter(whole);
    if (done.length > 0) finishedOn.set(day, done);
  }

  const earliest = [...byDay.keys()].sort()[0];
  const floor = back(today, DAYS_AT_LEAST - 1);
  const first = earliest && earliest < floor ? earliest : floor;
  const cells: StrandCell[] = [];
  let empty: string[] = [];
  const flush = () => {
    if (empty.length >= GAP_FROM_DAYS) cells.push({ kind: 'gap', first: empty[0], last: empty[empty.length - 1], days: empty.length });
    else for (const day of empty) cells.push({ kind: 'day', day, ayahs: [], share: 0, worked: false, joined: false, finished: [] });
    empty = [];
  };
  let before = false;
  for (let day = first; day <= today; day = nextIsoDay(day)) {
    const d = byDay.get(day);
    const any = !!d && (d.ayahs.size > 0 || d.worked);
    // Today is always a day of its own, and so are the days of the line's first week.
    if (!any && day !== today && !(earliest == null || day < earliest)) {
      empty.push(day);
      before = false;
      continue;
    }
    flush();
    const marked = !!d && d.ayahs.size > 0;
    cells.push({
      kind: 'day',
      day,
      ayahs: d ? [...d.ayahs].sort((a, b) => a - b) : [],
      share: d?.share ?? 0,
      worked: d?.worked ?? false,
      joined: marked && before,
      finished: finishedOn.get(day) ?? [],
    });
    before = marked;
  }
  return cells;
}
