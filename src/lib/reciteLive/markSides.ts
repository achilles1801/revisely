// What a mark's card says under the page's line (RECITE-37, pure): two boxes, "Heard" and "Should be", each with a sign's
// name and the letter (or the word) as it was heard and as it should be; or one box, when nothing heard can be shown; or a
// line alone. Every kind of mark, every one of them without something.

import type { QuranWords } from '../recite/quranWords';
import { drawnArabic } from '../recite/drawn';
import { isCorrected, isUnclear, type Mark } from './contract';
import { correctedNote, markTitle, signNames, tajweedLines, unclearNote } from './describe';
import { letterSides, signAlone, slipLetter, writtenAs } from './letterPlace';
import { onNextWord } from './markPlace';
import { t } from '../../i18n';

/** A box: its label, the sign's name or the words it says, and its Arabic: one letter with its signs, or a whole word. */
export interface CardSide {
  label: string;
  name: string | null;
  arabic: string | null;
  word: boolean;
}

export type CardBody = (
  | { kind: 'pair'; heard: CardSide; should: CardSide }
  /** One box across. `empty`: there is nothing heard to show in it (drawn dashed). */
  | { kind: 'one'; side: CardSide; sub: string | null; empty: boolean }
  | { kind: 'none' }
) & {
  /** A line under the boxes. */
  note: string | null;
};

const cap = (x: string | null) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
const side = (label: string, name: string | null, arabic: string | null = null, word = false): CardSide => ({ label, name: cap(name), arabic, word });
const heardSide = (name: string | null, arabic: string | null = null, word = false) => side(t('reciteLive.card.heard'), name, arabic, word);
const shouldSide = (name: string | null, arabic: string | null = null, word = false) => side(t('reciteLive.card.shouldBe'), name, arabic, word);
const noSign = (name: string) => t('reciteLive.card.noSign', { sign: name });

const one = (s: CardSide, note: string | null, sub: string | null = null, empty = true): CardBody => ({ kind: 'one', side: s, sub, empty, note });

/** A word as heard beside the word it should be. What was heard by its sounds alone says so: it isn't a spelling. */
function wordPair(words: QuranWords, mark: Mark, heard: string, note: string | null): CardBody {
  const label = mark.heardExact === false ? t('reciteLive.card.bySound') : t('reciteLive.card.heard');
  return { kind: 'pair', heard: side(label, null, drawnArabic(heard), true), should: shouldSide(null, drawnArabic(words.uthmani(mark.w)), true), note };
}

const SHADDA = '\u0651';
const DOTTED_CIRCLE = '\u25CC';

/** A wrong haraka, letter or shadda: the one letter it is on, as heard and as it should be, or what is known of it. */
function letterBody(words: QuranWords, mark: Mark, note: string | null): CardBody {
  const slip = mark.slip ?? null;
  const word = words.uthmani(mark.w);
  const at = slipLetter(word, mark.heard, slip);
  const sides = at == null ? null : letterSides(word, at, slip);
  const shadda = slip != null && slip.expected.length === 2 && slip.expected[1] === SHADDA && slip.heard === slip.expected[0];
  if (sides) {
    const should = sides.should.sign ? signNames(sides.should.sign) : null;
    // A shadda or a vowel left out is named for what is missing; a haraka for what was said; a letter needs no name.
    const missing = shadda || slip == null || slip.heard === '';
    const heard = missing && should ? noSign(should) : sides.heard.sign ? signNames(sides.heard.sign) : null;
    return { kind: 'pair', heard: heardSide(heard, sides.heard.letter), should: shouldSide(should, sides.should.letter), note };
  }
  if (slip) {
    // A shadda with no letter to put it on is the sign alone, as a haraka is: which letter it was isn't known.
    if (shadda) return { kind: 'pair', heard: heardSide(noSign(signNames(SHADDA) ?? ''), DOTTED_CIRCLE), should: shouldSide(signNames(SHADDA), signAlone(SHADDA)), note };
    const should = signNames(slip.expected);
    // Never a letter the word doesn't have: then only that something was heard otherwise.
    const letter = should ? signAlone(slip.expected) : writtenAs(word, slip.expected);
    if (slip.expected && letter == null) return one(heardSide(t('reciteLive.card.notKnown')), note);
    const heard = slip.heard === '' && should ? noSign(should) : signNames(slip.heard);
    const none = t('reciteLive.card.nothing');
    return {
      kind: 'pair',
      heard: heardSide(heard ?? (slip.heard ? null : none), signAlone(slip.heard)),
      should: shouldSide(should ?? (slip.expected ? null : none), letter),
      note,
    };
  }
  // Never what was heard as a word: it is the sounds, with every join the page doesn't write (a tanween as a noon, an ikhfa as
  // a doubled one), and a join read right would look like the mistake.
  return one(heardSide(t('reciteLive.card.notKnown')), note);
}

function tajweedBody(mark: Mark): CardBody {
  const counts = (n: number) => t('reciteLive.describe.counts', { count: Math.round(n) });
  const set = mark.rule === 'madd_lazim' ? 6 : mark.expected;
  const madd = mark.rule === 'madd_munfasil' || mark.rule === 'madd_muttasil' || mark.rule === 'madd_aared' || mark.rule === 'madd_lazim';
  if (madd && mark.got != null && set != null) {
    return { kind: 'pair', heard: heardSide(t('reciteLive.card.aboutCounts', { counts: counts(mark.got) })), should: shouldSide(counts(set)), note: null };
  }
  const { main, sub } = tajweedLines(mark);
  return one(heardSide(main), null, sub, false);
}

export function cardBody(words: QuranWords, mark: Mark): CardBody {
  if (isUnclear(mark)) return { kind: 'none', note: unclearNote() };
  if (mark.kind === 'tajweed') return tajweedBody(mark);
  const note = isCorrected(mark) ? correctedNote() : null;
  if (mark.kind === 'skipped') return one(heardSide(t('reciteLive.card.leftOut')), note);
  if (mark.kind === 'added') {
    const label = onNextWord(mark) ? t('reciteLive.card.beforeThis') : t('reciteLive.card.afterThis');
    return mark.heard
      ? one(side(label, null, drawnArabic(mark.heard), true), note, null, false)
      : one(side(label, t('reciteLive.card.somethingElse')), note);
  }
  if (mark.kind === 'word') return mark.heard ? wordPair(words, mark, mark.heard, note) : one(heardSide(t('reciteLive.card.anotherWord')), note);
  return letterBody(words, mark, note);
}

/**
 * The card's title. A vowel heard as dropped comes from the checker as a letter's mark (with no slip, or with nothing heard for
 * its vowel), but what the card shows of it is a haraka ("No fatha"), so it is titled as one. Only here: the mark's kind, its
 * count and what the page, the bar and the summary call it are as they were.
 */
export function cardTitle(words: QuranWords, mark: Mark): string {
  const plain = mark.kind === 'letter' && !isUnclear(mark) && !isCorrected(mark);
  const dropped = plain && (!mark.slip || (mark.slip.heard === '' && signNames(mark.slip.expected) != null));
  if (dropped && slipLetter(words.uthmani(mark.w), mark.heard, mark.slip ?? null) != null) return t('reciteLive.describe.wrongHaraka');
  return markTitle(mark);
}

/** A box as VoiceOver reads it. */
export const spokenSide = (s: CardSide, sub: string | null = null) =>
  t('reciteLive.card.side', { label: s.label, what: [s.name, s.arabic, sub].filter(Boolean).join(', ') });
