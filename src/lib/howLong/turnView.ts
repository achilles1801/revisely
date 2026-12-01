// What the time tab turns (ACT-59): the parts and days of a kind that have a time, at each cut, and what is said of the one at the mark.
// A cut with nothing in it isn't offered ("we should only show the user metrics that they actually emit").

import { getJuzForPage, getSurah } from '../quranData';
import type { SunAnchor } from '../sunCut';
import { daySaid, partSaid, type Said } from './partWords';
import { pageMinutes, parts, stretches, type Part } from './parts';
import { did, type DayTime, type TimeKind, type TimeSources } from './times';
import { MOVES_AS, TIME_CUTS, type TimeCut, type Timed } from './turn';

export interface TimeView {
  cut: TimeCut;
  kind: TimeKind;
  /** In order: the mushaf's, or the oldest day first. */
  of: Timed[];
  /** Days with something of it and no minutes (logged by hand): a dot where the petal would be. */
  dots: ReadonlySet<number>;
  said: (n: number) => Said | null;
}

/** The cuts there are of a kind, each with what it holds. `days`: newest first (lib/howLong/times dayTimes). */
export function timeViews(kind: TimeKind, sources: TimeSources, days: readonly DayTime[], memorized: readonly number[]): TimeView[] {
  const list = stretches(sources, kind, days);
  // What they have of the Qur'an: revising, what is memorized; reading and memorizing, what was ever timed.
  const pages = kind === 'revise' ? memorized : [...pageMinutes(list).keys()].sort((a, b) => a - b);
  return TIME_CUTS.flatMap((cut): TimeView[] => {
    if (cut === 'day') {
      // Every day is there, so the days without are seen too; none at all, no days.
      if (!days.some((d) => d[kind].minutes > 0)) return [];
      const of = days.map((d, n) => ({ n, minutes: d[kind].minutes })).reverse();
      const dots = new Set(days.flatMap((d, n) => (d[kind].minutes === 0 && did(d, kind) ? [n] : [])));
      return [{ cut, kind, of, dots, said: (n) => (days[n] ? daySaid(days[n], kind) : null) }];
    }
    const all = parts(cut, list, pages);
    if (all.length === 0) return [];
    const by = new Map<number, Part>(all.map((p) => [p.n, p]));
    const said = (n: number) => (by.has(n) ? partSaid(by.get(n) as Part, kind) : null);
    return [{ cut, kind, of: all.map((p) => ({ n: p.n, minutes: p.minutes })), dots: new Set(), said }];
  });
}

/** The juz a surah begins in, and ends in. */
export const juzOfSurah = (surah: number): [number, number] => {
  const at = getSurah(surah);
  return at ? [getJuzForPage(at.startPage), getJuzForPage(at.endPage)] : [0, 0];
};

/**
 * What was lit, at this cut: itself; from a juz the first surah of it there is; from a surah its juz. A day is no part of the Qur'an, so
 * nothing: and back again, what was lit is.
 */
export function litIn(view: Pick<TimeView, 'cut' | 'of'>, told: SunAnchor | null): number | null {
  if (told == null) return null;
  const has = (n: number) => (view.of.some((o) => o.n === n) ? n : null);
  if (told.cut === MOVES_AS[view.cut]) return has(told.unit);
  if (view.cut === 'juz' && told.cut === 'surah') return has(juzOfSurah(told.unit)[0]);
  if (view.cut === 'surah' && told.cut === 'juz') {
    const on = (n: number) => juzOfSurah(n)[0] <= told.unit && told.unit <= juzOfSurah(n)[1];
    return view.of.find((o) => on(o.n))?.n ?? null;
  }
  return null;
}
