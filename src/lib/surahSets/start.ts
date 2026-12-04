// Memorizing the surah he chose (SEAL-8, SEAL-9): where the memorizing page opens for one of his surahs, and where memorizing goes
// on with one chosen.

import { ayahCount, ayahKey, type AyahKey } from '../ayahKeys';

/** The first ayah of a surah not memorized yet; its first ayah when it is all memorized (to revise it from the start). */
export function firstOpenAyah(surah: number, memorized: ReadonlySet<AyahKey>): AyahKey {
  for (let a = 1; a <= ayahCount(surah); a++) if (!memorized.has(ayahKey(surah, a))) return ayahKey(surah, a);
  return ayahKey(surah, 1);
}

/** How far along a surah is: its ayahs memorized, of how many, and how many are left (SEAL-3's progress, wherever it shows). */
export function surahProgress(surah: number, memorized: ReadonlySet<AyahKey>): { done: number; count: number; left: number } {
  const count = ayahCount(surah);
  let done = 0;
  for (let a = 1; a <= count; a++) if (memorized.has(ayahKey(surah, a))) done++;
  return { done, count, left: count - done };
}

/** Whether every ayah of a surah is memorized. */
export function wholeSurah(surah: number, memorized: ReadonlySet<AyahKey>): boolean {
  for (let a = 1; a <= ayahCount(surah); a++) if (!memorized.has(ayahKey(surah, a))) return false;
  return true;
}

/**
 * Where memorizing goes on (SEAL-9): with a surah chosen and not memorized whole, its first ayah not memorized; otherwise
 * `leftOff` as it was (where they left off, MEM-14).
 */
export function activeAyah(active: number | null, memorized: ReadonlySet<AyahKey>, leftOff: AyahKey | null): AyahKey | null {
  if (active == null || wholeSurah(active, memorized)) return leftOff;
  return firstOpenAyah(active, memorized);
}
