// Which surahs a memorized page counts for (BEHAVIOUR.md MEM-24; Majd, Dec 7 2026: "i haven't even memorized hud yet and it's saying i
// revised hud. it's because hud ends on the same page that yusuf starts ... revisely needs to be smarter than this").
//
// A page two or three surahs share counts for each only by that surah's own memorized ayat on it. Page 235 holds the end of Hud and
// the start of Yusuf: someone who has memorized Yusuf 1–4 there has revised Yusuf when they revise it, not Hud, and has none of Hud's
// pages. A page memorized whole counts for every surah on it. Every place that names or counts pages by surah asks here: Last
// revised and Coverage, the Juz sheet, the plan's surahs, Activity's days, Insights' weak spots, reminders, Pace and Revo.
//
// `partial` is the partly memorized pages with their memorized ayahs (lib/memorizedAyahs partlyMemorizedAyahs); a page not in it is
// memorized whole, or not at all, which the caller knows.

import { ayahSharesOnPage, suraOf } from './ayahKeys';
import { getMushafEdition, type MushafEditionId } from './mushafEdition';
import { getSurahsForPage } from './quranData';
import type { PartialPages } from './passages';

const NONE: PartialPages = new Map();

/** The surahs a page counts for, in the mushaf's order: a partly memorized page's are those of its memorized ayahs. */
export function surahsOfPage(page: number, partial: PartialPages = NONE): number[] {
  const mine = partial.get(page);
  if (mine && mine.length > 0) return [...new Set(mine.map(suraOf))].sort((a, b) => a - b);
  return getSurahsForPage(page).map((s) => s.number);
}

/** Whether a page counts for a surah. */
export function countsFor(page: number, surah: number, partial: PartialPages = NONE): boolean {
  return surahsOfPage(page, partial).includes(surah);
}

/** Of some pages, those that count for a surah, in the order given. */
export function pagesOfSurahIn(surah: number, pages: Iterable<number>, partial: PartialPages = NONE): number[] {
  return [...pages].filter((p) => countsFor(p, surah, partial));
}

/** The first surah a page counts for (a page's name, where one surah names it). */
export function firstSurahOfPage(page: number, partial: PartialPages = NONE): number | undefined {
  return surahsOfPage(page, partial)[0];
}

/**
 * Each surah a page counts for, by its share of the page (the area of its ayahs): a partly memorized page by its memorized ayahs alone, so
 * a surah with none there has no share of it.
 */
export function surahSharesOfPage(page: number, partial: PartialPages = NONE, edition: MushafEditionId = getMushafEdition()): Map<number, number> {
  const mine = partial.get(page);
  const only = mine && mine.length > 0 ? new Set(mine) : null;
  const out = new Map<number, number>();
  for (const [ayah, share] of ayahSharesOnPage(page, edition)) {
    if (only && !only.has(ayah)) continue;
    out.set(suraOf(ayah), (out.get(suraOf(ayah)) ?? 0) + share);
  }
  return out;
}
