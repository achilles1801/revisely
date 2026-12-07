// What a day's Recite takes add to its time (ACT-64; Majd, Dec 5 2026: "it'd just add up all the time spent from today's journal and
// it'd be mindful of duplicates"; Dec 7: "idk what numbers on there to add up to give me 24"). A take's minutes are Recited's, never a
// revision's (SESS-11), so the day's time adds them, less what of them lies under a timer that is counted already: a timer in the
// revision (its row) or a timed reading. Each moment once.

import { covered } from './revising';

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
