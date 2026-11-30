// The pause marks on a search's card, and in what its Copy and Share give (BEHAVIOUR.md WORD-4). Until Nov 30 2026 they had
// none: 2:2 showed its fourth and fifth words without the three dots the page has after each.
import React from 'react';
import * as ReactNative from 'react-native';
import { Platform, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { hitShareText, SearchVerseCard } from '../../../src/components/search/SearchVerseCard';
import { heldMarks } from '../../../src/components/home/feed/AyahArabic';
import { quranWords } from '../../../src/lib/recite/__fixtures__/quranWords';
import type { VerseHit } from '../../../src/lib/search/quranSearch';
import { formatVerseForSharing, verseEndMark } from '../../../src/lib/verseShare';
import { AMIRI_INK, AMIRI_LINE, AMIRI_PAUSE_MARK_ABOVE } from '../../../src/theme/v2';

jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, palette: new Proxy({}, { get: (_, k) => (k === 'text' ? '#111111' : k === 'secondary' ? '#777777' : '#000000') }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
jest.mock('../../../src/lib/translation', () => ({
  ...jest.requireActual('../../../src/lib/translation'),
  getVerseTranslation: () => new Promise(() => undefined),
  peekVerseTranslation: () => null,
}));

const words = quranWords();
const MARK = /[ۖ-ۜ]/g;
const HELD = ' ';

const hitOf = (sura: number, ayah: number, to = ayah): VerseHit => {
  const [from] = words.verseRange(sura, ayah);
  const [, end] = words.verseRange(sura, to);
  return { sura, ayah, last: { sura, ayah: to }, from, to: end, score: 1 };
};
const show = (hit: VerseHit, matched = new Set<number>()) =>
  render(<SearchVerseCard hit={hit} matched={matched} words={words} load={false} onOpen={() => undefined} onShare={() => undefined} onCopy={() => undefined} />);

type Node = { props: { children?: unknown } } | string | number | null | undefined | false;
const textOf = (n: unknown): string => {
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  const el = n as Node;
  return el && typeof el === 'object' ? textOf(el.props.children) : '';
};
const arabic = () => screen.getByTestId('search-verse-arabic');
/** The card's words, each with what is held to it. */
const shownWords = () => textOf(arabic()).split(' ');
/** [word of the ayah, its marks], of the words that have any after them. */
const marksShown = () => shownWords().flatMap((w, i) => (w.includes(HELD) ? [[i + 1, w.split(HELD).slice(1).filter(Boolean).join(' ')]] : []));

/** The printed page's marks, entered by reading it, not from the list the app draws them from. */
const PRINTED: [string, number, number, [number, string][]][] = [
  ['2:2, the three dots twice', 2, 2, [[4, 'ۛ'], [5, 'ۛ']]],
  ['67:3, two of them', 67, 3, [[5, 'ۖ'], [12, 'ۖ']]],
  ['36:52, two on one word', 36, 52, [[6, 'ۜ ۗ']]],
  ['83:14, a saktah inside the ayah', 83, 14, [[1, 'ۖ'], [2, 'ۜ']]],
  ['112:1, none', 112, 1, []],
];

it.each(PRINTED)('[WORD-4] %s: the card has the marks the page prints, where it prints them, each held to its word', (_, sura, ayah, marks) => {
  show(hitOf(sura, ayah));
  expect(marksShown()).toEqual(marks);
  expect(textOf(arabic()).match(MARK) ?? []).toHaveLength(marks.flatMap(([, m]) => m.split(' ')).length);
  expect(textOf(arabic())).not.toMatch(/ [ۖ-ۜ]/);
});

it('[WORD-4] 36:52: its two marks stand apart, as on the page, however the text came', () => {
  show(hitOf(36, 52));
  expect(textOf(arabic())).toContain(`${HELD}\u06DC${HELD}${HELD}\u06D7 `);
  // The verse sheet's text, with its ordinary spaces; and once held it stays as it is.
  const held = heldMarks(`${words.uthmani(words.verseFirstWord(36, 52) + 5)} \u06DC \u06D7 ${words.uthmani(words.verseFirstWord(36, 52) + 6)}`);
  expect(held.slice(held.indexOf(HELD), held.indexOf(' '))).toBe(`${HELD}\u06DC${HELD}${HELD}\u06D7`);
  expect(heldMarks(held)).toBe(held);
  // 83:14's are on two words, each with its one space.
  expect(heldMarks(hitShareText(words, hitOf(83, 14))).split(HELD)).toHaveLength(3);
});

it('[WORD-4] 18:1: its last word has its sign in it, and is not given a second', () => {
  show(hitOf(18, 1));
  expect(textOf(arabic()).match(/ۜ/g)).toHaveLength(1);
  expect(hitShareText(words, hitOf(18, 1)).match(/ۜ/g)).toHaveLength(1);
});

it('[WORD-4] a match that runs into the next ayah has each ayah’s own, and its number after them', () => {
  show(hitOf(2, 2, 5));
  const shown = textOf(arabic());
  expect(shown.match(/ ۛ/g)).toHaveLength(2);
  for (const a of [2, 3, 4, 5]) expect(shown).toContain(verseEndMark(a));
  // 2:5's mark after its fifth word, and before its number.
  expect(shown.indexOf(verseEndMark(4))).toBeLessThan(shown.lastIndexOf('ۖ'));
  expect(shown.lastIndexOf('ۖ')).toBeLessThan(shown.indexOf(verseEndMark(5)));
});

it('[WORD-4] a found word’s mark is in its ink, and another’s in its own', () => {
  const [from] = words.verseRange(2, 2);
  show(hitOf(2, 2), new Set([from + 3]));
  type Run = { props: { style?: object; children?: unknown } };
  const runs = (arabic().children as unknown as Run[]).map((c) => ({ text: textOf(c.props.children).trim(), color: (StyleSheet.flatten(c.props.style) as { color?: string }).color }));
  expect(runs.filter((r) => r.text.endsWith('\u06DB')).map((r) => [r.text.split(HELD)[0], r.color])).toEqual([
    [words.uthmani(from + 3), '#111111'],
    [words.uthmani(from + 4), '#777777'],
  ]);
});

it('[WORD-4] VoiceOver and TalkBack say the words alone and the ayah’s number, as before', () => {
  show(hitOf(2, 2));
  const [from, to] = words.verseRange(2, 2);
  const said = arabic().props.accessibilityLabel as string;
  expect(said).not.toMatch(MARK);
  expect(said.split(' ').slice(0, to - from)).toEqual(shownWords().slice(0, to - from).map((w) => w.split(HELD)[0]));
  expect(said.endsWith(verseEndMark(2))).toBe(true);
});

describe.each(['ios', 'android'] as const)('[WORD-4] the first line’s mark has its room (%s)', (os) => {
  afterEach(() => jest.restoreAllMocks());
  it.each([1, 1.35, 2, 3.1])('at %sx, at most the gap of it over the title’s row, and none for an ayah with no mark', (fontScale) => {
    const platform = jest.replaceProperty(Platform, 'OS', os);
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
    show(hitOf(67, 3));
    const s = StyleSheet.flatten(arabic().props.style) as Record<string, number>;
    const cap = Math.min(fontScale, arabic().props.maxFontSizeMultiplier as number);
    const letters = s.fontSize * cap;
    // The line each platform draws: iOS stops it at the Text's cap with the letters, Android doesn't (React Native 0.81).
    const line = s.lineHeight * (os === 'ios' ? cap : fontScale);
    const above = line / 2 + ((AMIRI_LINE.ascent - AMIRI_LINE.descent) / 2) * letters;
    expect(above + s.paddingTop).toBeGreaterThanOrEqual(AMIRI_PAUSE_MARK_ABOVE * letters);
    expect(AMIRI_PAUSE_MARK_ABOVE).toBeGreaterThan(AMIRI_INK.above);
    expect(-s.marginTop).toBe(Math.min(s.paddingTop, 10));
    screen.unmount();
    show(hitOf(112, 1));
    expect((StyleSheet.flatten(arabic().props.style) as Record<string, number>).paddingTop).toBe(0);
    platform.restore();
  });
});

it('[WORD-4] Copy and Share give the marks the page prints, each after an ordinary space, as the reader’s Copy does', () => {
  const [from, to] = words.verseRange(2, 2);
  const text = Array.from({ length: to - from }, (_, k) => words.uthmani(from + k));
  text[3] += ' ۛ';
  text[4] += ' ۛ';
  expect(hitShareText(words, hitOf(2, 2))).toBe(formatVerseForSharing(text.join(' '), 2, 2));
  // A run of ayat too.
  expect(hitShareText(words, hitOf(2, 2, 3))).toContain(`${text.join(' ')}${verseEndMark(2)}`);
});
