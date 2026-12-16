// Which of a reciter's words Hear it plays, and where it cuts the ayah (RECITE-36).
import { readFileSync } from 'fs';
import { join } from 'path';
import { quranWords } from '../../recite/__fixtures__/quranWords';
import { getSurahDisplay } from '../../quranData';
import type { Mark } from '../contract';
import { clipOf, endsPhrase, MAX_SECONDS, phraseWords, WORDS_AFTER, WORDS_BEFORE } from '../phrase';
import { ayahTimes, CUT_GAP, CUT_LEAD, CUT_TAIL, decodeTimes, END_REACH, endsWhereHeard, hearPart, hearSpan, hearWords, MIN_WORDS, OLD_TAKE_SECONDS, setWordTimesForTests, TIMED_VOICE, UNKNOWN_GAP } from '../wordTimes';
import { sharesSound } from '../sharedSound';

const words = quranWords();
const word = (s: number, a: number, p: number) => words.verseFirstWord(s, a) + p - 1;
const file = readFileSync(join(__dirname, '../../../data/wordTimesHusary.dat'), 'utf8');

/** An ayah's line: words given as [start, end] in hundredths of a second. */
function line(times: [number, number][]): string {
  const bytes: number[] = [];
  let at = 0;
  for (const [a, b] of times) {
    for (let steps of [a / 2 - at, b / 2 - a / 2]) {
      while (steps >= 255) {
        bytes.push(255);
        steps -= 255;
      }
      bytes.push(steps);
    }
    at = b / 2;
  }
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** The file with one ayah's times: each word half a second, and a second's stop after the words `stops` (1-based). */
function only(s: number, a: number, stops: number[]): string {
  const lines: string[] = Array(6236).fill('');
  const [a0, a1] = words.verseRange(s, a);
  const times: [number, number][] = [];
  let t = 10;
  for (let i = 0; i < a1 - a0; i++) {
    times.push([t, t + 50]);
    t += 50 + (stops.includes(i + 1) ? 100 : 0);
  }
  lines[words.verseIndex(s, a)] = line(times);
  return lines.join('\n');
}

afterEach(() => setWordTimesForTests(null));

/** The words round `w` that no gap of 3 s or more parts (the test's own reckoning, not the code's). */
function unparted(t: [number, number][], a0: number, w: number): [number, number] {
  const parts: number[][] = [[0]];
  for (let i = 1; i < t.length; i++) (t[i][0] - t[i - 1][1] >= UNKNOWN_GAP ? parts[parts.push([]) - 1] : parts[parts.length - 1]).push(i);
  const mine = parts.find((x) => x.includes(w - a0))!;
  return [a0 + mine[0], a0 + mine[mine.length - 1]];
}

describe('the file', () => {
  it('a line an ayah; an ayah with times has one for each of its words, in order', () => {
    const lines = file.trimEnd().split('\n');
    expect(file.split('\n').length).toBe(6237);
    setWordTimesForTests(file);
    let have = 0;
    for (let s = 1; s <= 114; s++) {
      for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) {
        const times = ayahTimes(words, s, a);
        if (!lines[words.verseIndex(s, a)]) {
          expect(times).toBeNull();
          continue;
        }
        have += 1;
        expect(times).not.toBeNull();
        times!.forEach(([from, to], i) => {
          expect(to).toBeGreaterThanOrEqual(from);
          if (i > 0) expect(from).toBeGreaterThanOrEqual(times![i - 1][1] - 1e-9);
        });
      }
    }
    expect(have).toBeGreaterThan(700);
  });

  it('1:1 is as quran.com has it for Al-Husary, to 20 ms', () => {
    setWordTimesForTests(file);
    const times = ayahTimes(words, 1, 1)!;
    expect(times).toHaveLength(4);
    [[0.05, 0.51], [0.52, 1.18], [1.19, 2.34], [2.35, 4.48]].forEach(([from, to], i) => {
      expect(Math.abs(times[i][0] - from)).toBeLessThanOrEqual(0.021);
      expect(Math.abs(times[i][1] - to)).toBeLessThanOrEqual(0.021);
    });
  });

  it('a long silence and a long word keep their length (more than 255 steps)', () => {
    expect(decodeTimes(line([[10, 60], [1000, 2400]]))).toEqual([[0.1, 0.6], [10, 24]].map((p) => p.map((v) => expect.closeTo(v))));
  });

  it('a line that doesn’t hold every word of its ayah is no times at all', () => {
    const lines: string[] = Array(6236).fill('');
    lines[words.verseIndex(2, 255)] = line([[10, 60], [70, 90]]);
    setWordTimesForTests(lines.join('\n'));
    expect(ayahTimes(words, 2, 255)).toBeNull();
  });
});

