// The time tab's drawing (ACT-59, Revisely Dev): a petal a part, as long as it takes, turned under a mark as Coverage's sun is. It is laid
// out as that sun's cuts are (lib/sunCut CutLayout), so the one control moves both (components/activity/useSunMover) and they feel
// the same. Every petal is as wide as the next: which one is under the thumb never depends on how long it takes.

import type { Cell, CutLayout, CutUnit, SunCut } from '../sunCut';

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
const WIDEST = 24 / 360;

export interface TimeLayout {
  layout: CutLayout;
  /** Each petal's length, 0 to 1: the longest there is, and no petal of a time so short that it can't be seen. */
  lengths: number[];
}

/** Their petals round the circle from 12 o'clock, in the order given; few of them keep together rather than be spread thin. */
export function timeLayout(cut: TimeCut, of: readonly Timed[]): TimeLayout {
  const each = of.length > 0 ? Math.min(1 / of.length, WIDEST) : 0;
  const gap = Math.min(GAP, each * 0.3);
  const longest = Math.max(0, ...of.map((o) => o.minutes));
  const units: CutUnit[] = of.map((o, i) => {
    const arc = { from: i * each + gap / 2, to: (i + 1) * each - gap / 2 };
    const cell: Cell = { page: 0, unit: o.n, share: 1, arc };
    return { unit: o.n, cells: [cell], arc, late: false };
  });
  // What a tap finds: each petal and the gap after it; the empty ground past the last is nobody's.
  const cells: Cell[] = units.map((u, i) => ({ ...u.cells[0], arc: { from: i * each, to: (i + 1) * each } }));
  if (of.length > 0 && of.length * each < 1 - 1e-9) cells.push({ page: 0, unit: -1, share: 1, arc: { from: of.length * each, to: 1 } });
  return {
    layout: { cut: MOVES_AS[cut], cells, runs: [], slices: [], units, arcs: [], per: each },
    lengths: of.map((o) => (o.minutes <= 0 || longest <= 0 ? 0 : Math.max(0.08, o.minutes / longest))),
  };
}

const at = (c: number, r: number, turn: number): string => {
  const a = turn * 2 * Math.PI;
  return `${(c + r * Math.sin(a)).toFixed(2)} ${(c - r * Math.cos(a)).toFixed(2)}`;
};

/** One petal's outline, from `r0` as far out as its length of the way to `r1`; nothing for none. */
export function petalPath(c: number, r0: number, r1: number, arc: { from: number; to: number }, length: number): string {
  if (length <= 0 || arc.to <= arc.from) return '';
  const r = r0 + (r1 - r0) * Math.min(1, length);
  const big = arc.to - arc.from > 0.5 ? 1 : 0;
  return `M${at(c, r0, arc.from)}L${at(c, r, arc.from)}A${r.toFixed(2)} ${r.toFixed(2)} 0 ${big} 1 ${at(c, r, arc.to)}L${at(c, r0, arc.to)}A${r0.toFixed(2)} ${r0.toFixed(2)} 0 ${big} 0 ${at(c, r0, arc.from)}Z`;
}
