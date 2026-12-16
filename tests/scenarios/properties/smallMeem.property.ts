// The small meem (WORD-2): over every word of the Qur'an, the one an open tanween is written with is never drawn, and iqlab's
// always is. Which words are iqlab's is worked out from the recitation's rule, not from the signs: a tanween before a ba,
// or at the end of a surah (the next one's basmala begins with one).

import fc from 'fast-check';
import { wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { drawnArabic } from '../../../src/lib/recite/drawn';
import { getSurahDisplay } from '../../../src/lib/quranData';
import { runs } from './fixtures';

const data = wordsData();
const words: { text: string; endsSurah: boolean }[] = [];
{
  let v = 0;
  for (let s = 1; s <= 114; s++) {
    const ayahs = getSurahDisplay(s)!.ayahCount;
    for (let a = 1; a <= ayahs; a++, v++) {
      const ws = data.uthmani[v].split(' ');
      ws.forEach((text, i) => words.push({ text, endsSurah: a === ayahs && i === ws.length - 1 }));
    }
  }
}

const TANWEEN = /[ًٌٍ]/;
const MEEM = /[ۭۢ]/;
const BA = 'ب';
/** A small meem on a tanween (not on a noon, which keeps its own). */
const meemOnTanween = (text: string) => /[ً-ٍ]ّ?[ۭۢ]/.test(text);
const iqlab = (i: number) => TANWEEN.test(words[i].text) && (words[i].endsSurah || words[i + 1]?.text.startsWith(BA));

it('[WORD-2] 339 words keep their small meem, and they are the tanweens before a ba or ending a surah; 6,643 lose theirs', () => {
  const kept = words.flatMap((w, i) => (meemOnTanween(drawnArabic(w.text)) ? [i] : []));
  expect(kept).toEqual(words.flatMap((_, i) => (iqlab(i) ? [i] : [])));
  expect(kept).toHaveLength(339);
  expect(words.filter((w) => meemOnTanween(w.text)).length - kept.length).toBe(6643);
});

it('[WORD-2] nothing else of a word changes: its letters, its harakat, its other signs and the meem on a noon', () => {
  const noons = (text: string) => (text.match(/نۢ/g) ?? []).length;
  let changed = 0;
  for (const { text } of words) {
    const drawn = drawnArabic(text);
    expect(drawn.replace(/[ۭۢ]/g, '')).toBe(text.replace(/[ۭۢ]/g, ''));
    expect(noons(drawn)).toBe(noons(text));
    if (drawn !== text) changed += 1;
    // A word with no tanween is drawn as it is written.
    if (!TANWEEN.test(text)) expect(drawn).toBe(text);
  }
  expect(changed).toBe(6643);
});

it('[WORD-2] the same in Unicode’s normal forms, which put a tanween before its letter’s shadda or hamza', () => {
  const differs = (form: 'NFC' | 'NFD') => words.filter((w) => MEEM.test(w.text) && drawnArabic(w.text.normalize(form)) !== drawnArabic(w.text).normalize(form));
  expect(differs('NFC')).toEqual([]);
  expect(differs('NFD')).toEqual([]);
});

it('[WORD-2] a line of words is drawn as its words are, and a second time is the same', () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: words.length - 12 }), fc.integer({ min: 1, max: 12 }), (from, n) => {
      const line = words.slice(from, from + n).map((w) => w.text);
      const drawn = drawnArabic(line.join(' '));
      expect(drawn).toBe(line.map(drawnArabic).join(' '));
      expect(drawnArabic(drawn)).toBe(drawn);
    }),
    { numRuns: runs(300) },
  );
});