describe('where a phrase ends', () => {
  it('at a pause mark where the times show a stop, and not where they run on', () => {
    // 2:255: ۚ after its 7th and 12th words. Al-Husary stops at the 12th only.
    setWordTimesForTests(only(2, 255, [12]));
    const ends = endsWhereHeard(words);
    expect(ends(word(2, 255, 7))).toBe(false);
    expect(ends(word(2, 255, 12))).toBe(true);
    expect(phraseWords(words, word(2, 255, 3), ends)).toEqual([word(2, 255, 1), word(2, 255, 12)]);
    // A stop where there is no pause mark is not an end.
    expect(ends(word(2, 255, 9))).toBe(false);
  });

  it('an ayah with no times keeps its pause marks, and nothing loaded does too', () => {
    const at = word(2, 255, 7);
    expect(endsWhereHeard(words)(at)).toBe(endsPhrase(at));
    setWordTimesForTests(only(3, 7, [5]));
    expect(endsWhereHeard(words)(at)).toBe(true);
  });

  it('Your recitation’s words are the same ones: its clip runs on to the same end', () => {
    setWordTimesForTests(only(2, 255, [12]));
    const ends = endsWhereHeard(words);
    const m: Mark = { id: 'm', w: word(2, 255, 3), ayah: [2, 255], kind: 'word', sure: 'clear' };
    const timeOf = (w: number) => (w - word(2, 255, 1)) * 0.6 + 2;
    const clip = clipOf(words, m, timeOf, 60, ends)!;
    expect([clip.first, clip.last]).toEqual([word(2, 255, 1), word(2, 255, 12)]);
    // As before, at every pause mark, without the times.
    const before = clipOf(words, m, timeOf, 60)!;
    expect([before.first, before.last]).toEqual([word(2, 255, 1), word(2, 255, 7)]);
    expect(clip.to).toBeGreaterThan(before.to);
  });
});

