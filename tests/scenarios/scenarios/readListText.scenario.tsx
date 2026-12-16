// The Read list at every text size (BEHAVIOUR.md READ-4; Majd, Nov 29 2026: board 15 of the redesign audit, "build").
// Found by the audit's captures on an SE at the largest text (run 46264912945): الفاتحة with its last letter alone on a
// second line, "Al-F…" beside it, one surah to a screen. The real screen; names measured as the phone draws them.
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, cleanup, render, screen, within } from '@testing-library/react-native';
import ReadIndexScreen from '../../../src/screens/read/ReadIndexScreen';
import { getAllSurahs, getSurahDisplay } from '../../../src/lib/quranData';
import { lineWidth } from '../../../jest/staticFit';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { useNavigation: () => ({ navigate: jest.fn() }), useScrollToTop: () => undefined, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('../../../src/context/AppContext', () => ({ useApp: () => ({ user: null }) }));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});

const SE_WIDTH = 375;
/** iPhone's largest accessibility size, as React Native gives it. */
const LARGEST = 3.571;
/**
 * The widest of the 114 voweled names in Amiri at 20 points: الْإِخْلَاص, 67.4 (CoreText, over assets/fonts/Amiri-Regular.ttf,
 * Nov 29 2026).
 */
const WIDEST_ARABIC = 67.4;

let dims: jest.SpyInstance;
async function open(fontScale: number) {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: SE_WIDTH, height: 667, scale: 2, fontScale });
  render(<ReadIndexScreen />);
  await act(async () => {});
}
afterEach(() => {
  cleanup();
  dims?.mockRestore();
});

const flat = (style: unknown): Record<string, any> => StyleSheet.flatten(style as never) ?? {};

it('[READ-4] at the largest text on an SE, all 114 names fit one line beside the widest Arabic name', async () => {
  await open(LARGEST);
  const name = within(screen.getByTestId('surah-2')).getByText('Al-Baqarah');
  const arabic = within(screen.getByTestId('surah-2')).getByText('الْبَقَرَة');
  const row = flat(screen.getByTestId('surah-2').props.style);
  const size = flat(name.props.style).fontSize * name.props.maxFontSizeMultiplier;
  expect(size).toBe(24);
  // The row: its padding, the 36-point mark, two gaps, the Arabic at its cap. What's left is the name's.
  const room = SE_WIDTH - 2 * row.paddingHorizontal - 36 - 2 * row.gap - WIDEST_ARABIC * (flat(arabic.props.style).fontSize / 20) * arabic.props.maxFontSizeMultiplier;
  const tooWide = getAllSurahs()
    .map((s) => getSurahDisplay(s.number)!.nameDisplay)
    // The widths are the Latin letters' own: a letter with a dot or a macron is as wide as without.
    .filter((n) => lineWidth(n.normalize('NFD').replace(/[̀-ͯ]/g, ''), size, '600') > room);
  expect(tooWide).toEqual([]);
});

it.each([1, 1.353, LARGEST])('[READ-4] at text %s the Arabic name is one line on its own side, never cut short of its width', async (scale) => {
  await open(scale);
  for (const s of getAllSurahs().slice(0, 5)) {
    const arabic = within(screen.getByTestId(`surah-${s.number}`)).getByText(getSurahDisplay(s.number)!.nameArabicVoweled);
    expect(arabic.props.numberOfLines).toBe(1);
    expect(arabic.props.maxFontSizeMultiplier).toBe(1.3);
    expect(flat(arabic.props.style)).toMatchObject({ flexShrink: 0 });
    expect(flat(arabic.props.style).maxWidth).toBeUndefined();
  }
});

it('[READ-4] everything in a row stops growing, and a page’s number stays with its word', async () => {
  await open(LARGEST);
  const texts = within(screen.getByTestId('surah-3')).UNSAFE_getAllByType(require('react-native').Text);
  const caps = texts.map((t: any) => t.props.maxFontSizeMultiplier);
  expect(caps.every((c: unknown) => typeof c === 'number' && c <= 1.6)).toBe(true);
  expect(screen.getByText("Juz' 1").props.maxFontSizeMultiplier).toBe(1.6);
  // "page 50" with a no-break space.
  const meta = within(screen.getByTestId('surah-3')).getByText(/verses/);
  expect(meta.props.children).toBe('Madani · 200 verses · page 50');
  // VoiceOver gets ordinary spaces.
  expect(screen.getByTestId('surah-3').props.accessibilityLabel).toBe("3. Āli-'Imrān, Madani · 200 verses · page 50");
});
