// Four Arabic slips seen in #1186's Android pictures (Nov 30 2026): a row in English, Western digits in the schedule's
// dates and Calculation's minutes, and Audio Options' From and To with the surah's English name. English is unchanged.
import React from 'react';
import { render, screen } from '@testing-library/react-native';

jest.mock('../../context/AppContext', () => ({ useApp: () => ({}) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});

import { i18n, t } from '..';
import { DateBadge } from '../../components/plan/DayRow';
import { adjustLabel } from '../../screens/prayer/PrayerCalculationScreen';
import { verseLabel } from '../../components/verse/AudioOptionsSheet';

async function inArabic(run: () => void) {
  await i18n.changeLanguage('ar');
  try {
    run();
  } finally {
    await i18n.changeLanguage('en');
  }
}

const MONDAY = new Date(2026, 10, 30, 12);

it('[LANG-3] English: as it was', () => {
  expect(t('settings.prayer.athanVoice')).toBe('Athan voice');
  expect([adjustLabel(0), adjustLabel(3), adjustLabel(-2)]).toEqual([
    t('prayer.calculation.adjustValue', { value: '0' }),
    t('prayer.calculation.adjustValue', { value: '+3' }),
    t('prayer.calculation.adjustValue', { value: '−2' }),
  ]);
  expect(verseLabel({ sura: 1, ayah: 1 })).toBe('Al-Fātiḥah 1:1');
  expect(verseLabel({ sura: 114, ayah: 6 })).toBe('An-Nās 114:6');
  render(<DateBadge index={2} today={MONDAY} />);
  expect(screen.getByText('2')).toBeTruthy();
});

it('[LANG-3] Arabic: Athan voice in Arabic, Arabic digits, the surah’s Arabic name', async () => {
  await inArabic(() => {
    expect(t('settings.prayer.athanVoice')).toBe('صوت الأذان');
    expect(adjustLabel(3)).toContain('+٣');
    expect(adjustLabel(-2)).toContain('−٢');
    expect(adjustLabel(0)).toContain('٠');
    expect(adjustLabel(12)).not.toMatch(/[0-9]/);
    expect(verseLabel({ sura: 1, ayah: 1 })).toBe('الفاتحة ١:١');
    expect(verseLabel({ sura: 114, ayah: 6 })).not.toMatch(/[0-9A-Za-z]/);
    render(<DateBadge index={2} today={MONDAY} />);
    expect(screen.getByText('٢')).toBeTruthy();
  });
});