describe('what Hear it plays', () => {
  const all = (s: number, a: number): [number, number] => [words.verseRange(s, a)[0], words.verseRange(s, a)[1] - 1];

  it('all of an ayah’s words: the ayah whole, in the account’s own voice, times or none', () => {
    const whole = { voice: 'alafasy:murattal', from: null, to: null, other: false };
    expect(hearPart(words, 'alafasy:murattal', ...all(2, 6))).toEqual(whole);
    setWordTimesForTests(only(2, 6, []));
    expect(hearPart(words, 'alafasy:murattal', ...all(2, 6))).toEqual(whole);
  });

  it('a phrase: Al-Husary’s, from a little before its first word to a little after its last, named when it isn’t the voice', () => {
    setWordTimesForTests(only(2, 255, [7, 12]));
    const times = ayahTimes(words, 2, 255)!;
    const part = hearPart(words, 'alafasy:murattal', word(2, 255, 8), word(2, 255, 12));
    expect(part).toMatchObject({ voice: TIMED_VOICE, other: true });
    expect(part.from).toBeCloseTo(times[7][0] - CUT_LEAD);
    expect(part.to).toBeCloseTo(times[11][1] + CUT_TAIL);
    expect(hearPart(words, TIMED_VOICE, word(2, 255, 8), word(2, 255, 12)).other).toBe(false);
  });

  it('a phrase that begins the ayah starts with the file, one that ends it plays to its end', () => {
    setWordTimesForTests(only(2, 255, [7, 12]));
    expect(hearPart(words, TIMED_VOICE, word(2, 255, 1), word(2, 255, 7))).toMatchObject({ from: 0 });
    expect(hearPart(words, TIMED_VOICE, word(2, 255, 48), word(2, 255, 50)).to).toBeNull();
  });

  it('an ayah with no times plays whole, in the account’s voice, as before', () => {
    expect(hearPart(words, 'alafasy:murattal', word(2, 255, 8), word(2, 255, 12))).toEqual({ voice: 'alafasy:murattal', from: null, to: null, other: false });
  });

  describe('the words it plays, and where it ends (Majd, Nov 29 2026)', () => {
    // 2:255 has 50 words. Stops in the file are after these words; the rest run on.
    const at = (p: number) => word(2, 255, p);
    const span = (first: number, last: number, w = first) => hearWords(words, at(first), at(last), at(w)).map((x) => x - at(1) + 1);

    it('never fewer than three words when the ayah has them, round the mistake', () => {
      setWordTimesForTests(only(2, 255, []));
      for (const w of [1, 2, 25, 49, 50]) {
        const [f, l] = span(w, w, w);
        expect(l - f + 1).toBeGreaterThanOrEqual(MIN_WORDS);
        expect(f).toBeLessThanOrEqual(w);
        expect(l).toBeGreaterThanOrEqual(w);
      }
      // An ayah of two words has two.
      setWordTimesForTests(only(103, 1, []));
      expect(hearWords(words, word(103, 1, 1), word(103, 1, 1)).map((x) => x - word(103, 1, 1) + 1)).toEqual([1, 1]);
    });

    it('one word alone becomes three, and whatever sits around the mistake', () => {
      setWordTimesForTests(only(2, 255, []));
      expect(hearWords(words, at(10), at(10), at(10))[1] - hearWords(words, at(10), at(10), at(10))[0] + 1).toBeGreaterThanOrEqual(3);
    });

    it('a pause of his within two words of an end is the end, the nearest of them', () => {
      setWordTimesForTests(only(2, 255, [6, 14]));
      // Words 5–15: the start's edge is before 5, and the pause before 7 (after word 6) is two words in.
      expect(span(5, 15, 10)).toEqual([7, 14]);
      setWordTimesForTests(only(2, 255, [3, 8, 14, 17]));
      // Both within two words of the start: the nearer wins.
      expect(span(5, 15, 10)[0]).toBe(4);
    });

    it('a pause three words off is too far, and the end stays mid-flow or on a clean edge', () => {
      setWordTimesForTests(only(2, 255, [1, 20]));
      const [f, l] = span(5, 15, 10);
      expect(f).toBeGreaterThanOrEqual(3);
      expect(f).toBeLessThanOrEqual(7);
      expect(l).toBeGreaterThanOrEqual(13);
      expect(l).toBeLessThanOrEqual(17);
    });

    it('an end never moves past the mistake', () => {
      setWordTimesForTests(only(2, 255, [9]));
      // The pause (before word 10) is two words in from the start's edge, but the mistake is word 8.
      expect(span(9, 15, 9)[0]).toBeLessThanOrEqual(9);
      expect(span(8, 15, 8)[0]).toBeLessThanOrEqual(8);
      setWordTimesForTests(only(2, 255, [12]));
      expect(span(5, 13, 13)[1]).toBeGreaterThanOrEqual(13);
    });

    it('where two words share a held sound the end moves to a clean edge, else stays', () => {
      // 36:13: word 2 ends in m before word 3's m (لَهُم مَّثَلًا): one m, said twice.
      const a = word(36, 13, 2);
      expect(sharesSound(words.uthmani(a), words.uthmani(a + 1))).toBe(true);
      setWordTimesForTests(only(36, 13, []));
      const [f, l] = hearWords(words, word(36, 13, 3), word(36, 13, 6), word(36, 13, 4));
      // The start's edge (before word 3) shares a sound: it moves.
      expect(f).not.toBe(word(36, 13, 3));
      expect(l - f + 1).toBeGreaterThanOrEqual(MIN_WORDS);
    });
  });

  it('with nothing from the take, the phrase, but never more than 15 seconds of his voice: the mistake and words around it', () => {
    // 2:255 at half a second a word, with no stop of his anywhere: one phrase, 25 s.
    setWordTimesForTests(only(2, 255, []));
    const w = word(2, 255, 10);
    const [first, last] = hearSpan(words, w, endsWhereHeard(words));
    expect([first, last]).toEqual([w - WORDS_BEFORE, w + WORDS_AFTER]);
    const times = ayahTimes(words, 2, 255)!;
    const a0 = words.verseRange(2, 255)[0];
    expect(times[last - a0][1] - times[first - a0][0]).toBeLessThanOrEqual(MAX_SECONDS);
    // Within 15 s it is the phrase as it was (he stops after its 7th word, where there is a pause mark).
    setWordTimesForTests(only(2, 255, [7]));
    const at = word(2, 255, 3);
    const [f, l] = phraseWords(words, at, endsWhereHeard(words));
    expect(hearSpan(words, at, endsWhereHeard(words))).toEqual([f, l]);
    expect([f, l]).toEqual([word(2, 255, 1), word(2, 255, 7)]);
    // An ayah with no times has no length to judge by: the phrase.
    setWordTimesForTests(null);
    expect(hearSpan(words, w, endsWhereHeard(words))).toEqual(phraseWords(words, w, endsWhereHeard(words)));
  });

  it('every timed ayah, every word: never more than 15 seconds of his voice when the take says nothing', () => {
    setWordTimesForTests(file);
    const ends = endsWhereHeard(words);
    let long = 0;
    const over: string[] = [];
    for (let s = 1; s <= 114; s++) {
      for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) {
        const times = ayahTimes(words, s, a);
        if (!times) continue;
        const [a0, a1] = words.verseRange(s, a);
        for (let w = a0; w < a1; w++) {
          const [first, last] = hearSpan(words, w, ends);
          expect([first <= w, last >= w]).toEqual([true, true]);
          if (phraseWords(words, w, ends)[1] - phraseWords(words, w, ends)[0] > 8) long += 1;
          const secs = times[last - a0][1] - times[first - a0][0];
          // Three words can't be cut further, however long he holds them.
          if (last - first + 1 > MIN_WORDS && secs > MAX_SECONDS) over.push(`${s}:${a} ${w - a0 + 1}`);
        }
      }
    }
    expect(over).toEqual([]);
    expect(long).toBeGreaterThan(1000);
  });

  describe('an old take’s words: 20 seconds of his voice at most (the orchestrator, Nov 30 2026)', () => {
    const secs = (s: number, a: number, p: { from: number | null; to: number | null }) => (p.to ?? ayahTimes(words, s, a)!.at(-1)![1]) - p.from!;

    // 27:36 has 18.9 s the times don't account for after its 12th word. Across it these were 43.0, 43.0 and 37.1 s.
    it.each([
      ['27:36 word 11, was 43 s', 11, 7, 14],
      ['27:36 word 12, was 43 s', 12, 8, 15],
      ['27:36 word 13, was 37 s', 13, 12, 14],
    ])('%s: nothing plays across the gap', (_, w, first, last) => {
      setWordTimesForTests(file);
      const at = (p: number) => word(27, 36, p);
      const t = ayahTimes(words, 27, 36)!;
      expect(t[12][0] - t[11][1]).toBeGreaterThan(UNKNOWN_GAP);
      const part = hearPart(words, TIMED_VOICE, at(first), at(last), at(w), OLD_TAKE_SECONDS);
      expect(secs(27, 36, part)).toBeLessThanOrEqual(OLD_TAKE_SECONDS);
      const [from, to] = [part.from!, part.to ?? t[t.length - 1][1]];
      expect(w <= 12 ? to <= t[11][1] + CUT_TAIL + 1e-6 : from >= t[12][0] - CUT_LEAD - 1e-6).toBe(true);
      // The mistake is whole in it.
      expect([from <= t[w - 1][0], to >= t[w - 1][1]]).toEqual([true, true]);
    });

    it('an end beside an unknown gap stays there, and none is moved to one', () => {
      // 2:255, half a second a word, no stop of his, and 5 s unaccounted for after word 14.
      const lines: string[] = Array(6236).fill('');
      const t: [number, number][] = Array.from({ length: 50 }, (_, i) => [10 + i * 50 + (i >= 14 ? 500 : 0), 60 + i * 50 + (i >= 14 ? 500 : 0)]);
      lines[words.verseIndex(2, 255)] = line(t);
      setWordTimesForTests(lines.join('\n'));
      const at = (p: number) => word(2, 255, p);
      expect(hearWords(words, at(10), at(14), at(12))[1]).toBe(at(14));
      expect(hearWords(words, at(15), at(20), at(17))[0]).toBe(at(15));
      // A clean end within two words of the gap: where it is, not at the gap.
      const q = [13, 12].find((p) => !sharesSound(words.uthmani(at(p)), words.uthmani(at(p + 1))))!;
      expect(hearWords(words, at(6), at(q), at(9))[1]).toBe(at(q));
    });

    it('no word of the Qur’an, live card or old take, plays across an unknown gap', () => {
      setWordTimesForTests(file);
      const ends = endsWhereHeard(words);
      const across: string[] = [];
      const lost: string[] = [];
      let gaps = 0;
      for (let s = 1; s <= 114; s++) {
        for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) {
          const t = ayahTimes(words, s, a);
          if (!t) continue;
          const [a0, a1] = words.verseRange(s, a);
          const big = t.map((x, i) => i > 0 && x[0] - t[i - 1][1] >= UNKNOWN_GAP);
          gaps += big.filter(Boolean).length;
          if (!big.some(Boolean)) continue;
          for (let w = a0; w < a1; w++) {
            for (const [x, y] of [hearSpan(words, w, ends), [Math.max(a0, w - 6), Math.min(a1 - 1, w + 6)]]) {
              const part = hearPart(words, TIMED_VOICE, x, y, w, OLD_TAKE_SECONDS);
              if (part.from == null) continue;
              if (part.from > t[w - a0][0] + 1e-6 || (part.to ?? Infinity) < t[w - a0][1] - 1e-6) lost.push(`${s}:${a} ${w - a0 + 1}`);
              for (let i = 1; i < t.length; i++) if (big[i] && part.from < t[i - 1][1] && (part.to ?? Infinity) > t[i][0]) across.push(`${s}:${a} ${w - a0 + 1}`);
            }
          }
        }
      }
      expect(across).toEqual([]);
      // The mistaken word itself always plays, whole.
      expect(lost).toEqual([]);
      expect(gaps).toBeGreaterThan(400);
    });

    it('every timed ayah, every word: 20 s, or no words with clean edges are within it', () => {
      setWordTimesForTests(file);
      const ends = endsWhereHeard(words);
      const none: string[] = [];
      const missed: string[] = [];
      for (let s = 1; s <= 114; s++) {
        for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) {
          const times = ayahTimes(words, s, a);
          if (!times) continue;
          const [a0, a1] = words.verseRange(s, a);
          for (let w = a0; w < a1; w++) {
            const span = hearSpan(words, w, ends);
            const part = hearPart(words, TIMED_VOICE, ...span, w, OLD_TAKE_SECONDS);
            if (part.from == null || secs(s, a, part) <= OLD_TAKE_SECONDS) continue;
            // Every other choice of words, tried one by one: none is within 20 s with clean edges.
            const [f, l] = hearWords(words, ...span, w);
            for (let x = f; x <= w; x++) {
              for (let y = Math.max(w, x + MIN_WORDS - 1); y <= l; y++) {
                const edges = (x === f || !sharesSound(words.uthmani(x - 1), words.uthmani(x))) && (y === l || !sharesSound(words.uthmani(y), words.uthmani(y + 1)));
                const heard = times[y - a0][1] + (y === a1 - 1 ? 0 : CUT_TAIL) - (x === a0 ? 0 : times[x - a0][0] - CUT_LEAD);
                if (edges && heard <= OLD_TAKE_SECONDS) missed.push(`${s}:${a} ${w - a0 + 1} could play ${x - a0 + 1}-${y - a0 + 1}`);
              }
            }
            none.push(`${s}:${a} ${w - a0 + 1} ${secs(s, a, part).toFixed(1)}`);
          }
        }
      }
      if (process.env.SHOW_NONE) console.log(`NONE ${none.length}: ${none.sort((x, y) => Number(y.split(' ')[2]) - Number(x.split(' ')[2])).slice(0, 12).join('; ')}`);
      expect(missed).toEqual([]);
      expect(none.length).toBeLessThan(60);
    });
  });

  it('an ayah’s end is a pause, even where its last word and the next ayah’s first share a sound (لِّلْمُتَّقِينَ | ٱلَّذِينَ)', () => {
    setWordTimesForTests(only(2, 2, []));
    const a1 = words.verseRange(2, 2)[1];
    const [, l] = hearWords(words, a1 - 3, a1 - 1, a1 - 1);
    expect(l).toBe(a1 - 1);
    const part = hearPart(words, TIMED_VOICE, a1 - 3, a1 - 1, a1 - 1);
    expect(part.to).toBeNull();
    // And a start at the ayah's first word is the file's start: no cut, whatever the ayah before ends with.
    const a0 = words.verseRange(2, 3)[0];
    setWordTimesForTests(only(2, 3, []));
    expect(hearWords(words, a0, a0 + 3, a0 + 1)[0]).toBe(a0);
  });

  it('every timed ayah, every word: inside its ayah, round the mistake, three words, and moved only for the better', () => {
    setWordTimesForTests(file);
    let checked = 0;
    let atPause = 0;
    let atClean = 0;
    let stuck = 0;
    for (let s = 1; s <= 114; s++) {
      for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) {
        const times = ayahTimes(words, s, a);
        if (!times || times.length < 4) continue;
        const [a0, a1] = words.verseRange(s, a);
        const pause = (p: number) => p <= a0 || p >= a1 || times[p - a0][0] - times[p - a0 - 1][1] >= CUT_GAP - 1e-6;
        const clean = (p: number) => p <= a0 || p >= a1 || !sharesSound(words.uthmani(p - 1), words.uthmani(p));
        for (let w = a0; w < a1; w++) {
          const [lo, hi] = unparted(times, a0, w);
          const first = Math.max(lo, w - 4);
          const last = Math.min(hi, w + 3);
          const [f, l] = hearWords(words, Math.max(a0, w - 4), Math.min(a1 - 1, w + 3), w);
          checked += 1;
          expect([f >= lo, l <= hi, f <= w, l >= w, l - f + 1 >= Math.min(MIN_WORDS, hi - lo + 1)]).toEqual([true, true, true, true, true]);
          // Moves of at most two words.
          expect(Math.abs(f - first)).toBeLessThanOrEqual(END_REACH);
          expect(Math.abs(l - last)).toBeLessThanOrEqual(END_REACH);
          // Each end: where it could be better (a pause, or a clean edge) within two words, it is.
          if (pause(f)) atPause += 1;
          else if (clean(f)) atClean += 1;
          else stuck += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(5000);
    // Nearly every end is somewhere better than mid-flow with a shared sound.
    expect(stuck / checked).toBeLessThan(0.02);
    expect(atPause + atClean).toBeGreaterThan(checked * 0.98);
  });

  it('every cut of every timed ayah is inside it, and holds its words', () => {
    setWordTimesForTests(file);
    const ends = endsWhereHeard(words);
    let cuts = 0;
    for (let s = 1; s <= 114; s++) {
      for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) {
        const times = ayahTimes(words, s, a);
        if (!times) continue;
        const [a0, a1] = words.verseRange(s, a);
        for (let w = a0; w < a1; w++) {
          const phrase = phraseWords(words, w, ends);
          const [lo, hi] = unparted(times, a0, w);
          const [first, last] = [Math.max(lo, phrase[0]), Math.min(hi, phrase[1])];
          expect(first).toBeLessThanOrEqual(w);
          expect(last).toBeGreaterThanOrEqual(w);
          const part = hearPart(words, TIMED_VOICE, first, last, w);
          if (part.from == null) continue;
          cuts += 1;
          expect(part.from).toBeLessThanOrEqual(times[first - a0][0]);
          if (part.to != null) expect(part.to).toBeGreaterThanOrEqual(times[last - a0][1]);
          // Only where the times show a stop: the words either side aren't in it but for a short piece.
          if (first > a0) expect(times[first - a0][0] - times[first - a0 - 1][1]).toBeGreaterThanOrEqual(CUT_GAP - 0.021);
          if (last < a1 - 1) expect(times[last - a0 + 1][0] - times[last - a0][1]).toBeGreaterThanOrEqual(CUT_GAP - 0.021);
        }
      }
    }
    expect(cuts).toBeGreaterThan(1000);
  });
});
