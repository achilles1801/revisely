// Pace, "Touch to ask" (ACT-67): a surah or juz answers as soon as any of it has time (Majd asked about Al-Baqarah and Yusuf by name; Current
// waits for half its pages, ACT-58). Under half, the minutes of the pages that were timed, a page at a time, stand for the pages they have
// of it: always "about", and always with how many were timed. Pure; every minute is lib/pace's and lib/howLong's.

import { getJuzForPage } from '../quranData';
import { pageTimes, surahsOnPage, type PartCut } from '../howLong/parts';
import { answer, type Answer, type Kept, type PacePlan, type Thing } from './answer';

export interface TouchAnswer extends Answer {
  /** Worked out from some of its pages: how many were timed of how many they have (shares of a page counted as such). */
  fromSome: { timed: number; have: number } | null;
}

const shareOf = (cut: PartCut, n: number, page: number): number => (cut === 'juz' ? (getJuzForPage(page) === n ? 1 : 0) : (surahsOnPage(page).get(n) ?? 0));

export function touchAnswer(k: Kept, thing: Thing, plan: PacePlan | null): TouchAnswer {
  const a = answer(k, thing, plan);
  if (a.minutes != null || thing.of === 'page' || thing.of === 'all' || !a.pages || a.pages.have <= 0) return { ...a, fromSome: null };
  const times = pageTimes(k.list);
  let minutes = 0;
  let timed = 0;
  for (const p of k.pages) {
    const share = shareOf(thing.of, thing.n, p);
    const t = share > 0 ? times.get(p) : undefined;
    if (!t) continue;
    minutes += t.minutes * share;
    timed += share;
  }
  if (timed <= 0) return { ...a, fromSome: null };
  return { ...a, minutes: (minutes / timed) * a.pages.have, about: true, fromSome: { timed, have: a.pages.have } };
}
