// A search's card, its ayat in full, has room at its lines' ends (BEHAVIOUR.md WORD-3): seen on an SE (Nov 30 2026), 8:37's first
// kasra had lost half of itself at the card's right edge.
import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SearchVerseCard } from '../../../src/components/search/SearchVerseCard';
import { quranWords } from '../../../src/lib/recite/__fixtures__/quranWords';
import { AMIRI_SIDE_INK, layoutV2 } from '../../../src/theme/v2';

jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
jest.mock('../../../src/lib/translation', () => ({
  ...jest.requireActual('../../../src/lib/translation'),
  getVerseTranslation: () => new Promise(() => undefined),
  peekVerseTranslation: () => null,
}));

const words = quranWords();
const arabic = () => {
  const [from, to] = words.verseRange(8, 37);
  const hit = { sura: 8, ayah: 37, last: { sura: 8, ayah: 37 }, from, to, score: 1 };
  render(<SearchVerseCard hit={hit} matched={new Set()} words={words} load={false} onOpen={() => undefined} onShare={() => undefined} onCopy={() => undefined} />);
  return StyleSheet.flatten(screen.getByTestId('search-verse-arabic').props.style) as Record<string, number>;
};

it('[WORD-3] a search’s card has room for the ink past its lines’ ends, given back by the margin, inside its padding', () => {
  const s = arabic();
  expect(s.paddingHorizontal).toBeGreaterThanOrEqual(AMIRI_SIDE_INK.end * s.fontSize);
  expect(s.marginHorizontal).toBe(-s.paddingHorizontal);
  // At its largest text too: the card has the gutter at each side.
  expect(Math.ceil(AMIRI_SIDE_INK.end * s.fontSize * 2) + 1).toBeLessThanOrEqual(layoutV2.gutter);
});

it('[WORD-3] not on Android, whose text view draws nothing over a side padding: its lines break as they did', () => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  const s = arabic();
  expect([s.paddingHorizontal, s.marginHorizontal]).toEqual([undefined, undefined]);
  os.restore();
});
