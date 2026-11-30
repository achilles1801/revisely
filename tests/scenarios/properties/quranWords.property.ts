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

const word = (points: string) => points.split(' ').map((p) => String.fromCodePoint(parseInt(p, 16))).join('');
const points = (text: string) => [...text].map((c) => c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ');

// The five words that may differ from Tanzil's, and nothing else: two words of the text that the mushaf draws as one (the app
// keeps them as one, a no-break space inside), and 18:1's word with the saktah's sign (Tanzil's copy is without pause marks).
// Each is pinned: which word of its ayah it is and its code points, then what Tanzil writes there.
const PINNED: Record<string, { at: number; ours: string; tanzil: string }> = {
  '2:181': { at: 3, ours: '0628 064E 0639 0652 062F 064E 00A0 0645 064E 0627', tanzil: '0628 064E 0639 0652 062F 064E 0020 0645 064E 0627' },
  '8:6': { at: 4, ours: '0628 064E 0639 0652 062F 064E 00A0 0645 064E 0627', tanzil: '0628 064E 0639 0652 062F 064E 0020 0645 064E 0627' },
  '13:37': { at: 8, ours: '0628 064E 0639 0652 062F 064E 00A0 0645 064E 0627', tanzil: '0628 064E 0639 0652 062F 064E 0020 0645 064E 0627' },
  '18:1': { at: 11, ours: '0639 0650 0648 064E 062C 064E 0627 06DC', tanzil: '0639 0650 0648 064E 062C 064E 0627' },
  '37:130': {
    at: 3,
    ours: '0625 0650 0644 0652 00A0 064A 064E 0627 0633 0650 064A 0646 064E',
    tanzil: '0625 0650 0644 0652 0020 064A 064E 0627 0633 0650 064A 0646 064E',
  },
};
const JOINED = ['2:181', '8:6', '13:37', '37:130'];
/** The ayah as Tanzil would write it, its pinned word alone put in Tanzil's way; null when that word isn't there as pinned. */
const asTanzil = (ref: string, text: string): string | null => {
  const pin = PINNED[ref];
  if (!pin) return text;
  const words = text.split(' ');
  if (words[pin.at - 1] !== word(pin.ours)) return null;
  words[pin.at - 1] = word(pin.tanzil);
  return words.join(' ');
};
/** Normal form C: the same text in other code points (a shadda before or after its vowel) has the same print. */
const printOf = (text: string) => createHash('sha256').update(text.normalize('NFC')).digest('hex').slice(0, 16);
const agrees = (v: number, text: string) => {
  const theirs = asTanzil(refs[v], text);
  return theirs != null && printOf(theirs) === prints[v];
};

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

const ayah = (ref: string) => data.uthmani[refs.indexOf(ref)];
const seen = (ref: string, text: string) => !agrees(refs.indexOf(ref), text);

it('[WORD-1] the five words that differ from the second text are pinned, where they are and as they are', () => {
  for (const [ref, pin] of Object.entries(PINNED)) expect([ref, points(ayah(ref).split(' ')[pin.at - 1])]).toEqual([ref, pin.ours]);
  // The same sign is the small seen over the sad of 2:245 and 7:69, which Tanzil's text has too.
  expect(refs.filter((_, v) => data.uthmani[v].includes('\u06dc'))).toEqual(['2:245', '7:69', '18:1']);
});

it.each(JOINED)('[WORD-1] %s: a joint moved to any other gap, opened, or a second one, is seen', (ref) => {
  const words = ayah(ref).split(' ');
  const open = ayah(ref).replace(NBSP, ' ');
  expect(seen(ref, open)).toBe(true);
  const gaps = [...open].flatMap((c, i) => (c === ' ' ? [i] : []));
  expect(gaps).toHaveLength(words.length);
  const missed = gaps.filter((i) => {
    const moved = open.slice(0, i) + NBSP + open.slice(i + 1);
    return moved !== ayah(ref) && !seen(ref, moved);
  });
  expect(missed).toEqual([]);
  expect(seen(ref, ayah(ref).replace(' ', NBSP))).toBe(true);
});

it('[WORD-1] 18:1: its saktah’s sign dropped, doubled, or moved anywhere in the ayah, is seen', () => {
  const text = ayah('18:1');
  const without = text.replace('\u06dc', '');
  expect(seen('18:1', without)).toBe(true);
  expect(seen('18:1', text.replace('\u06dc', '\u06dc\u06dc'))).toBe(true);
  const missed = Array.from({ length: without.length + 1 }, (_, i) => without.slice(0, i) + '\u06dc' + without.slice(i)).filter(
    (moved) => moved.normalize('NFC') !== text.normalize('NFC') && !seen('18:1', moved),
  );
  expect(missed).toEqual([]);
});

// Every word number in the app (marks, takes, Recite's memory, the checker's answers) counts on these: the checker that is
// running numbers words by the same counts. Moving one moves every word after it.
it('[WORD-1] how many words each ayah has doesn’t change', () => {
  expect(data.uthmani.flatMap((text, v) => (text.split(' ').length === data.counts[v] ? [] : [refs[v]]))).toEqual([]);
  expect(data.counts).toHaveLength(6236);
  expect(createHash('sha256').update(data.counts.join(',')).digest('hex')).toBe('4bae933eae00a30050a29304a29732e3f328f5683b3b2bd082f3710a4cf57a13');
});

it('[WORD-1] the three that were misspelled are the page’s: 5:52, 11:13 and 80:25', () => {
  const at = (ref: string, n: number) => points(data.uthmani[refs.indexOf(ref)].split(' ')[n - 1]);
  expect(at('5:52', 12)).toBe('062F 064E 0627 0653 0626 0650 0631 064E 0629 064C 06ED');
  expect(at('11:13', 3)).toBe('0671 0641 0652 062A 064E 0631 064E 0649 0670 0647 064F');
  expect(at('80:25', 1)).toBe('0623 064E 0646 0651 064E 0627');
});

it('[WORD-1] what is made from the words has them too: a page’s first words, and the test scenarios’ ayat', () => {
  expect(firstWordsOfPage(223, 'madani1405')).toBe(data.uthmani[refs.indexOf('11:13')].split(' ').slice(0, 4).join(' '));
  const stale = Object.entries(VERSE_TEXT).filter(([ref, text]) => data.uthmani[refs.indexOf(ref)] !== text);
  expect(stale.map(([ref]) => ref)).toEqual([]);
});

it('[WORD-1] any letter or sign dropped, doubled, swapped or added is seen, whatever ayah it is in', () => {
  // A word's own signs, a plain and a no-break space, and the saktah's: the joints and 18:1 are drawn more often than by chance.
  const signs = [...'\u0627\u0628\u062a\u0629\u0647\u0649\u064a\u0621\u0623\u0625\u0622\u0671\u0648\u064b\u064c\u064d\u064e\u064f\u0650\u0651\u0652\u0653\u0670\u06e2\u06e5\u06e6\u06ed\u0640\u06dc ', NBSP];
  fc.assert(
    fc.property(
      fc.oneof({ weight: 4, arbitrary: fc.integer({ min: 0, max: refs.length - 1 }) }, { weight: 1, arbitrary: fc.constantFrom(...Object.keys(PINNED).map((r) => refs.indexOf(r))) }),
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
        // Not a change: the same text in other code points.
        fc.pre(changed.normalize('NFC') !== data.uthmani[v].normalize('NFC'));
        expect(agrees(v, changed)).toBe(false);
      },
    ),
    { numRuns: 2000 },
  );
});
