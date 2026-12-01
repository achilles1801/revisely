// "Your recitation" on a mark's card plays the phrase the mistake is in (pure; Revisely Dev, RECITE-10). Majd, Nov 21
// 2026: "the playback should be 'smart' it should know based on where and what the mistake is, what exactly and how
// much of the recording they need to playback in order to benefit". Before, it was the mark's second alone (0.6 s before
// to 0.4 s after), which cut the word out of what was said around it.
//
// - The phrase: from the word after the last pause mark before the mistake (or the ayah's start) to the next word
//   that carries one, the mistake's own included (or the ayah's end). Every pause mark ends a phrase but ۙ (don't stop).
//   Never past its ayah.
// - A short ayah (SHORT_WORDS words or fewer, or SHORT_SECONDS or less in the take) plays whole.
// - At most MAX_SECONDS: a longer phrase is the mistake with WORDS_BEFORE words before and WORDS_AFTER after it.
// - The times are when the cursor first reached each word, which it does about AT_LAG after the word starts
//   (recite-contract.md, `at`). The clip starts LEAD before the phrase's first word and ends TAIL after its last (the
//   word after it reached, or the take's end).
// - A skipped word: the phrase around where it should have been, from the word before it at least (so the jump is
//   heard); a whole phrase skipped, across where it should have been. An extra word: the phrase of the word it came after (the clip ends when the cursor reached the word after, so
//   what was added is in it).
//
// The pause marks are src/data/quranWaqf.json (scripts/build-quran-waqf.py, from Tanzil's Uthmani text).

import { checkerWord } from './markPlace';
import type { QuranWords } from '../recite/quranWords';
import type { Mark } from './contract';

export const SHORT_WORDS = 12;
export const SHORT_SECONDS = 8;
export const MAX_SECONDS = 15;
export const WORDS_BEFORE = 4;
export const WORDS_AFTER = 3;
/** The cursor reaches a word about this long after it starts (the lab's median). */
export const AT_LAG = 0.45;
/** Before the phrase's first word starts, and after its last ends. */
export const LEAD = 0.3;
export const TAIL = 0.5;
/** How far past the phrase to look for a word the cursor reached (the next one may have been skipped). */
const LOOK_AHEAD = 4;
/** Around a phrase the cursor never reached: how far to look for a word it did, and how long a side with none is. */
const LOOK_AROUND = 40;
const AROUND = 2;

interface WaqfFile {
  kinds: string;
  stops: number[];
  quarters: number[];
}

const NONE: readonly string[] = [];

/** The pause mark that is not a stop: ۙ (don't stop here). */
const NO_STOP = 'ۙ';

let marks: Map<number, string[]> | null = null;

/** The pause marks after word `w` (ۖ ۗ ۚ ۛ ۘ ۙ ۜ), in order: none, one, or at 36:52 two (the saktah's, then ۗ). */
export function pauseMarksAfter(w: number): readonly string[] {
  if (!marks) {
    const file = require('../../data/quranWaqf.json') as WaqfFile;
    marks = new Map();
    for (let i = 0; i + 1 < file.stops.length; i += 2) {
      const at = marks.get(file.stops[i]);
      if (at) at.push(file.kinds[file.stops[i + 1]]);
      else marks.set(file.stops[i], [file.kinds[file.stops[i + 1]]]);
    }
  }
  return marks.get(w) ?? NONE;
}

let quarters: Set<number> | null = null;

/** Whether the mushaf prints a quarter's sign (۞, rub' al-hizb) before word `w`: the first of an ayah, 199 of them. */
export function quarterBegins(w: number): boolean {
  quarters ??= new Set((require('../../data/quranWaqf.json') as WaqfFile).quarters);
  return quarters.has(w);
}

/** The pause mark after word `w`, the last of two, or null. */
export const pauseAfter = (w: number): string | null => pauseMarksAfter(w).at(-1) ?? null;

/** Whether a phrase ends at word `w`: it carries a pause mark that allows a stop. */
export const endsPhrase = (w: number): boolean => {
  const m = pauseAfter(w);
  return m != null && m !== NO_STOP;
};

/** Whether a phrase may end after word `w` (RECITE-36: only where the reciter Hear it plays stops too). */
export type EndsPhrase = (w: number) => boolean;

