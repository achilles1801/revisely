// The thirty juz by the ayah (SEAL-2): where each begins, the same in every print. A juz is sealed when every ayah from its first
// to the next juz's first is memorized, so the seals never depend on how a print lays its pages out.

import { ayahCount, ayahKey, type AyahKey } from '../ayahKeys';

/** The first ayah of each juz, Juz 1 first (the Hafs division every mushaf prints). */
export const JUZ_STARTS: readonly AyahKey[] = [
  [1, 1], [2, 142], [2, 253], [3, 92], [4, 24], [4, 148], [5, 83], [6, 111], [7, 88], [8, 41],
  [9, 94], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
].map(([s, a]) => ayahKey(s, a));

let all: AyahKey[] | null = null;
/** Every ayah of the Qur'an, in order. */
export function allAyahs(): AyahKey[] {
  if (!all) {
    all = [];
    for (let s = 1; s <= 114; s++) for (let a = 1; a <= ayahCount(s); a++) all.push(ayahKey(s, a));
  }
  return all;
}

/** The juz (1–30) an ayah is in. */
export function juzOfAyah(key: AyahKey): number {
  let lo = 0;
  let hi = JUZ_STARTS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (JUZ_STARTS[mid] <= key) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

let byJuz: AyahKey[][] | null = null;
/** The ayahs of a juz (1–30), in order. */
export function juzAyahs(juz: number): AyahKey[] {
  if (!byJuz) {
    byJuz = Array.from({ length: 30 }, () => []);
    for (const k of allAyahs()) byJuz[juzOfAyah(k) - 1].push(k);
  }
  return byJuz[juz - 1] ?? [];
}

/** The juz a surah's ayahs fall in, in order (Yusuf: 12 and 13). */
export function juzOfSurah(surah: number): number[] {
  const out = new Set<number>();
  for (let a = 1; a <= ayahCount(surah); a++) out.add(juzOfAyah(ayahKey(surah, a)));
  return [...out];
}
