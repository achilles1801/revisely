// Memorization, version B (MEM-20; Majd's pick of the week bars, Dec 5 2026: "the weeks should be swipable and subsequently updating
// some section that acc gives some more detail ... less words that are able to provide the same meaning"): the weeks of memorizing as
// pages, this week first. This week is always a page; an earlier week is one when anything was memorized or worked on in it; a run of
// weeks with nothing between two is one page, a break. Pure: the items are the account's memorization items, the sessions its
// memorizing sessions (MEM-19).

import { suraOf, type AyahKey } from '../ayahKeys';
import { ayahsOfItem, memorizedItemShare, type MemorizationItemLike } from '../memorizedAyahs';
import { weekBack, weeksBack } from '../weekPanel';

export interface WeekDay {
  day: string;
  /** What was marked memorized that day, in mushaf order. */
  ayahs: AyahKey[];
  /** Those ayahs in pages, each by its share (MEM-2). */
  share: number;
  /** A memorizing session that day (MEM-19). */
  worked: boolean;
}

export type WeekPage =
  /** `back`: weeks back from this one (0: this week). */
  | { kind: 'week'; back: number; days: WeekDay[]; ayahs: number; share: number; surahs: number[]; marked: number }
  /** Weeks with nothing: the first one's Sunday, the last one's Saturday, how many weeks, and the days between. */
  | { kind: 'break'; first: string; last: string; weeks: number; days: number };

export interface WeekItem extends MemorizationItemLike {
  day: string;
}

/** The pages, this week first. */
export function memorizingWeeks(items: readonly WeekItem[], today: string, sessions: readonly { day: string }[] = []): WeekPage[] {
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
  const earliest = [...byDay.keys()].sort()[0];
  const most = earliest ? weeksBack(earliest, today) : 0;
  const pages: WeekPage[] = [];
  let gap = null as Extract<WeekPage, { kind: 'break' }> | null;
  for (let back = 0; back <= most; back++) {
    const dates = weekBack(today, back);
    const days = dates.map((day): WeekDay => {
      const d = byDay.get(day);
      return { day, ayahs: d ? [...d.ayahs].sort((a, b) => a - b) : [], share: d?.share ?? 0, worked: d?.worked ?? false };
    });
    const any = days.some((d) => d.ayahs.length > 0 || d.worked);
    if (back > 0 && !any) {
      // Further back, so its first day is the break's first.
      const was: Extract<WeekPage, { kind: 'break' }> | null = gap;
      gap = was ? { ...was, first: dates[0], weeks: was.weeks + 1, days: was.days + 7 } : { kind: 'break', first: dates[0], last: dates[6], weeks: 1, days: 7 };
      continue;
    }
    if (gap) pages.push(gap);
    gap = null;
    const surahs: number[] = [];
    for (const d of days) for (const a of d.ayahs) if (!surahs.includes(suraOf(a))) surahs.push(suraOf(a));
    pages.push({
      kind: 'week',
      back,
      days,
      ayahs: days.reduce((n, d) => n + d.ayahs.length, 0),
      share: days.reduce((n, d) => n + d.share, 0),
      surahs,
      marked: days.filter((d) => d.ayahs.length > 0).length,
    });
  }
  return pages;
}

/**
 * A week's bars count ayahs; a week with a page or more on one day counts pages, to a tenth, so a bar of a whole juz isn't "500".
 */
export function weekUnit(days: readonly WeekDay[]): 'ayahs' | 'pages' {
  return days.some((d) => d.share >= 1) ? 'pages' : 'ayahs';
}

/** A day's bar in the week's unit. */
export function dayValue(d: WeekDay, unit: 'ayahs' | 'pages'): number {
  return unit === 'pages' ? Math.round(d.share * 10) / 10 : d.ayahs.length;
}
