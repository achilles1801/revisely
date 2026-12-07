// Memorization as one line of time (Revisely Dev, behind the Memorization page's picker): every day from the first one with
// memorizing to today is a stop on a line that slides under a fixed bead. A day with something memorized is a hill, as high as
// its share of a page; a day with only a session (MEM-19) is a mark on the ground; five or more days in a row with nothing are
// one short dashed stop, so a break is one move of the finger, not fourteen. Pure: the places along the line are plain numbers,
// read on the UI thread by the bead (MemorizationScrub).

import { ayahCount, suraOf, type AyahKey } from '../ayahKeys';
import { ayahsOfItem, memorizedItemShare, type MemorizationItemLike } from '../memorizedAyahs';
import { nextIsoDay } from '../streak';

/** A day's width along the line, and a folded break's (points). */
export const SLOT = 44;
export const FOLD = 110;
/** Days in a row with nothing, from which they fold into one stop. */
export const FOLD_FROM = 5;
/** The lowest a hill with anything memorized stands, of the full height: one ayah still shows. */
export const LEAST_HILL = 0.14;
/** A full hill is never less than this much of a page, so two ayahs don't tower when that is all there is. */
const LEAST_FULL = 0.6;

export interface ScrubItem extends MemorizationItemLike {
  day: string;
}

export type ScrubStop =
  | {
      kind: 'day';
      day: string;
      /** What was marked memorized that day, in mushaf order. */
      ayahs: AyahKey[];
      /** Those ayahs in pages, each by its share (MEM-2). */
      share: number;
      /** A memorizing session that day (MEM-19). */
      worked: boolean;
      /** Surahs whose last ayah to be memorized was marked that day. */
      finished: number[];
      /** Its hill, 0 to 1 of the full height. */
      height: number;
      x: number;
      w: number;
    }
  /** Days with nothing: the first and the last, and how many. */
  | { kind: 'gap'; first: string; last: string; days: number; height: 0; x: number; w: number };

export interface ScrubLine {
  stops: ScrubStop[];
  /** Where each stop starts along the line, each one's width and hill: the bead's own copy (plain numbers). */
  starts: number[];
  widths: number[];
  heights: number[];
  /** The line's length. */
  total: number;
  /** The months on the line, oldest first, each with the last stop in it. */
  months: { key: string; stop: number }[];
}

const median = (sorted: readonly number[]) => (sorted.length === 0 ? 0 : sorted[Math.floor((sorted.length - 1) / 2)]);

/**
 * The line, oldest first, ending on today. `memorized`: every ayah memorized now, to say which surahs are whole; without it,
 * the items' own ayahs.
 */
