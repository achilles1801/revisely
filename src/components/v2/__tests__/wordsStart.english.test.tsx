// The English app (LANG-5): words that aren't the app's own start where their own language does. An Arabic note, answer
// or meaning starts at the right (an iPhone put it at the left, as the app's language does, until December 2026); English
// words are placed exactly as before, told nothing. The Arabic app's side is Text.rtl.test's (LANG-3).
import React from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { render, screen } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
const mockPalette = require('../../../theme/v2').paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

import { RevoText, UserBubble } from '../../revo/RevoParts';
import { MeaningText } from '../../beginner/MeaningText';
import { RowText } from '../ThreadRow';
import { wordsStart } from '../../../i18n/direction';

const alignOf = (text: string) => (StyleSheet.flatten(screen.getByText(text).props.style) as { textAlign?: string }).textAlign;

it('[LANG-5] an Arabic note, answer, question or meaning starts at the right in the English app', () => {
  expect(I18nManager.isRTL).toBe(false);
  render(
    <View>
      <RowText style={wordsStart('راجعت الجزء ٣٠ في المسجد') ?? undefined}>راجعت الجزء ٣٠ في المسجد</RowText>
      <RevoText text="ابدأ بالجزء ٢٩، مضى عليه ١٢ يومًا." />
      <UserBubble text="بماذا أبدأ المراجعة؟" />
      <MeaningText meaning={{ version: '1', segments: [{ text: 'الحمد لله رب العالمين' }], footnotes: [] }} style={{}} />
    </View>,
  );
  for (const text of ['راجعت الجزء ٣٠ في المسجد', 'ابدأ بالجزء ٢٩، مضى عليه ١٢ يومًا.', 'بماذا أبدأ المراجعة؟', 'الحمد لله رب العالمين']) {
    expect([text, alignOf(text)]).toEqual([text, 'right']);
  }
});

it('[LANG-5] English words in the English app are told nothing, as before', () => {
  render(
    <View>
      <RowText style={wordsStart('Revised Juz 30 at the masjid') ?? undefined}>Revised Juz 30 at the masjid</RowText>
      <RevoText text="Start with Juz 29. It’s been 12 days." />
      <UserBubble text="What should I revise first?" />
      <MeaningText meaning={{ version: '1', segments: [{ text: 'All praise is for Allah' }], footnotes: [] }} style={{}} />
      <RevoText text="12:30" />
    </View>,
  );
  for (const text of ['Revised Juz 30 at the masjid', 'Start with Juz 29. It’s been 12 days.', 'What should I revise first?', 'All praise is for Allah', '12:30']) {
    expect([text, alignOf(text)]).toEqual([text, undefined]);
  }
});
