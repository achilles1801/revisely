// The classic memorized picker's rows keep their words whole up to the largest text on an iPhone SE (Majd, Nov 27 2026:
// every UI brief checks the longest values, an SE and the largest text). It opens from setup ("Choose by surah", and the
// beginner's "Choose from all 114", BEGIN-9) and from the store app's Memorization. Uncapped, at the largest text on an SE
// a name broke a syllable a line ("Ash / - / Shu / 'ara") and "10 pages" was cut (25-beginner-picker, run 46206261725).
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { paletteV2 } from '../../theme/v2';
import { textWidth } from '../../../jest/textWidth';
import { ARABIC_MAX_SCALE, MemorizationBrowser, ROW_MAX_SCALE } from '../MemorizationBrowser';
import { getAllSurahs } from '../../lib/quranData';
import { layoutV2, markV2 } from '../../theme/v2';
import type { UserPage } from '../../types';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <T>{name}</T> };
});
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(), impactAsync: jest.fn(), notificationAsync: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));

/** An iPhone SE (3rd generation), the check, a gap; the Arabic name's widest at its cap (الانفطار-length names in Amiri: about 3.6pt a point of size). */
const SE = 375;
const CHECK = 24;
const ARABIC_WIDEST = 3.6 * 20 * ARABIC_MAX_SCALE + 10;
const CHEVRON = 16;

describe('the classic memorized picker’s rows at the largest text', () => {
  it('names and details grow to the cap, then wrap; the Arabic name to its own', () => {
    const pages = Array.from({ length: 604 }, (_, i) => ({ pageNumber: i + 1, status: 'not_memorized' }) as UserPage);
    render(<MemorizationBrowser pages={pages} pendingChanges={new Map()} onChange={() => undefined} markMode hideMarkToggle />);
    const name = screen.getByTestId('surah-26-name');
    expect(name.props.maxFontSizeMultiplier).toBe(ROW_MAX_SCALE);
    expect(name.props.numberOfLines).toBeUndefined();
  });

  it('every surah name’s longest word fits its column on an SE at the cap, so it wraps by the word', () => {
    const gaps = 12 + 3 * layoutV2.markGap;
    const room = SE - 2 * layoutV2.gutter - CHECK - markV2.reply - ARABIC_WIDEST - CHEVRON - gaps;
    for (const s of getAllSurahs()) {
      for (const word of s.name.split(/[- ]/)) {
        // 15pt semibold, measured as 17pt × 15/17.
        const width = textWidth(word, 'title@17', ROW_MAX_SCALE) * (15 / 17);
        expect({ word, fits: width <= room }).toEqual({ word, fits: true });
      }
    }
  });
});
