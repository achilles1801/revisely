// Where the reciter went, said as it happens (RECITE-45, Revisely Dev). Jumping into a similar passage without noticing is
// what memorizers do most (Majd, Nov 14 2026: "jumping into a mutashabih (a similar passage) without noticing until later";
// "Name the passage someone jumped to"). The checker's `into` used to come in the final answer only, so the summary named
// it and the take showed only red marks; a live mark can now carry it (Look-alike passages, Dec 9 2026: a wrong word on
// the expected word where the reciter left, `heard` the other passage's words, `into` where they went, about 1 s after the
// first wrong word, and it never goes away). The bar says so at once. Pure.

import { surahName } from '../passages';
import { formatNumber, t } from '../../i18n';
import type { Mark, MarkInto } from './contract';

/** How long the bar's line says it (a glance at a surah's name and an ayah while reciting). */
export const INTO_NOTE_MS = 8000;

export type IntoMark = Mark & { into: MarkInto };

/**
 * The marks of `marks` not yet in `seen` that name where the reciter went, in the order given. Every mark's id goes into
 * `seen`, so a mark sent again (a resume, the final answer) or one that came while it didn't apply is never said later.
 */
export function newInto(seen: Set<string>, marks: Iterable<Mark>): IntoMark[] {
  const out: IntoMark[] = [];
  for (const m of marks) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    if (m.into) out.push(m as IntoMark);
  }
  return out;
}

/**
 * The bar's line, the place first, as the bar may have room for little else (RECITE-49): "Luqman 31:6, a similar ayah";
 * "Luqman 31:6 or 2 others like it" where other ayat read the same as far as was heard (the checker's `also`: naming one
 * alone would be a guess); for a swapped ending "Ended as Luqman 31:6 ends".
 */
export function intoBarText(mark: IntoMark): string {
  const [s, a] = mark.into.ayah;
  const there = t('reciteLive.describe.there', { surah: surahName(s), sura: s, ayah: a });
  if (mark.into.ending) return t('reciteLive.bar.intoEnding', { there });
  const others = mark.into.also?.length ?? 0;
  return others ? t('reciteLive.bar.intoOthers', { there, count: others, n: formatNumber(others) }) : t('reciteLive.bar.into', { there });
}

/** The same for VoiceOver and TalkBack: the surah and ayah in words, what kind of place it is, and the others like it. */
export function intoBarSpoken(mark: IntoMark): string {
  const [s, a] = mark.into.ayah;
  const there = t('reciteLive.describe.spokenThere', { surah: surahName(s), ayah: a });
  if (mark.into.ending) return t('reciteLive.bar.intoEnding', { there });
  const others = mark.into.also?.length ?? 0;
  return others ? t('reciteLive.describe.spokenContinuedOthers', { there, count: others }) : t('reciteLive.describe.continued', { there });
}
