// What the memorizing page marks (MEM-16, Revisely Dev; Majd, Dec 4 2026: "clicking memorize would take me to the page with the ayah(s)
// i memorized already highlighted with the you stopped here mark"): on the pages shown, the ayahs memorized of the surah being
// memorized, and the first ayah after them not memorized yet.
//
// The surah being memorized: the one he chose (Your surahs' active surah, SEAL-3) while it isn't memorized whole; with none chosen,
// any surah on the page begun and not memorized whole. A surah memorized whole is left as the page prints it.

import { ayahKey, pageOfAyah } from '../ayahKeys';
import { versesOnPage, type AyahRef } from '../ayahBounds';
import { memorizedAyahs, type PageMemorization } from '../memorizedAyahs';
import { firstOpenAyah, wholeSurah } from '../surahSets/start';

export interface MemorizingMarks {
  /** The memorized ayahs to wash, on the pages shown. */
  memorized: AyahRef[];
  /** The first ayah not memorized after the memorized ones: where they stopped. None before anything of the surah is memorized. */
  stop: AyahRef | null;
}

export function memorizingMarks(pages: readonly PageMemorization[], shown: readonly number[], active: number | null): MemorizingMarks {
  const mem = new Set(memorizedAyahs(pages));
  const chosen = active != null && !wholeSurah(active, mem) ? active : null;
  const whole = new Map<number, boolean>();
  const inHand = (sura: number) => {
    if (chosen != null) return sura === chosen;
    if (!whole.has(sura)) whole.set(sura, wholeSurah(sura, mem));
    return !whole.get(sura);
  };
  const memorized: AyahRef[] = [];
  let stop: AyahRef | null = null;
  for (const page of shown) {
    for (const v of versesOnPage(page)) {
      if (!inHand(v.sura)) continue;
      const key = ayahKey(v.sura, v.ayah);
      if (mem.has(key)) memorized.push(v);
      // With none chosen: the first ayah not memorized whose ayah before it is, where it starts.
      else if (chosen == null && !stop && v.ayah > 1 && mem.has(key - 1) && pageOfAyah(key) === page) stop = v;
    }
  }
  if (chosen != null) {
    const next = firstOpenAyah(chosen, mem);
    const began = next > ayahKey(chosen, 1);
    const page = pageOfAyah(next);
    if (began && shown.includes(page)) stop = { page, sura: chosen, ayah: next % 1000 };
  }
  return { memorized, stop };
}
