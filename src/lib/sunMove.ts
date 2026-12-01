// Moving round the sun (ACT-55, ACT-56; Majd, Nov 30 2026: "the dots r so small that it's basically impossible to easily click through
// and navigate through the different surahs"): a step is a fixed movement of the thumb, whatever a ray's width. Pure arithmetic, all
// of it fit for the UI thread. Numbers: BUILD.md's last section (~/Documents/revisely-today-mocks/gaps-nov30-4).

import type { CutUnit, SunCut } from './sunCut';

/** The unit `by` further round, past the end to the start. */
export function stepped(from: number, by: number, count: number): number {
  'worklet';
  return count === 0 ? -1 : (((from + by) % count) + count) % count;
}

// ── A: the arrows and the wheel ──────────────────────────────────────────

/** An arrow held: again after this long, then so many a second, then faster. */
export const HOLD_FROM_MS = 350;
export const HOLD_FAST_MS = 1500;
/** How long after `held` the next step comes. */
export function holdDelay(held: number): number {
  return held < HOLD_FROM_MS ? HOLD_FROM_MS - held : held < HOLD_FAST_MS ? 1000 / 6 : 1000 / 14;
}

/** A drag on the sun is a wheel: one unit for this much of the circle, whatever the rays under it. */
export const WHEEL_TURN: Record<SunCut, number> = { juz: 12 / 360, surah: 9 / 360, page: 6 / 360 };
/** Nearer the middle than this the finger turns it no faster. */
export const WHEEL_LEAST = 40;
/** It is a drag from here; before, a tap. */
export const DRAG_FROM = 8;

/** How far a finger has gone round the middle, in turns: clockwise is on (in Arabic, anticlockwise). */
export function wheelTurn(a: { x: number; y: number }, b: { x: number; y: number }, size: number, mirrored: boolean): number {
  'worklet';
  const c = size / 2;
  const [ax, ay, bx, by] = [a.x - c, a.y - c, b.x - c, b.y - c];
  const d = Math.atan2(ax * by - ay * bx, ax * bx + ay * by) / (2 * Math.PI);
  const far = Math.sqrt(bx * bx + by * by);
  return (mirrored ? -d : d) * Math.min(1, far / WHEEL_LEAST);
}

/** Whole units in what has been turned so far, and what is left of it. */
export function wheelUnits(turned: number, cut: SunCut): { by: number; left: number } {
  'worklet';
  // A rounding error never holds a unit back.
  const by = Math.trunc(turned / WHEEL_TURN[cut] + (turned > 0 ? 1e-9 : -1e-9));
  return { by, left: turned - by * WHEEL_TURN[cut] };
}

// ── B: the sun turns under a mark ────────────────────────────────────────

/** The mark is at 6 o'clock. */
export const MARK_TURN = 0.5;
/** A sideways drag this long is one unit. */
export const TURN_PT: Record<SunCut, number> = { juz: 36, surah: 24, page: 14 };
/** Let go: it comes to the nearest unit in this long; a flick runs on. */
export const SETTLE_MS = 180;
export const FLICK_MS = 500;
export const BRING_MS = 320;
export const HOME_MS = 350;
const FLICKS: Record<SunCut, { by: number; most: number }> = {
  juz: { by: 4, most: 8 },
  surah: { by: 10, most: 24 },
  page: { by: 30, most: 60 },
};
/** The speed that gives `by` units (pt a second). */
const FLICK_SPEED = 900;

/** How many units a flick runs on, by how fast it was let go. */
export function flickUnits(velocity: number, cut: SunCut): number {
  'worklet';
  const { by, most } = FLICKS[cut];
  const n = Math.round((velocity / FLICK_SPEED) * by);
  return Math.max(-most, Math.min(most, n));
}

/** Where each unit's middle is, in turns. */
export const middles = (units: readonly CutUnit[]): number[] => units.map((u) => (u.arc.from + u.arc.to) / 2);

/**
 * How far the sun is turned (in turns, on) with `pos` at the mark: a whole number is a unit's middle, between two it is between
 * their middles, so a thin unit and a wide one take the same thumb. Past the last unit it goes on round.
 */
export function turnedTo(pos: number, mids: readonly number[]): number {
  'worklet';
  const n = mids.length;
  if (n === 0) return 0;
  const i = Math.floor(pos);
  const lap = Math.floor(i / n);
  const k = i - lap * n;
  const a = mids[k];
  // Past the last unit the first one is a whole turn on.
  const b = k + 1 < n ? mids[k + 1] : mids[0] + 1;
  return MARK_TURN - (a + lap) - (b - a) * (pos - i);
}

/** The same place in the circle, the nearest way round: between half a turn back and half a turn on. */
export function shortest(turn: number): number {
  'worklet';
  return turn - Math.floor(turn + 0.5);
}

/** The unit nearest the mark with the sun turned so far. */
export function atMark(turned: number, mids: readonly number[]): number {
  'worklet';
  let best = -1;
  let least = 2;
  for (let i = 0; i < mids.length; i++) {
    const d = Math.abs(shortest(mids[i] + turned - MARK_TURN));
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
}

/** The fewest milliseconds between two ticks: 20 a second at most. */
export const TICK_MS = 50;
