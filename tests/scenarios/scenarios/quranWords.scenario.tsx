// The three words that were misspelled, where a person reads them (WORD-1): a search's card, what its Copy and Share give,
// the Recite mark's words, and the line of first words under a place's name.
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SearchVerseCard, hitShareText } from '../../../src/components/search/SearchVerseCard';
import { quranWords } from '../../../src/lib/recite/__fixtures__/quranWords';
import { drawnArabic } from '../../../src/lib/recite/drawn';
import { searchText, type VerseHit } from '../../../src/lib/search/quranSearch';
import { firstWordsOfPlace } from '../../../src/lib/passages';

jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
jest.mock('../../../src/lib/translation', () => ({
  ...jest.requireActual('../../../src/lib/translation'),
  getVerseTranslation: () => new Promise(() => undefined),
  peekVerseTranslation: () => null,
}));

const words = quranWords();
/** In code points: an editor may write the same word with its signs in another order. */
const word = (points: string) => points.split(' ').map((p) => String.fromCodePoint(parseInt(p, 16))).join('');
const CASES = [
  { ref: [5, 52], said: 'نخشى أن تصيبنا دائرة', right: word('062F 064E 0627 0653 0626 0650 0631 064E 0629 064C 06ED'), wrong: word('0631 064E 00A0 0629') },
  { ref: [11, 13], said: 'أم يقولون افتراه قل فأتوا بعشر سور', right: word('0671 0641 0652 062A 064E 0631 064E 0649 0670 0647 064F'), wrong: word('0627 0641 0652 062A 064E 0631 064E 0627 0647 064F') },
  { ref: [80, 25], said: 'أنا صببنا الماء صبا', right: word('0623 064E 0646 0651 064E 0627'), wrong: word('0627 064E 0646 0651 064E 0627') },
];

type Node = { props: { children?: unknown } } | string | number | null | undefined | false;
const textOf = (n: unknown): string => {
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  const el = n as Node;
  return el && typeof el === 'object' ? textOf(el.props.children) : '';
};

const find = (said: string, [sura, ayah]: readonly number[]): VerseHit => {
  const hit = searchText(words, said, 2000).hits.find((h) => h.sura === sura && h.ayah === ayah);
  if (!hit) throw new Error(`${sura}:${ayah} isn't found by its words`);
  return hit;
};

it.each(CASES)('[WORD-1] $ref: found by its words, the card writes the ayah as the page does, and Copy and Share give it so', ({ ref, said, right, wrong }) => {
  const hit = find(said, ref);
  render(<SearchVerseCard hit={hit} matched={new Set()} words={words} load={false} onOpen={() => undefined} onShare={() => undefined} onCopy={() => undefined} />);
  const shown = textOf(screen.getByTestId('search-verse-arabic'));
  // As it is drawn (WORD-2): the same word without the small meem its open tanween is written with.
  expect(shown).toContain(drawnArabic(right));
  expect(shown).not.toContain(wrong);
  const given = hitShareText(words, hit);
  expect(given).toContain(right);
  expect(given).not.toContain(wrong);
});

it('[WORD-1] the line of first words under page 223’s name has 11:13’s word as the page does', () => {
  expect(firstWordsOfPlace(223, 'madani1405').split(' ')[2]).toBe(CASES[1].right);
});
