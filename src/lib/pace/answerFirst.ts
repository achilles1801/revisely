// Pace, version "Answer first" (ACT-68; Majd, Dec 6 2026: "i rly just wanna how long it takes me to x on y thing in a simple manner").
// What the page opens on: what they are doing now. Pure.

import { anyOf, answer, keptIn, type Kept, type PacePlan, type Thing } from './answer';
import { TIME_KINDS, type TimeKind, type TimeSources } from '../howLong/times';

/** The kinds with minutes, in their order (revising, reading, memorizing). */
export const kindsWith = (sources: TimeSources, period: { from: string; to: string }, memorized: readonly number[]): TimeKind[] =>
  TIME_KINDS.filter((k) => anyOf(keptIn(sources, k, period, memorized).days, k));

/** The surah or juz timed most lately (a surah when both were last timed the same day); a page when none was. */
export function nowDoing(k: Kept, plan: PacePlan | null): Thing {
  let best: { thing: Thing; day: string } | null = null;
  for (const of of ['surah', 'juz'] as const)
    for (const n of k.parts[of].keys()) {
      const day = answer(k, { of, n }, plan).days[0]?.day ?? '';
      if (day && (best == null || day > best.day)) best = { thing: { of, n }, day };
    }
  return best?.thing ?? { of: 'page' };
}
