// The pause marks on a search's card and in what its Copy and Share give (BEHAVIOUR.md WORD-4), over every ayah: the app's words,
// untouched, with the marks the verse sheet's text has after them.
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import React from 'react';
import fc from 'fast-check';
import { render, screen } from '@testing-library/react-native';
import { heldMarks } from '../../../src/components/home/feed/AyahArabic';
import { hitShareText, SearchVerseCard } from '../../../src/components/search/SearchVerseCard';
import { getSurahDisplay } from '../../../src/lib/quranData';
import { drawnArabic } from '../../../src/lib/recite/drawn';
import { markedWord } from '../../../src/lib/recite/markedWord';
import { quranWords, wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { formatVerseForSharing, verseEndMark } from '../../../src/lib/verseShare';
import type { VerseHit } from '../../../src/lib/search/quranSearch';
import { runs } from './fixtures';

jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
jest.mock('../../../src/lib/translation', () => ({
  ...jest.requireActual('../../../src/lib/translation'),
  getVerseTranslation: () => new Promise(() => undefined),
  peekVerseTranslation: () => null,
}));

const words = quranWords();
const waqf = JSON.parse(readFileSync(join(__dirname, '../../../src/data/quranWaqf.json'), 'utf8')) as { kinds: string; stops: number[] };
const listed = new Map<number, string[]>();
for (let i = 0; i + 1 < waqf.stops.length; i += 2) listed.set(waqf.stops[i], [...(listed.get(waqf.stops[i]) ?? []), waqf.kinds[waqf.stops[i + 1]]]);

const refs: [number, number][] = [];
for (let s = 1; s <= 114; s++) for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) refs.push([s, a]);
const wordsOf = ([s, a]: [number, number]) => {
  const [from, to] = words.verseRange(s, a);
  return Array.from({ length: to - from }, (_, k) => from + k);
};
const hitOf = ([sura, ayah]: [number, number]): VerseHit => {
  const [from, to] = words.verseRange(sura, ayah);
  return { sura, ayah, last: { sura, ayah }, from, to, score: 1 };
};

/**
 * Where the verse sheet's text (alquran.cloud's quran-uthmani, which isn't in this repository) has each mark: a line for each,
 * "2:2 4 U+06DB" (the ayah, how many of its words are before it, the mark), the surah's opening basmala, ۞ and ۩ aside. SHA-256 of them all.
 */
const SHEETS_MARKS = 'd6ca2e52532bbe53a8991d9d5f942bbafcb4ae833bc6676d726370b4d910b16a';

it('[WORD-4] every mark of the sheet’s text, all 4,364, is after the same word here, and there is no other', () => {
  expect(refs).toHaveLength(6236);
  const lines: string[] = [];
  for (const ref of refs) {
    wordsOf(ref).forEach((w, k) => {
      const word = words.uthmani(w);
      const given = markedWord(words, w).slice(word.length);
      // 18:1's last word is written with its sign.
      const marks = [...given.replace(/ /g, '')];
      const its = marks.length === 0 && listed.has(w) && word.endsWith('ۜ') ? ['ۜ'] : marks;
      for (const m of its) lines.push(`${ref[0]}:${ref[1]} ${k + 1} U+${m.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`);
    });
  }
  expect(lines).toHaveLength(4364);
  expect(createHash('sha256').update(lines.join('\n')).digest('hex')).toBe(SHEETS_MARKS);
});

it('[WORD-4] every ayah: each mark held to its word, and without its marks the word is the app’s own, letter for letter', () => {
  for (const ref of refs) {
    for (const w of wordsOf(ref)) {
      const drawn = markedWord(words, w);
      expect(drawn.replace(/(?: [ۖ-ۜ])+$/, '')).toBe(words.uthmani(w));
      expect(drawn).not.toMatch(/ [ۖ-ۜ]/);
      // As the sheet draws its own text: a plain space before a mark, held.
      expect(heldMarks(markedWord(words, w, ' '))).toBe(heldMarks(drawn));
    }
  }
});

it('[WORD-4] every ayah: Copy and Share give its words and its marks, as the reader’s Copy writes them', () => {
  for (const ref of refs) {
    const text = wordsOf(ref)
      .map((w) => [words.uthmani(w), ...(listed.get(w) ?? []).filter((m) => !(m === 'ۜ' && words.uthmani(w).endsWith(m)))].join(' '))
      .join(' ');
    expect(hitShareText(words, hitOf(ref))).toBe(formatVerseForSharing(text, ref[0], ref[1]));
  }
});

type Node = { props: { children?: unknown } } | string | number | null | undefined | false;
const textOf = (n: unknown): string => {
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  const el = n as Node;
  return el && typeof el === 'object' ? textOf(el.props.children) : '';
};

it('[WORD-4] whatever the ayah and whatever of it was found, the card draws its words and marks, then its number, once each', () => {
  fc.assert(
    fc.property(fc.constantFrom(...refs), fc.func(fc.boolean()), (ref, found) => {
      const hit = hitOf(ref);
      const matched = new Set(wordsOf(ref).filter((w) => found(w)));
      render(<SearchVerseCard hit={hit} matched={matched} words={words} load={false} onOpen={() => undefined} onShare={() => undefined} onCopy={() => undefined} />);
      const arabic = screen.getByTestId('search-verse-arabic');
      expect(textOf(arabic)).toBe(`${wordsOf(ref).map((w) => drawnArabic(heldMarks(markedWord(words, w)))).join(' ')} ${verseEndMark(ref[1])}`);
      expect(arabic.props.accessibilityLabel).toBe(`${wordsOf(ref).map((w) => drawnArabic(words.uthmani(w))).join(' ')} ${verseEndMark(ref[1])}`);
      screen.unmount();
    }),
    { numRuns: runs(60) },
  );
});

it('[WORD-4] the list itself: a mark for a word that is in the Qur’an, in order, no word twice but 36:52’s', () => {
  const at = waqf.stops.filter((_, i) => i % 2 === 0);
  expect(at.every((w, i) => w >= 0 && w < wordsData().counts.reduce((a, b) => a + b, 0) && (i === 0 || w >= at[i - 1]))).toBe(true);
  expect(at.filter((w, i) => w === at[i - 1])).toEqual([words.verseFirstWord(36, 52) + 5]);
});
