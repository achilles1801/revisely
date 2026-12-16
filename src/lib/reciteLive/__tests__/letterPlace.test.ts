// [RECITE-37] Which letter of its word a mark is on, against the phonetizer's own map (the fixture's `source`): found or not,
// never a wrong letter, and never the same letter on both sides of the card. The whole Qur'an was run when it was made
// (675,717 slips: harakat 99.7%, letters 99.3%, a shadda 90.1%, a vowel dropped 100% found, none on a wrong letter).
import fs from 'fs';
import path from 'path';
import { letterClusters, letterSides, signAlone, slipLetter, slipLetters } from '../letterPlace';
import { AMIRI_INK, hasHarakat } from '../../../theme/v2';

const words = require('../../recite/__fixtures__/quranWords').quranWords();
const slips = (JSON.parse(fs.readFileSync(path.join(__dirname, '../__fixtures__/slips.json'), 'utf8')) as { slips: [number, number, number, string, string, string, string, number | null][] }).slips;
const wordAt = (s: number, a: number, w: number): string => words.uthmani(words.verseFirstWord(s, a) + w);
const slipOf = (kind: string, expected: string, heard: string) => (kind === 'dropped' ? null : { expected, heard });
const text = (...points: number[]) => String.fromCodePoint(...points);
const points = (x: string) => [...x].map((c) => c.codePointAt(0)!.toString(16)).join(' ');

describe('[RECITE-37] the letter a mark is on', () => {
  it('is the right one or none, in every kind of slip', () => {
    const found: Record<string, number> = {};
    const wrong: unknown[] = [];
    for (const [s, a, w, kind, expected, heard, spelled, truth] of slips) {
      const at = slipLetter(wordAt(s, a, w), spelled, slipOf(kind, expected, heard));
      if (at == null) continue;
      found[kind] = (found[kind] ?? 0) + 1;
      if (at !== truth) wrong.push([s, a, w, kind, expected, heard, at, truth]);
    }
    expect(wrong).toEqual([]);
    expect(found).toEqual({ haraka: 450, letter: 350, shadda: 150, dropped: 120 });
  });

  it('is found for the two marks Majd tapped on Nov 29 (18:29 and 18:33)', () => {
    const first29 = words.verseFirstWord(18, 29);
    const first33 = words.verseFirstWord(18, 33);
    const find = (from: number, letter: string) => {
      let w = from;
      while (!words.uthmani(w).includes(letter)) w++;
      return words.uthmani(w) as string;
    };
    // The garden's two: a kasra heard for the fatha on its ta, as the engine spelled it.
    const jannatayn = find(first33, text(0x62c, 0x64e, 0x646));
    const j = slipLetter(jannatayn, text(0x644, 0x62c, 0x64e, 0x646, 0x651, 0x64e, 0x62a, 0x650, 0x64a, 0x646, 0x650), { expected: text(0x64e), heard: text(0x650) });
    expect(letterClusters(jannatayn)[j!]).toBe(text(0x62a, 0x64e));
    // The faces: a damma heard for the fatha on its ha.
    const wujuh = find(first29, text(0x648, 0x64f, 0x62c));
    const u = slipLetter(wujuh, text(0x644, 0x648, 0x64f, 0x62c, 0x648, 0x647, 0x64f), { expected: text(0x64e), heard: text(0x64f) });
    expect(letterClusters(wujuh)[u!]).toBe(text(0x647, 0x64e));
  });

  it('isn’t guessed: nothing heard, or two letters it could be, finds none', () => {
    const word = text(0x645, 0x64e, 0x645, 0x64e);
    expect(slipLetter(word, undefined, { expected: text(0x64e), heard: text(0x650) })).toBeNull();
    const both = text(0x645, 0x650, 0x645, 0x650);
    expect(slipLetters(word, both, { expected: text(0x64e), heard: text(0x650) })).toEqual([0, 1]);
    expect(slipLetter(word, both, { expected: text(0x64e), heard: text(0x650) })).toBeNull();
  });

  it('2:72’s hamza with no seat is a letter of its own', () => {
    const word = wordAt(2, 72, 3);
    const letters = letterClusters(word);
    const at = slipLetter(word, text(0x641, 0x64e, 0x62f, 0x651, 0x627, 0x631, 0x64e, 0x639, 0x62a, 0x64f, 0x645), { expected: text(0x621), heard: text(0x639) });
    expect(letters[at!].startsWith(text(0x654))).toBe(true);
    expect(letterSides(word, at!, { expected: text(0x621), heard: text(0x639) })!.should.letter).toBe(text(0x621, 0x652));
  });
});

