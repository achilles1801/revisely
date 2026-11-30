// Every word of the Qur'an the app writes (WORD-1), against a second text: Tanzil's Uthmani, which isn't in this repository.
// Its fingerprint of each ayah is (scripts/check-quran-words.py makes them and says which word differs).

import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import fc from 'fast-check';
import { wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { getSurahDisplay } from '../../../src/lib/quranData';
import { firstWordsOfPage } from '../../../src/lib/passages';
import { VERSE_TEXT } from '../../../functions/src/scenarioQuran';

const data = wordsData();
const second = JSON.parse(readFileSync(join(__dirname, '../fixtures/quranText/tanzilUthmani.json'), 'utf8')) as { ayat: string[][] };
const prints = second.ayat.flat();

const NBSP = ' ';
/** "surah:ayah" of each ayah, in mushaf order. */
const refs: string[] = [];
for (let s = 1; s <= 114; s++) for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) refs.push(`${s}:${a}`);

// What may differ, and nothing else: two words of the text that the mushaf draws as one (the app keeps a no-break space in
// it), and the saktah's sign in 18:1 (Tanzil's copy is without pause marks).
const JOINED = ['2:181', '8:6', '13:37', '37:130'];
const asTanzil = (ref: string, text: string) => {
  let out = text;
  if (JOINED.includes(ref)) out = out.split(NBSP).join(' ');
  if (ref === '18:1') out = out.replace('ۜ', '');
  return out;
};
/** Normal form C: the same text in other code points (a shadda before or after its vowel) has the same print. */
const printOf = (text: string) => createHash('sha256').update(text.normalize('NFC')).digest('hex').slice(0, 16);
const agrees = (v: number, text: string) => printOf(asTanzil(refs[v], text)) === prints[v];

it('[WORD-1] every ayah’s words, all 77,429, are a second text’s too, letter for letter and mark for mark', () => {
  expect(refs).toHaveLength(6236);
  expect(second.ayat.map((s) => s.length)).toEqual(Array.from({ length: 114 }, (_, i) => getSurahDisplay(i + 1)!.ayahCount));
  expect(data.uthmani.flatMap((text, v) => (agrees(v, text) ? [] : [`${refs[v]} ${text}`]))).toEqual([]);
  expect(data.uthmani.reduce((n, text) => n + text.split(' ').length, 0)).toBe(77429);
});

it('[WORD-1] the only words with a space inside are the four the mushaf joins', () => {
  expect(refs.filter((_, v) => data.uthmani[v].includes(NBSP))).toEqual(JOINED);
  expect(data.uthmani.filter((text) => /[^\S  ]|^ | $| {2}/.test(text))).toEqual([]);
});

it('[WORD-1] the three that were misspelled are the page’s: 5:52, 11:13 and 80:25', () => {
  const points = (ref: string, word: number) =>
    [...data.uthmani[refs.indexOf(ref)].split(' ')[word - 1]].map((c) => c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ');
  expect(points('5:52', 12)).toBe('062F 064E 0627 0653 0626 0650 0631 064E 0629 064C 06ED');
  expect(points('11:13', 3)).toBe('0671 0641 0652 062A 064E 0631 064E 0649 0670 0647 064F');
  expect(points('80:25', 1)).toBe('0623 064E 0646 0651 064E 0627');
});

it('[WORD-1] what is made from the words has them too: a page’s first words, and the test scenarios’ ayat', () => {
  expect(firstWordsOfPage(223, 'madani1405')).toBe(data.uthmani[refs.indexOf('11:13')].split(' ').slice(0, 4).join(' '));
  const stale = Object.entries(VERSE_TEXT).filter(([ref, text]) => data.uthmani[refs.indexOf(ref)] !== text);
  expect(stale.map(([ref]) => ref)).toEqual([]);
});

it('[WORD-1] any letter or sign dropped, doubled, swapped or added is seen, whatever ayah it is in', () => {
  const signs = [...'\u0627\u0628\u062a\u0629\u0647\u0649\u064a\u0621\u0623\u0625\u0622\u0671\u0648\u064b\u064c\u064d\u064e\u064f\u0650\u0651\u0652\u0653\u0670\u06e2\u06e5\u06e6\u06ed\u0640 ', NBSP];
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: refs.length - 1 }),
      fc.nat(),
      fc.constantFrom('drop', 'double', 'swap', 'add'),
      fc.constantFrom(...signs),
      (v, at, how, sign) => {
        const chars = [...data.uthmani[v]];
        const i = at % chars.length;
        if (how === 'drop') chars.splice(i, 1);
        else if (how === 'double') chars.splice(i, 0, chars[i]);
        else chars.splice(i, how === 'swap' ? 1 : 0, sign);
        const changed = chars.join('');
        // Not a change: the same text in other code points, or what may differ (above).
        fc.pre(asTanzil(refs[v], changed).normalize('NFC') !== asTanzil(refs[v], data.uthmani[v]).normalize('NFC'));
        expect(agrees(v, changed)).toBe(false);
      },
    ),
    { numRuns: 2000 },
  );
});
