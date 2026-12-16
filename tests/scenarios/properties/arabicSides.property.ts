// Arabic is never cut at its sides (BEHAVIOUR.md WORD-3): a line can begin and end with any word of the ayah, and what a word's
// ink reaches past its own first and last letter (a mark over a narrow letter, a tail) is inside the box, at any text size. Each
// word's reach is CoreText's, over the whole Qur'an (fixtures/amiriSides.json, written by scripts/measure-amiri-ink.swift).
import { readFileSync } from 'fs';
import { join } from 'path';
import fc from 'fast-check';
import { heldMarks, sideRoom } from '../../../src/components/home/feed/AyahArabic';
import { drawnArabic } from '../../../src/lib/recite/drawn';
import { wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { AMIRI_SIDE_INK } from '../../../src/theme/v2';
import { runs } from './fixtures';

const sides = JSON.parse(readFileSync(join(__dirname, '../fixtures/amiriSides.json'), 'utf8')) as {
  start: Record<string, string[]>;
  end: Record<string, string[]>;
  marked: string;
};
const reach = (side: Record<string, string[]>) =>
  new Map(Object.entries(side).flatMap(([thousandths, words]) => words.map((w): [string, number] => [w, Number(thousandths) / 1000])));
const start = reach(sides.start);
const end = reach(sides.end);
/** The ayat's words as they are drawn. */
const ayat = wordsData().uthmani.map((verse) => drawnArabic(heldMarks(verse)).split(' '));

it('[WORD-3] every word of the Qur’an, at a line’s start or end, has its ink inside the box, at any text size', () => {
  expect(ayat).toHaveLength(6236);
  // What was measured is still what is drawn: every word past an end is one of the Qur'an's.
  const all = new Set(ayat.flat());
  expect([...start.keys(), ...end.keys()].filter((w) => !all.has(w))).toEqual([]);
  expect(Math.max(...start.values())).toBe(AMIRI_SIDE_INK.start);
  expect(Math.max(...end.values())).toBe(AMIRI_SIDE_INK.end);
  // A pause mark at a line's end is nearer than a tail is.
  expect(Number(sides.marked) / 1000).toBeLessThan(AMIRI_SIDE_INK.end);
  // As each ayah's own widest: one that begins a line with a narrow letter and one that ends it with a tail.
  const widest = ayat.map((words) => Math.max(0, ...words.map((w) => Math.max(start.get(w) ?? 0, end.get(w) ?? 0))));
  fc.assert(
    fc.property(fc.integer({ min: 12, max: 34 }), fc.double({ min: 0.8, max: 3.58, noNaN: true }), fc.constantFrom(undefined, 1, 1.15, 1.3, 1.6, 2), (size, scale, cap) => {
      const letters = Math.min(size * scale, size * (cap ?? Infinity));
      const room = sideRoom(size, scale, cap);
      const cut = widest.filter((r) => r * letters > room);
      expect(cut).toEqual([]);
    }),
    { numRuns: runs(100) },
  );
});

it('[WORD-3] without room at the sides, one ayah in seven begins with a word whose ink is outside', () => {
  // By more than a point at the verse sheet's size (28).
  expect(ayat.filter((words) => (start.get(words[0]) ?? 0) * 28 > 1).length).toBe(875);
});
