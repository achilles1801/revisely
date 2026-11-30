// The rings (ACT-51, Revisely Dev): a ring a day round a clock, as long as its minutes; today the outside one. A day with none is
// a groove, one logged by hand (no minutes) a dot where its ring would begin. One kind at a time, so what is drawn is what the figure
// over it says. Pure: ringsDrawing gives paths; components/activity/RingsArt draws them. A clock is never mirrored, in Arabic either.

import { did, type DayTime, type TimeKind } from './times';

/** The rings' outer and inner edge, the clock's ticks, as shares of the box's side. */
export const RING_OUTER = 0.378;
export const RING_INNER = 0.16;
export const CLOCK = 0.405;
/** With few days the rings stay as thin as this many would be. */
export const FEWEST_SLOTS = 14;
/** Once round is an hour until this share of the days are longer; then two, and so on. */
export const LONGER = 0.2;

const TAU = 2 * Math.PI;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** How many hours once round is. */
export function faceHours(minutes: readonly number[]): number {
  const some = minutes.filter((m) => m > 0);
  let h = 1;
  while (some.length > 0 && some.filter((m) => m > 60 * h).length > LONGER * some.length) h++;
  return h;
}

/** An arc from 12 o'clock, clockwise, `to` of the way round (0 to 1). */
export function arcPath(c: number, r: number, to: number, from = 0): string {
  const at = (t: number) => `${r2(c + r * Math.sin(TAU * t))} ${r2(c - r * Math.cos(TAU * t))}`;
  // A whole circle has the same start and end, which draws nothing: as near to one as can be told from it.
  const end = Math.min(to, from + 0.9995);
  if (end <= from) return '';
  return `M${at(from)}A${r2(r)} ${r2(r)} 0 ${end - from > 0.5 ? 1 : 0} 1 ${at(end)}`;
}

export interface Ring {
  day: string;
  /** Its middle. */
  r: number;
  /** How much of the way round; 0 for a day with no minutes. */
  turn: number;
  /** It had some, with no minutes kept. */
  dot: boolean;
}

export interface RingsDrawing {
  size: number;
  hours: number;
  /** Today's first. */
  rings: Ring[];
  width: number;
  /** Every ring as one path (drawn once), and the dots. */
  path: string;
  dots: string;
  /** The middle's radius. */
  inner: number;
}

export function ringsDrawing(days: readonly DayTime[], kind: TimeKind, size: number): RingsDrawing {
  const c = size / 2;
  const [inner, outer] = [size * RING_INNER, size * RING_OUTER];
  const slot = (outer - inner) / Math.max(FEWEST_SLOTS, days.length);
  const hours = faceHours(days.map((d) => d[kind].minutes));
  const rings = days.map((d, k): Ring => ({
    day: d.day,
    r: outer - slot * (k + 0.5),
    turn: Math.min(1, d[kind].minutes / (60 * hours)),
    dot: d[kind].minutes === 0 && did(d, kind),
  }));
  return {
    size,
    hours,
    rings,
    // Thin ones meet, so days in a row are one colour and a groove is a day missed; wide ones are told apart.
    width: r2(slot < 2 ? slot * 1.12 : Math.min(9, slot * (slot < 5 ? 0.86 : 0.8))),
    path: rings.map((g) => arcPath(c, g.r, g.turn)).join(''),
    dots: rings.filter((g) => g.dot).map((g) => `M${r2(c)} ${r2(c - g.r)}h0.01`).join(''),
    inner,
  };
}

/** A clock's ticks: the minutes, and every fifth. */
export function clockTicks(size: number): { minutes: string; fives: string } {
  const c = size / 2;
  const out = { minutes: '', fives: '' };
  for (let m = 0; m < 60; m++) {
    const five = m % 5 === 0;
    const [a, b] = [size * CLOCK - (five ? 8 : 4), size * CLOCK];
    const [s, k] = [Math.sin((TAU * m) / 60), Math.cos((TAU * m) / 60)];
    out[five ? 'fives' : 'minutes'] += `M${r2(c + a * s)} ${r2(c - a * k)}L${r2(c + b * s)} ${r2(c - b * k)}`;
  }
  return out;
}

/** The four quarters' minutes on a face of `hours`: 15, 30, 45, 60 for one. */
export const quarters = (hours: number): readonly number[] => [15, 30, 45, 60].map((m) => m * hours);

/** The day a drag has come to: one for every STEP points towards the past, from `from`. */
export const DRAG_STEP = 4;
export function draggedTo(from: number, dx: number, n: number): number {
  return Math.max(0, Math.min(n - 1, Math.round(from + dx / DRAG_STEP)));
}
