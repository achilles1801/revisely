// When Al-Husary (murattal) says each word of an ayah, so Hear it can play a phrase of it (RECITE-36). The times are
// quran.com's, for the recording everyayah.com serves (scripts/build-word-times.py says how they are kept).

import type { QuranWords } from '../recite/quranWords';
import { endsPhrase, MAX_SECONDS, phraseWords, WORDS_AFTER, WORDS_BEFORE, type EndsPhrase } from './phrase';
import { sharesSound } from './sharedSound';

const STEP = 0.02;
/** The voice the times are for, as a saved choice names it (lib/recitation). */
export const TIMED_VOICE = 'husary:murattal';
/**
 * A phrase may be cut only where the times show the reciter stopping this long: in continuous recitation a word's own
 * edges aren't sure, and 2:255's 40th word is a second off (in the lab's copies 26 of 26 such cuts came out right with
 * LEAD and TAIL, levels read; 1 of 4 of the others didn't).
 */
export const CUT_GAP = 0.15;
/** Before a phrase's first word: the times begin 0.04–0.12 s after the sound does. */
export const CUT_LEAD = 0.15;
/** After its last: they end up to 0.2 s before it. */
export const CUT_TAIL = 0.2;

/** Each ayah's line of the file (its place in the mushaf, from 0). */
let lines: string[] | null = null;
let loading: Promise<void> | null = null;
const read = new Map<number, [number, number][] | null>();

/** Load the times (once; nothing waits on them: until then Hear it plays the whole ayah). */
export function loadWordTimes(readAsset: () => Promise<string>): Promise<void> {
  loading ??= readAsset()
    .then((text) => {
      lines = text.split('\n');
      read.clear();
    })
    .catch(() => {
      loading = null;
    });
  return loading;
}

export function setWordTimesForTests(text: string | null): void {
  lines = text == null ? null : text.split('\n');
  loading = null;
  read.clear();
}

