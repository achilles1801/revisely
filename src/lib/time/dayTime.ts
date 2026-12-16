// What a day's Recite takes add to its time (ACT-64; Majd, Dec 5 2026: "it'd just add up all the time spent from today's journal and
// it'd be mindful of duplicates"; Dec 7: "idk what numbers on there to add up to give me 24"). A take's minutes are Recited's, never a
// revision's (SESS-11), so the day's time adds them, less what of them lies under a timer that is counted already: a timer in the
// revision (its row) or a timed reading. Each moment once.

import { covered, TAKE } from './revising';

/** A stretch of time (ms). */
export interface Stretch {
  from: number;
  to: number;
}

const spans = (xs: readonly Stretch[], id: string) => xs.filter((x) => x.to > x.from).map((x) => ({ id, from: x.from, to: x.to }));

/**
 * The whole minutes a day's takes add to its time: their own (`minutes`, their rows' added up), less the minutes of them under `timed`
 * (the revision's timers, timed readings).
 */
export function takesAddMinutes(takes: readonly Stretch[], minutes: number, timed: readonly Stretch[]): number {
  const own = spans(takes, 'take');
  const under = spans(timed, 'timed');
  if (own.length === 0 || under.length === 0) return minutes;
  const shared = covered(own) + covered(under) - covered([...own, ...under]);
  return Math.max(0, minutes - Math.round(shared / 60_000));
}

/** A day's take: its stretch and its minutes as its row says them. */
export interface TakeStretch extends Stretch {
  id: string;
  minutes: number;
}

/**
 * What each day's takes add to its time (ACT-64), with Count my time off: those not made in its revision (rows of it, `take:<id>`, in
 * its minutes already; Dec 8 2026), less what of them lay under a timer counted already: the revision's, a timed reading's, a timed
 * memorizing's. Days with no takes aren't in it.
 */
export function takesAddByDay(
  takes: ReadonlyMap<string, readonly TakeStretch[]>,
  revisions: readonly { date: string; timed?: readonly { id: string; from: number; to: number }[] | null }[],
  timedElsewhere: readonly (Stretch & { day: string })[],
): Map<string, number> {
  const timed = new Map<string, Stretch[]>();
  const inRevision = new Set<string>();
  const add = (day: string, x: Stretch) => timed.set(day, [...(timed.get(day) ?? []), x]);
  for (const l of revisions) for (const x of l.timed ?? []) if (x.id.startsWith(TAKE)) inRevision.add(x.id.slice(TAKE.length)); else add(l.date, x);
  for (const x of timedElsewhere) add(x.day, x);
  const out = new Map<string, number>();
  for (const [day, list] of takes) {
    const apart = list.filter((x) => !inRevision.has(x.id));
    out.set(day, takesAddMinutes(apart, apart.reduce((n, x) => n + x.minutes, 0), timed.get(day) ?? []));
  }
  return out;
}