export function scrubLine(
  items: readonly ScrubItem[],
  today: string,
  sessions: readonly { day: string }[] = [],
  memorized?: Iterable<AyahKey>,
): ScrubLine {
  const byDay = new Map<string, { ayahs: Set<AyahKey>; share: number; worked: boolean }>();
  const dayOf = (day: string) => {
    let d = byDay.get(day);
    if (!d) byDay.set(day, (d = { ayahs: new Set(), share: 0, worked: false }));
    return d;
  };
  /** The latest day each surah had an ayah marked. */
  const latest = new Map<number, string>();
  const marked = new Set<AyahKey>();
  for (const item of items) {
    if (item.day > today) continue;
    const ayahs = ayahsOfItem(item);
    if (ayahs.length === 0) continue;
    const d = dayOf(item.day);
    for (const a of ayahs) {
      d.ayahs.add(a);
      marked.add(a);
      const s = suraOf(a);
      if ((latest.get(s) ?? '') < item.day) latest.set(s, item.day);
    }
    d.share += memorizedItemShare(item);
  }
  for (const s of sessions) if (s.day <= today) dayOf(s.day).worked = true;

  // A surah is finished the latest day one of its ayahs was marked, once all of it is memorized.
  const whole = new Map<number, number>();
  for (const a of memorized ?? marked) whole.set(suraOf(a), (whole.get(suraOf(a)) ?? 0) + 1);
  const finishedOn = new Map<string, number[]>();
  for (const [sura, day] of latest) {
    if ((whole.get(sura) ?? 0) < ayahCount(sura) || ayahCount(sura) === 0) continue;
    finishedOn.set(day, [...(finishedOn.get(day) ?? []), sura].sort((a, b) => a - b));
  }

  // A full hill: the most memorized in a day, but never more than one and a half times a usual day, so one day of a whole juz
  // (or an account's first entry of everything it had memorized) doesn't flatten every other day. At three times, a usual day
  // of a page stood a third of the height on a Pro Max, with most of the stage empty above it (E2E run 47705639269).
  const shares = [...byDay.values()].map((d) => d.share).filter((s) => s > 0).sort((a, b) => a - b);
  const most = shares.length > 0 ? shares[shares.length - 1] : 0;
  const full = Math.max(LEAST_FULL, Math.min(most, 1.5 * median(shares)));

  const first = [...byDay.keys()].sort()[0] ?? today;
  const stops: ScrubStop[] = [];
  let off: string[] = [];
  const flush = () => {
    if (off.length >= FOLD_FROM) stops.push({ kind: 'gap', first: off[0], last: off[off.length - 1], days: off.length, height: 0, x: 0, w: FOLD });
    else for (const day of off) stops.push({ kind: 'day', day, ayahs: [], share: 0, worked: false, finished: [], height: 0, x: 0, w: SLOT });
    off = [];
  };
  for (let day = first; day <= today; day = nextIsoDay(day)) {
    const d = byDay.get(day);
    // Today is always a stop of its own: the line ends on it.
    if (!d && day !== today) {
      off.push(day);
      continue;
    }
    flush();
    const share = d?.share ?? 0;
    const ayahs = d ? [...d.ayahs].sort((a, b) => a - b) : [];
    stops.push({
      kind: 'day',
      day,
      ayahs,
      share,
      worked: d?.worked ?? false,
      finished: finishedOn.get(day) ?? [],
      height: ayahs.length > 0 ? Math.max(LEAST_HILL, Math.min(1, share / full)) : 0,
      x: 0,
      w: SLOT,
    });
  }

  let x = 0;
  const months: { key: string; stop: number }[] = [];
  stops.forEach((s, i) => {
    s.x = x;
    x += s.w;
    const key = (s.kind === 'gap' ? s.last : s.day).slice(0, 7);
    const m = months[months.length - 1];
    if (m && m.key === key) m.stop = i;
    else months.push({ key, stop: i });
  });
  return { stops, starts: stops.map((s) => s.x), widths: stops.map((s) => s.w), heights: stops.map((s) => s.height), total: x, months };
}

/** The middle of a stop: where the line rests with it under the bead. */
export const stopCentre = (s: Pick<ScrubStop, 'x' | 'w'>) => s.x + s.w / 2;

/** The stop at a place along the line (the first before the line, the last past it). */
export function stopAt(x: number, starts: readonly number[]): number {
  'worklet';
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** How high the line stands at a place along it, 0 to 1: each hill a smooth bell over its day. */
export function hillAt(x: number, starts: readonly number[], widths: readonly number[], heights: readonly number[]): number {
  'worklet';
  if (starts.length === 0) return 0;
  const i = stopAt(x, starts);
  const u = (x - starts[i]) / widths[i];
  if (u <= 0 || u >= 1 || heights[i] === 0) return 0;
  return heights[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * u));
}

/** Where a let-go line comes to rest: the stop under where its speed would carry it (points a second), never past either end. */
export function restingStop(x: number, velocity: number, starts: readonly number[], total: number): number {
  'worklet';
  const carried = Math.min(total - 1, Math.max(0, x + velocity * 0.22));
  return stopAt(carried, starts);
}

/** A hill's outline for drawing, from its left foot to its right: "x y" points along the bell. */
export function hillPoints(x0: number, w: number, top: number, base: number, steps = 16): string {
  let d = '';
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    d += `${k ? 'L' : 'M'}${(x0 + w * u).toFixed(1)} ${(base - top * (0.5 - 0.5 * Math.cos(2 * Math.PI * u))).toFixed(1)}`;
  }
  return d;
}