describe('[RECITE-37] the letter as it was heard, beside it as it should be', () => {
  it('never shows the same on both sides, nor a sign of the letters around it', () => {
    const same: unknown[] = [];
    const stray: unknown[] = [];
    for (const [s, a, w, kind, expected, heard, spelled] of slips) {
      const word = wordAt(s, a, w);
      const at = slipLetter(word, spelled, slipOf(kind, expected, heard));
      if (at == null) continue;
      const sides = letterSides(word, at, slipOf(kind, expected, heard));
      if (!sides || sides.should.letter === sides.heard.letter) same.push([s, a, w, kind, expected, heard]);
      // Pause marks, the dagger alif, the madda, a small meem, waw or ya, a tatweel: none on a letter alone.
      for (const side of sides ? [sides.should, sides.heard] : []) {
        if (/[ـٰٓۖ-ۜ۟-۪ۨ-ۭ]/.test(side.letter)) stray.push(points(side.letter));
        if ([...side.letter].filter((c) => !hasHarakat(c) && c !== '‍').length !== 1) stray.push(points(side.letter));
      }
    }
    expect(same).toEqual([]);
    expect(stray).toEqual([]);
  });

  const sides = (word: string, at: number, expected: string, heard: string | null) => {
    const x = letterSides(word, at, heard == null ? null : { expected, heard })!;
    return [points(x.heard.letter), points(x.should.letter)];
  };

  it('a haraka; a tanween keeps its tanween; a shadda goes; a vowel dropped is a sukun', () => {
    expect(sides(text(0x62a, 0x64e), 0, text(0x64e), text(0x650))).toEqual(['62a 650', '62a 64e']);
    expect(sides(text(0x628, 0x64c), 0, text(0x64f), text(0x64e))).toEqual(['628 64b', '628 64c']);
    expect(sides(text(0x646, 0x651, 0x64e), 0, text(0x646, 0x651), text(0x646))).toEqual(['646 64e', '646 651 64e']);
    expect(sides(text(0x647, 0x64e), 0, text(0x64e), null)).toEqual(['647 652', '647 64e']);
  });

  it('a hamza’s seat, a ta marbuta and a bare hamza give the heard letter itself, with the same haraka', () => {
    expect(sides(text(0x623, 0x64e), 0, text(0x621), text(0x639))).toEqual(['639 64e 200d', '623 64e']);
    expect(sides(text(0x625, 0x650), 0, text(0x621), text(0x64a))).toEqual(['64a 650', '625 650']);
    expect(sides(text(0x629, 0x64b), 0, text(0x62a), text(0x637))).toEqual(['637 64b', '629 64b']);
    expect(sides(text(0x640, 0x654, 0x64e), 0, text(0x621), text(0x639))).toEqual(['639 64e 200d', '621 64e']);
    expect(sides(text(0x636, 0x652), 0, text(0x636), text(0x638))).toEqual(['638 652', '636 652']);
  });

  it('a sign with no letter is on a dotted circle, a letter by itself isn’t, and the model’s own letters are ordinary ones', () => {
    expect(points(signAlone(text(0x64e))!)).toBe('25cc 64e');
    expect(points(signAlone(text(0x64c, 0x651))!)).toBe('25cc 64c 651');
    expect(points(signAlone(text(0x62b))!)).toBe('62b');
    expect(points(signAlone(text(0x64a, 0x651))!)).toBe('64a 651');
    expect(points(signAlone(text(0x6ba))!)).toBe('646');
    expect(signAlone('')).toBeNull();
  });
});

describe('[RECITE-37] a letter’s ink', () => {
  const { LETTER_ROOM, SIDE_PAD, WORD_ROOM } = require('../../../components/reciteLive/MarkSides');
  const { cardSizes } = require('../cardFit');

  // Measured with CoreText and with HarfBuzz (scripts/measure-amiri-ink.swift; Nov 30 2026) on every letter a card can draw,
  // 438 of them, from all 675,717 slips: 1.481 above the baseline (a hamza's seat with a dammatan), 0.772 below (a ya with a
  // kasratan), 1.212 wide, and 0.084 past its own width (a waw's tail). The two engines agree within 0.03.
  const LETTER_INK = { above: 1.481, below: 0.772, wide: 1.212, past: 0.084 };
  const ENGINES = 0.03;

  it('is whole inside its box, at every size a card draws it', () => {
    for (let k = 0; k <= 1.0001; k += 0.05) {
      const size = cardSizes(k).letter;
      expect(LETTER_ROOM.above * size + SIDE_PAD.y).toBeGreaterThanOrEqual((LETTER_INK.above + ENGINES) * size);
      expect(LETTER_ROOM.below * size + SIDE_PAD.y).toBeGreaterThanOrEqual((LETTER_INK.below + ENGINES) * size);
      // Its own room is 1.4 of the size, the letter in its middle.
      expect((1.4 - LETTER_INK.wide) / 2).toBeGreaterThanOrEqual(LETTER_INK.past - 0.01);
    }
    expect(WORD_ROOM.above + 0.01).toBeGreaterThanOrEqual(AMIRI_INK.above);
    expect(WORD_ROOM.below).toBeGreaterThanOrEqual(AMIRI_INK.below);
  });
});
