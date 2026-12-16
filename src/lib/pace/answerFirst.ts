// Pace, version "Answer first" (ACT-68; Majd, Dec 6 2026: "i rly just wanna how long it takes me to x on y thing in a simple manner").
// What the page opens on: what they are doing now. Pure.

import { anyOf, answer, keptIn, partShare, things, type Answer, type Kept, type PacePlan, type Thing } from './answer';
import { TIME_KINDS, type TimeKind, type TimeSources } from '../howLong/times';
import { pageTimes, type PartCut } from '../howLong/parts';
import { surahSharesOfPage } from '../pageSurahs';
import { getJuzForPage } from '../quranData';

/** The kinds with minutes, in their order (revising, reading, memorizing). */
export const kindsWith = (sources: TimeSources, period: { from: string; to: string }, memorized: readonly number[]): TimeKind[] =>
  TIME_KINDS.filter((k) => anyOf(keptIn(sources, k, period, memorized).days, k));

/** A part's share of a page (lib/pace/answer partShare: a partly memorized page by its memorized ayahs, MEM-24). */
const shareOf = (cut: PartCut, n: number, page: number, k: Kept): number => partShare(cut, n, page, k.partial);

/** Each surah or juz with any of its pages they have timed, however few (Majd asked of Al-Baqarah with four pages timed, Dec 6 2026). */
export function timedParts(k: Kept, cut: PartCut): number[] {
  const times = pageTimes(k.list);
  const have = new Set(k.pages);
  const out = new Set<number>();
  for (const p of times.keys()) {
    if (!have.has(p)) continue;
    if (cut === 'juz') out.add(getJuzForPage(p));
    else for (const n of surahSharesOfPage(p, k.partial).keys()) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * A part with some of it timed: what the rest takes at the pace of what was timed, over the pages they have of it, and how much was timed.
 * Never exact. Null with nothing of it timed.
 */
export function fromSome(k: Kept, cut: PartCut, n: number): { minutes: number; timed: number; have: number } | null {
  const times = pageTimes(k.list);
  let [have, timed, known] = [0, 0, 0];
  for (const p of k.pages) {
    const share = shareOf(cut, n, p, k);
    if (share === 0) continue;
    have += share;
    const t = times.get(p);
    if (t) {
      timed += share;
      known += t.minutes * share;
    }
  }
  return timed > 0 ? { minutes: (known / timed) * have, timed, have } : null;
}

/** A thing's answer, where a surah or juz with under half of it timed still has one, from the pages that were (`some`): always "about". */
export function answerSome(k: Kept, thing: Thing, plan: PacePlan | null): Answer & { some: boolean } {
  const a = answer(k, thing, plan);
  if (a.minutes != null || thing.of === 'page' || thing.of === 'all') return { ...a, some: false };
  const f = fromSome(k, thing.of, thing.n);
  return f ? { ...a, minutes: f.minutes, about: true, pages: { have: f.have, timed: f.timed }, some: true } : { ...a, some: false };
}

/** What can be asked here: a page and all of it as lib/pace has them, and every surah and juz with any of it timed. */
export function canAsk(k: Kept, plan: PacePlan | null): { page: boolean; all: boolean; surah: number[]; juz: number[] } {
  const can = things(k, plan);
  return { page: can.page, all: can.all, surah: timedParts(k, 'surah'), juz: timedParts(k, 'juz') };
}

/** The surah or juz timed most lately (a surah when both were last timed the same day); a page when none was. */
export function nowDoing(k: Kept, plan: PacePlan | null): Thing {
  let best: { thing: Thing; day: string } | null = null;
  for (const of of ['surah', 'juz'] as const)
    for (const n of timedParts(k, of)) {
      const day = answer(k, { of, n }, plan).days[0]?.day ?? '';
      if (day && (best == null || day > best.day)) best = { thing: { of, n }, day };
    }
  return best?.thing ?? { of: 'page' };
}