/** The phrase word `w` is in, as its first and last word: within its ayah, between pause marks. */
export function phraseOf(words: QuranWords, w: number, ends: EndsPhrase = endsPhrase): [number, number] {
  const r = words.ref(w);
  const [a0, a1] = words.verseRange(r.sura, r.ayah);
  let first = a0;
  for (let i = w - 1; i >= a0; i--) {
    if (ends(i)) {
      first = i + 1;
      break;
    }
  }
  let last = a1 - 1;
  for (let i = w; i < a1; i++) {
    if (ends(i)) {
      last = i;
      break;
    }
  }
  return [first, last];
}

/** Seconds of the take from words [first, last]: the first time the cursor reached in them to when it reached past them. */
function span(first: number, last: number, timeOf: (w: number) => number | null, takeEnd: number): [number, number] | null {
  let start: number | null = null;
  for (let i = first; i <= last && start == null; i++) start = timeOf(i);
  if (start == null) return null;
  let next: number | null = null;
  for (let i = last + 1; i <= last + LOOK_AHEAD && next == null; i++) next = timeOf(i);
  const from = Math.max(0, start - AT_LAG - LEAD);
  const to = Math.min(takeEnd, next != null ? next - AT_LAG + TAIL : takeEnd);
  return to > from ? [from, to] : null;
}

/** A moment of the take around a mark: its seconds, and the first and last word said in them (the mark's ayah's only). */
export interface Clip {
  from: number;
  to: number;
  first: number;
  last: number;
}

/** A short ayah plays whole, whatever the take. */
export const shortAyah = (words: number) => words <= SHORT_WORDS;

/**
 * The words Hear it plays for a mark on word `w` when nothing of the take says which (a take kept before its marks' own
 * phrases were, RECITE-36): the phrase, or the ayah when it's short.
 */
export function phraseWords(words: QuranWords, w: number, ends: EndsPhrase = endsPhrase): [number, number] {
  const r = words.ref(w);
  const [a0, a1] = words.verseRange(r.sura, r.ayah);
  return shortAyah(a1 - a0) ? [a0, a1 - 1] : phraseOf(words, w, ends);
}

/**
 * The part of the take "Your recitation" plays for mark `m`, in seconds, and the words said in it, which Hear it plays in
 * the reciter's voice (RECITE-36): the phrase the mistake is in (whole for a short ayah), at most MAX_SECONDS. `timeOf` is
 * when the cursor first reached a word, `takeEnd` how much of the take is held. When the cursor never reached the phrase:
 * the mark's own second, when it has one, as before, else across where it should have been. Null when the cursor reached
 * nothing near it.
 */
export function clipOf(
  words: QuranWords,
  m: Mark,
  timeOf: (w: number) => number | null,
  takeEnd: number,
  ends: EndsPhrase = endsPhrase,
): Clip | null {
  // Where the checker put it: an extra word plays from the phrase of the word it came after (RECITE-18).
  const w = checkerWord(m);
  const r = words.ref(w);
  const [a0, a1] = words.verseRange(r.sura, r.ayah);
  const clip = (range: [number, number], first: number, last: number): Clip => ({
    from: range[0],
    to: range[1],
    first: Math.max(a0, Math.min(first, w)),
    last: Math.min(a1 - 1, Math.max(last, w)),
  });
  const ownRange: [number, number] | null = m.t ? [Math.max(0, m.t[0] - 0.6), Math.min(takeEnd, m.t[1] + 0.4)] : null;
  const own = ownRange ? clip(ownRange, w, w) : null;
  const ayah = span(a0, a1 - 1, timeOf, takeEnd);
  let range: [number, number] | null;
  let first = a0;
  let last = a1 - 1;
  // The ayah's own length in the take (its clip less the room before and after).
  const recited = ayah ? ayah[1] - ayah[0] - LEAD - TAIL : Infinity;
  if (ayah && (shortAyah(a1 - a0) || recited <= SHORT_SECONDS) && ayah[1] - ayah[0] <= MAX_SECONDS) range = ayah;
  else {
    [first, last] = phraseOf(words, w, ends);
    range = span(first, last, timeOf, takeEnd);
    if (range && range[1] - range[0] > MAX_SECONDS) {
      first = Math.max(first, w - WORDS_BEFORE);
      last = Math.min(last, w + WORDS_AFTER);
      range = span(first, last, timeOf, takeEnd);
    }
  }
  if (!range) {
    if (own) return own;
    const over = across(w, timeOf, takeEnd);
    if (!over) return null;
    // Across where it should have been: the words it should have said there, which is what there is to compare.
    const [before, after] = reachedAround(w, timeOf);
    return clip(over, before ?? first, after ?? last);
  }
  // The mistake isn't in it (the reciter started the ayah again: the times are when the cursor first reached each word):
  // around the mark's own second.
  if (own && m.t && (m.t[0] < range[0] || m.t[1] > range[1])) return own;
  // A skipped word the clip would start after (the first of its phrase or ayah): from the last word reached before it,
  // so the jump over it is heard.
  if (timeOf(w) == null) {
    const [prev] = heardAround(w, timeOf);
    if (prev != null) {
      const from = Math.max(0, prev - AT_LAG - LEAD);
      if (from < range[0]) {
        range = [from, range[1]];
        first = Math.min(first, reachedAround(w, timeOf)[0] ?? first);
      }
    }
  }
  // Still longer than MAX_SECONDS (a slow take, or words the cursor never reached in between): the mark's own second
  // when it has one, else MAX_SECONDS of the range around the mistake's moment (shifted to stay inside it, so it is
  // always the whole MAX_SECONDS and always holds the mistake).
  if (range[1] - range[0] > MAX_SECONDS) {
    if (own) return own;
    const at = momentOf(w, timeOf) ?? range[0];
    const start = Math.min(Math.max(range[0], at - MAX_SECONDS / 2), range[1] - MAX_SECONDS);
    const cut: [number, number] = [start, start + MAX_SECONDS];
    const [f, l] = wordsIn(cut, first, last, timeOf);
    return clip(cut, f, l);
  }
  return clip(range, first, last);
}

