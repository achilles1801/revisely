// A new mistake's bloom (RECITE-42, Revisely Dev): its wash grows out from the word and fades, once, as the mark lands. A
// mark comes about 3 s after its word (engine 0.2.5 on an iPhone: about 3.1 s for a vowel, 3.8 s for a wrong word), a
// few words behind where the reciter is, and its sound (RECITE-15) sent the eye hunting for a still wash on the page.
// Only for a mistake that sounds; never for a mark sent again, Not clear, a corrected word or a tajweed note, which are
// quiet. The mark itself is drawn as always: nothing of it changes (Majd, Nov 30 2026: a shown mark never changes). Pure.

import { isMistake, type Mark } from './contract';

/** How long a bloom takes to grow and fade (ms). */
export const BLOOM_MS = 520;
/** How far it grows, as a multiple of its wash. */
export const BLOOM_SCALE = 1.9;

/**
 * The marks of `marks` not yet in `seen` that bloom (a mistake that sounds), in the order given. Every mark's id goes into
 * `seen`, so a mark sent again (a resume, a final answer, a corrected word's second sending) never blooms.
 */
export function newMistakes(seen: Set<string>, marks: Iterable<Mark>): Mark[] {
  const out: Mark[] = [];
  for (const m of marks) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    if (isMistake(m)) out.push(m);
  }
  return out;
}
