// What a mark is called (RECITE-37, pure). A vowel heard as dropped comes from the checker as a letter's mark (with no slip, or
// with nothing heard for its vowel), but what is shown of it is a haraka ("No fatha"), so everywhere the app names it, it is a
// wrong haraka: the page's spoken label, the bar, the card, the summary, and what Insights counts and Revo is told. Only the
// name, and what is counted by it: the mark's kind, its colour, the score and what is kept on the account are the checker's.
//
// Where the letter isn't found it stays a wrong letter: nothing then says it was the vowel. It goes with the card (its gate):
// the app that still shows the card with two rows keeps that card's name.

import { getQuranWords, type QuranWords } from '../recite/quranWords';
import { markCardLineEnabled } from '../release/markCardLine';
import { isCorrected, isUnclear, type Mark, type MarkKind } from './contract';
import { slipLetter } from './letterPlace';

/** The kind a mark is named as: its own, but for a vowel heard as dropped. Without the word data (not loaded yet), its own. */
export function titledKind(mark: Mark, words: QuranWords | null = getQuranWords()): MarkKind {
  if (mark.kind !== 'letter' || isUnclear(mark) || isCorrected(mark) || !words || !markCardLineEnabled()) return mark.kind;
  const dropped = !mark.slip || mark.slip.heard === '';
  return dropped && slipLetter(words.uthmani(mark.w), mark.heard, mark.slip ?? null) != null ? 'harakat' : mark.kind;
}