/** A line's words: when each starts and ends, in seconds. */
export function decodeTimes(hex: string): [number, number][] {
  const bytes: number[] = [];
  for (let i = 0; i + 1 < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  const out: [number, number][] = [];
  let at = 0;
  let i = 0;
  const next = () => {
    let n = 0;
    while (bytes[i] === 255) {
      n += 255;
      i++;
    }
    n += bytes[i++] ?? 0;
    return n;
  };
  while (i < bytes.length) {
    const start = at + next();
    at = start + next();
    out.push([start * STEP, at * STEP]);
  }
  return out;
}

/** The ayah's words' times (null: none for it, or not loaded). */
export function ayahTimes(words: QuranWords, sura: number, ayah: number): [number, number][] | null {
  if (!lines) return null;
  const index = words.verseIndex(sura, ayah);
  const known = read.get(index);
  if (known !== undefined) return known;
  const hex = lines[index] ?? '';
  const [a0, a1] = words.verseRange(sura, ayah);
  const times = hex ? decodeTimes(hex) : null;
  const ok = times && times.length === a1 - a0 ? times : null;
  read.set(index, ok);
  return ok;
}

/**
 * Where a phrase may end, for both buttons: a pause mark where Al-Husary stops too. An ayah with no times keeps the pause
 * marks alone.
 */
export function endsWhereHeard(words: QuranWords): EndsPhrase {
  return (w) => {
    if (!endsPhrase(w)) return false;
    const r = words.ref(w);
    const [a0] = words.verseRange(r.sura, r.ayah);
    const times = ayahTimes(words, r.sura, r.ayah);
    if (!times) return true;
    const i = w - a0;
    return i + 1 >= times.length || times[i + 1][0] - times[i][1] >= CUT_GAP - 1e-6;
  };
}

/** A fade either side of the words, so a neighbour in the sound is heard going quiet, not cut. */
export const CUT_FADE = 0.1;
/** Words at least, when the ayah has them: never one word alone (Majd, Nov 29 2026: "a few words"). */
export const MIN_WORDS = 3;
/** How far an end may move, in words, to a better place. */
export const END_REACH = 2;

/**
 * A silence this long between two words isn't known to be one. The lab's audio has his pauses up to 2.4 s, all silent; 286
 * edges have 4 to 21 s (27:36 after its 12th word, 18.9), which is most likely him going back over words the times list once.
 * Nothing plays across one, and it isn't a pause of his.
 */
export const UNKNOWN_GAP = 3;

/** The longest Hear it plays of his voice when the words aren't a take's own (an old take's card). */
export const OLD_TAKE_SECONDS = 20;

/** What Hear it plays. */
export interface HearPart {
  voice: string;
  /** Seconds into the ayah's file; null `to`: to its end. Both null: the whole ayah. */
  from: number | null;
  to: number | null;
  /** Not the account's voice: the button names it. */
  other: boolean;
}

/** The words round `w` that no unknown gap parts, in its ayah (all of them when it has no times). */
function stretch(words: QuranWords, w: number): [number, number] {
  const r = words.ref(w);
  const [a0, a1] = words.verseRange(r.sura, r.ayah);
  const times = ayahTimes(words, r.sura, r.ayah);
  const parted = (p: number) => times != null && times[p - a0][0] - times[p - a0 - 1][1] >= UNKNOWN_GAP;
  let lo = w;
  let hi = w;
  while (lo > a0 && !parted(lo)) lo -= 1;
  while (hi < a1 - 1 && !parted(hi + 1)) hi += 1;
  return [lo, hi];
}

/**
 * The words Hear it plays for the mark on word `w`, from the ones Your recitation plays ([first, last]): three at least,
 * and each end moved (two words at most, never past `w`) to one of Al-Husary's pauses, else to an edge where two words
 * don't share a held sound (sharedSound). Where neither is near, the end stays: it's cut mid-flow. An ayah's own start and
 * end are pauses.
 */
export function hearWords(words: QuranWords, first: number, last: number, w = first): [number, number] {
  const r = words.ref(first);
  const [a0, a1] = words.verseRange(r.sura, r.ayah);
  const end = a1 - 1;
  const at = Math.min(Math.max(w, a0), end);
  const [lo, hi] = stretch(words, at);
  let f = Math.max(lo, Math.min(first, at));
  let l = Math.min(hi, Math.max(last, at));
  const size = Math.min(MIN_WORDS, hi - lo + 1);
  while (l - f + 1 < size) {
    if (f > lo && (at - f <= l - at || l === hi)) f -= 1;
    else l += 1;
  }
  const times = ayahTimes(words, r.sura, r.ayah);
  // An edge is the place before word `p`: the ayah's start, one of his pauses, one where no sound is shared, or neither.
  const gap = (p: number) => (times == null ? 0 : times[p - a0][0] - times[p - a0 - 1][1]);
  const pause = (p: number) => p <= a0 || p > end || (gap(p) >= CUT_GAP - 1e-6 && gap(p) < UNKNOWN_GAP);
  const clean = (p: number) => p <= a0 || p > end || !sharesSound(words.uthmani(p - 1), words.uthmani(p));
  // The nearest good edge to `from`, at most END_REACH words off, within [lo, hi]; of two as near, the outer one first.
  const nearest = (from: number, lo: number, hi: number, outer: -1 | 1, good: (p: number) => boolean) => {
    for (let d = 0; d <= END_REACH; d++) for (const p of d === 0 ? [from] : [from + outer * d, from - outer * d]) if (p >= lo && p <= hi && good(p)) return p;
    return null;
  };
  // Each end moves for the better: a pause, else a clean edge, else it stays. Neither comes closer than three words.
  // One already beside an unknown gap stays: what is next in the recording isn't the next word.
  const parted = (p: number) => p > a0 && p <= end && gap(p) >= UNKNOWN_GAP;
  const move = (from: number, lo: number, hi: number, outer: -1 | 1) => parted(from) ? from : nearest(from, lo, hi, outer, pause) ?? nearest(from, lo, hi, outer, clean) ?? from;
  // The start's edge is the place before `f`; the end's is the place after `l`, that is before l + 1.
  f = move(f, lo, Math.min(at, l - size + 1), -1);
  l = move(l + 1, Math.max(at + 1, f + size), hi + 1, 1) - 1;
  return [f, l];
}

/**
 * The words Hear it plays for the mark on word `w` when nothing of the take says which (a take kept before its marks' own
 * phrases were, or a mark the take has no clip for): the phrase (phraseWords), at most MAX_SECONDS of Al-Husary's voice. A longer
 * one is the mistake with WORDS_BEFORE words before and WORDS_AFTER after it, as in a take (RECITE-18).
 */
export function hearSpan(words: QuranWords, w: number, ends: EndsPhrase): [number, number] {
  const phrase = phraseWords(words, w, ends);
  const [lo, hi] = stretch(words, w);
  const [first, last] = [Math.max(lo, phrase[0]), Math.min(hi, phrase[1])];
  const r = words.ref(w);
  const [a0] = words.verseRange(r.sura, r.ayah);
  const times = ayahTimes(words, r.sura, r.ayah);
  if (!times || times[last - a0][1] - times[first - a0][0] <= MAX_SECONDS) return [first, last];
  let f = Math.max(first, w - WORDS_BEFORE);
  let l = Math.min(last, w + WORDS_AFTER);
  // Eight of his words can be long themselves: the farther end comes in until it fits, three words at least.
  while (l - f + 1 > MIN_WORDS && times[l - a0][1] - times[f - a0][0] > MAX_SECONDS) {
    if (w - f >= l - w) f += 1;
    else l -= 1;
  }
  return [f, l];
}

/**
 * Words [f, l] brought within `limit` seconds of his voice, the mistake `w` in them and three words at least. Its end comes
 * in first, to the last word before the limit that shares no sound with the next; where there is none, its start too, to
 * the earliest such edge. With no such words, as they were.
 */
export function within(words: QuranWords, f: number, l: number, w: number, limit: number): [number, number] {
  const r = words.ref(f);
  const [a0, a1] = words.verseRange(r.sura, r.ayah);
  const times = ayahTimes(words, r.sura, r.ayah);
  if (!times) return [f, l];
  const size = Math.min(MIN_WORDS, a1 - a0);
  const heard = (x: number, y: number) =>
    times[y - a0][1] + (y === a1 - 1 ? 0 : CUT_TAIL) - (x === a0 ? 0 : Math.max(0, times[x - a0][0] - CUT_LEAD));
  const clean = (p: number) => p <= a0 || p >= a1 || !sharesSound(words.uthmani(p - 1), words.uthmani(p));
  if (heard(f, l) <= limit) return [f, l];
  for (let x = f; x <= w; x++) {
    if (x > f && !clean(x)) continue;
    for (let y = l; y >= Math.max(w, x + size - 1); y--) if ((y === l || clean(y + 1)) && heard(x, y) <= limit) return [x, y];
  }
  return [f, l];
}

/**
 * The reciter saying words [first, last] of one ayah: the whole ayah in the account's voice when those are all its words;
 * else Al-Husary's, cut at the words' times. An ayah with no times: the whole of it, in the account's voice, as before.
 */
export function hearPart(words: QuranWords, voice: string, first: number, last: number, w?: number, limit?: number): HearPart {
  const r = words.ref(first);
  const [a0, a1] = words.verseRange(r.sura, r.ayah);
  const whole: HearPart = { voice, from: null, to: null, other: false };
  if (first <= a0 && last >= a1 - 1) return whole;
  const times = ayahTimes(words, r.sura, r.ayah);
  if (!times) return whole;
  const moved = hearWords(words, first, last, w);
  const at = Math.min(Math.max(w ?? first, moved[0]), moved[1]);
  const [from, to] = limit == null ? moved : within(words, ...moved, at, limit);
  if (from <= a0 && to >= a1 - 1) return whole;
  const f = Math.max(0, from - a0);
  const l = Math.min(times.length - 1, to - a0);
  return {
    voice: TIMED_VOICE,
    from: f === 0 ? 0 : Math.max(0, times[f][0] - CUT_LEAD),
    to: l === times.length - 1 ? null : times[l][1] + CUT_TAIL,
    other: voice !== TIMED_VOICE,
  };
}
