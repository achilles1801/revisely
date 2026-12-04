// Starting a pick (SEAL-8, SEAL-9): where the memorizing page opens for one of his surahs, and which surah is under way.

import { ayahCount, ayahKey, suraOf, type AyahKey } from '../ayahKeys';
import { memorizedAyahsOnPage, type PageMemorization } from '../memorizedAyahs';

/** The first ayah of a surah not memorized yet; its first ayah when it is all memorized (to revise it from the start). */
export function firstOpenAyah(surah: number, memorized: ReadonlySet<AyahKey>): AyahKey {
  for (let a = 1; a <= ayahCount(surah); a++) if (!memorized.has(ayahKey(surah, a))) return ayahKey(surah, a);
  return ayahKey(surah, 1);
}

/**
 * Where memorizing goes on with picks (SEAL-9): the pick under way (something of it memorized, not all), the one marked most
 * recently by its pages' dates; where none is under way, `leftOff` as it was (where they left off, MEM-14).
 */
export function underWayAyah(
  pages: readonly (PageMemorization & { dateMemorized?: string | null })[],
  picks: readonly number[],
  memorized: ReadonlySet<AyahKey>,
  leftOff: AyahKey | null,
): AyahKey | null {
  if (picks.length === 0) return leftOff;
  const picked = new Set(picks);
  if (leftOff != null && picked.has(suraOf(leftOff))) return leftOff;
  const latest = new Map<number, number>();
  for (const p of pages) {
    const when = p.dateMemorized ? Date.parse(p.dateMemorized) : NaN;
    for (const k of memorizedAyahsOnPage(p)) {
      const s = suraOf(k);
      if (!picked.has(s)) continue;
      latest.set(s, Math.max(latest.get(s) ?? -Infinity, Number.isNaN(when) ? -Infinity : when));
    }
  }
  const underWay = [...latest.keys()].filter((s) => {
    for (let a = 1; a <= ayahCount(s); a++) if (!memorized.has(ayahKey(s, a))) return true;
    return false;
  });
  if (underWay.length === 0) return leftOff;
  underWay.sort((a, b) => (latest.get(b) ?? 0) - (latest.get(a) ?? 0) || a - b);
  return firstOpenAyah(underWay[0], memorized);
}
