// The time tab's drawing (ACT-59, Revisely Dev): a petal a part, as long as it takes, turned under a mark as Coverage's sun is. It is laid
// out as that sun's cuts are (lib/sunCut CutLayout), so the one control moves both (components/activity/useSunMover) and they feel
// the same. Every petal is as wide as the next: which one is under the thumb never depends on how long it takes.

import type { Cell, CutLayout, CutUnit, SunCut } from '../sunCut';
import { MARK_TURN } from '../sunMove';
import type { Arc } from '../sunView';

export type TimeCut = 'day' | 'juz' | 'surah';
export const TIME_CUTS: readonly TimeCut[] = ['day', 'juz', 'surah'];
/** How far the thumb goes for one, as Coverage's nearest cut has it: days are many, as pages are. */
export const MOVES_AS: Record<TimeCut, SunCut> = { day: 'page', juz: 'juz', surah: 'surah' };

/** One thing with a time: a part of the Qur'an, or a day. */
export interface Timed {
  /** The juz, the surah, or how many days ago. */
  n: number;
  /** Minutes; 0 for a day with none. */
  minutes: number;
}

/** Of the circle, between two petals; with few of them, each is no wider than this. */
const GAP = 0.0022;
export const WIDEST = 24 / 360;

export interface TimeLayout {
  layout: CutLayout;
  /** Each petal's length, 0 to 1: against the longest there is (a surah's by its root), and none too short to be seen. */
  lengths: number[];
}

/**
 * Days and juz are as long as their time. Surahs run from an hour to a minute, so that most were a ring of dots round a few spikes (seen
 * on a phone, Dec 1 2026): they are as long as its root, and each can be told from the next.
 */
const scaled = (cut: TimeCut, share: number): number => (cut === 'surah' ? Math.sqrt(share) : share);

/** A part of the circle as it is between 0 and 1: past the end it goes on from the start. */
export function wrapped({ from, to }: Arc): Arc[] {
  const lap = Math.floor(from);
  const [a, b] = [from - lap, to - lap];
  return b <= 1 + 1e-9 ? [{ from: a, to: Math.min(1, b) }] : [{ from: a, to: 1 }, { from: 0, to: b - 1 }];
}

/**
 * Their petals round the circle, in the order given. Days begin at the mark with today and go back from there, so a thumb to the right
 * pulls the past in, as on a calendar. Parts begin at 12 o'clock, as Coverage's do; few of them keep together, at the mark.
 */
export function timeLayout(cut: TimeCut, of: readonly Timed[]): TimeLayout {
  const n = of.length;
  const each = n > 0 ? Math.min(1 / n, WIDEST) : 0;
  const gap = Math.min(GAP, each * 0.3);
  const first = cut === 'day' ? MARK_TURN - each / 2 : n * each < 1 - 1e-9 ? MARK_TURN - (n * each) / 2 : 0;
  const longest = Math.max(0, ...of.map((o) => o.minutes));
  const units: CutUnit[] = of.map((o, i) => {
    const arc = { from: first + i * each + gap / 2, to: first + (i + 1) * each - gap / 2 };
    const cell: Cell = { page: 0, unit: o.n, share: 1, arc };
    return { unit: o.n, cells: [cell], arc, late: false };
  });
  // What a tap finds: each petal and the gap round it; the ground where there are none is nobody's.
  const cell = (unit: number, arc: Arc): Cell[] => wrapped(arc).map((a) => ({ page: 0, unit, share: 1, arc: a }));
  const cells = of.flatMap((o, i) => cell(o.n, { from: first + i * each, to: first + (i + 1) * each }));
  if (n > 0 && n * each < 1 - 1e-9) cells.push(...cell(-1, { from: first + n * each, to: first + 1 }));
  cells.sort((a, b) => a.arc.from - b.arc.from);
  return {
    layout: { cut: MOVES_AS[cut], cells, runs: [], slices: [], units, arcs: [], per: each },
    lengths: of.map((o) => (o.minutes <= 0 || longest <= 0 ? 0 : Math.max(0.08, scaled(cut, o.minutes / longest)))),
  };
}
