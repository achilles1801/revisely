// The small meem (lib/recite/drawn): over every word of the Qur'an, the one an open tanween is written with goes, and iqlab's
// stays. Which words are iqlab's is worked out from the recitation's rule, not from the signs: a tanween before a ba, or at
// the end of a surah (the next one's basmala begins with one).

import { wordsData } from '../__fixtures__/quranWords';
import { drawnArabic } from '../drawn';
import { getSurahDisplay } from '../../quranData';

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
const meemOnTanween = (text: string) => /[ً-ٍ]ّ?[ۭۢ]/.test(text);
const iqlab = (i: number) => TANWEEN.test(words[i].text) && (words[i].endsSurah || words[i + 1]?.text.startsWith(BA));

it('339 words keep their small meem, and they are the tanweens before a ba or ending a surah; 6,643 lose theirs', () => {
  const kept = words.flatMap((w, i) => (meemOnTanween(drawnArabic(w.text)) ? [i] : []));
  expect(kept).toEqual(words.flatMap((_, i) => (iqlab(i) ? [i] : [])));
  expect(kept).toHaveLength(339);
  expect(words.filter((w) => meemOnTanween(w.text)).length - kept.length).toBe(6643);
});

it('nothing else of a word changes: its letters, its harakat, its other signs, and the meem on a noon (270 words)', () => {
  const noons = (text: string) => (text.match(/نۢ/g) ?? []).length;
  let changed = 0;
  let onNoon = 0;
  const wrong: string[] = [];
  for (const { text } of words) {
    const drawn = drawnArabic(text);
    if (drawn !== text) changed += 1;
    onNoon += noons(drawn);
    const same = drawn.replace(/[ۭۢ]/g, '') === text.replace(/[ۭۢ]/g, '') && noons(drawn) === noons(text);
    // A word with no tanween is drawn as it is written.
    if (!same || (!TANWEEN.test(text) && drawn !== text)) wrong.push(text);
  }
  expect(wrong).toEqual([]);
  expect(changed).toBe(6643);
  expect(onNoon).toBe(270);
});

it('the same in Unicode’s normal forms, which put a tanween before its letter’s shadda or hamza', () => {
  const differs = (form: 'NFC' | 'NFD') => words.filter((w) => MEEM.test(w.text) && drawnArabic(w.text.normalize(form)) !== drawnArabic(w.text).normalize(form));
  expect(differs('NFC')).toEqual([]);
  expect(differs('NFD')).toEqual([]);
});

it('a line of words is drawn as its words are, whatever is around them, and a second time is the same', () => {
  for (let from = 0; from + 12 <= words.length; from += 12) {
    const line = words.slice(from, from + 12).map((w) => w.text);
    const drawn = drawnArabic(line.join(' '));
    if (drawn !== line.map(drawnArabic).join(' ')) throw new Error(`not as its words: ${line.join(' ')}`);
    if (drawnArabic(drawn) !== drawn) throw new Error(`changes again: ${line.join(' ')}`);
  }
  // What was heard, plain Arabic, English, and nothing.
  for (const text of ['', 'Al-Baqarah 10', 'قُلْ', 'ۢ', 'ۭ', 'ً', 'nۢ']) expect(drawnArabic(text)).toBe(text);
});