/** The part of the take "Your recitation" plays for mark `m`, in seconds (clipOf). */
export function clipRange(
  words: QuranWords,
  m: Mark,
  timeOf: (w: number) => number | null,
  takeEnd: number,
  ends: EndsPhrase = endsPhrase,
): [number, number] | null {
  const c = clipOf(words, m, timeOf, takeEnd, ends);
  return c ? [c.from, c.to] : null;
}

/** The words [first, last] holds that began in these seconds of the take (all of them when none says when it began). */
function wordsIn([from, to]: [number, number], first: number, last: number, timeOf: (w: number) => number | null): [number, number] {
  let f: number | null = null;
  let l: number | null = null;
  for (let i = first; i <= last; i++) {
    const t = timeOf(i);
    if (t == null || t - AT_LAG < from - 0.05 || t - AT_LAG >= to) continue;
    f ??= i;
    l = i;
  }
  return f == null || l == null ? [first, last] : [f, l];
}

/** The nearest words either side of `w` the cursor reached (null for a side with none). */
function reachedAround(w: number, timeOf: (w: number) => number | null): [number | null, number | null] {
  let prev: number | null = null;
  let next: number | null = null;
  for (let i = w - 1; i >= Math.max(0, w - LOOK_AROUND) && prev == null; i--) if (timeOf(i) != null) prev = i;
  for (let i = w + 1; i <= w + LOOK_AROUND && next == null; i++) if (timeOf(i) != null) next = i;
  return [prev, next];
}

/** The nearest words either side of `w` the cursor reached: their times (null for a side with none). */
function heardAround(w: number, timeOf: (w: number) => number | null): [number | null, number | null] {
  let prev: number | null = null;
  let next: number | null = null;
  for (let i = w - 1; i >= Math.max(0, w - LOOK_AROUND) && prev == null; i--) prev = timeOf(i);
  for (let i = w + 1; i <= w + LOOK_AROUND && next == null; i++) next = timeOf(i);
  return [prev, next];
}

/** When word `w` was said: when the cursor reached it, or (skipped) halfway between the words reached either side. */
function momentOf(w: number, timeOf: (w: number) => number | null): number | null {
  const own = timeOf(w);
  if (own != null) return own;
  const [prev, next] = heardAround(w, timeOf);
  return prev != null && next != null ? (prev + next) / 2 : prev ?? next;
}

/**
 * A phrase the cursor never reached (a skipped ayah, Alif Lam Mim): across where it should have been, from the last word
 * it reached before to the first after (or the 2 s on the side it has), the end kept when that is too long.
 */
function across(w: number, timeOf: (w: number) => number | null, takeEnd: number): [number, number] | null {
  const [prev, next] = heardAround(w, timeOf);
  if (prev == null && next == null) return null;
  const end = Math.min(takeEnd, next != null ? next - AT_LAG + TAIL : prev! + AROUND);
  const start = Math.max(0, prev != null ? prev - AT_LAG - LEAD : next! - AT_LAG - LEAD - AROUND, end - MAX_SECONDS);
  return end > start ? [start, end] : null;
}
