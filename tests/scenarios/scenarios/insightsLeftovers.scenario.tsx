// Insights' leftovers (Majd, Nov 30 2026: "u can fix the small leftovers"): Consistency's pills are never cut (ACT-43), a
// bracket is never broken (ACT-42), and Arabic's page numbers and weeks are in its own digits (NAME-1, ACT-18).
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { lineWidth } from '../../../jest/staticFit';
import { ConsistencyPage } from '../../../src/components/activity/ConsistencyPage';
import type { InsightsData } from '../../../src/components/activity/InsightsView';
import { i18n } from '../../../src/i18n';
import * as calendar from '../../../src/lib/activityCalendar';
import * as heatmap from '../../../src/lib/activityHeatmap';
import { missedPattern } from '../../../src/lib/insightsRange';
import { shiftDay } from '../../../src/lib/dayKeys';
import { NBSP, pagesNote } from '../../../src/lib/passages';
import { formatPageRanges, parsePageRanges } from '../../../src/lib/readingTimer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../src/context/ThemeContext', () => {
  const palette = jest.requireActual('../../../src/theme/v2').paletteV2(false, 'indigo');
  return { useTheme: () => ({ palette, theme: palette, isDark: false }) };
});
jest.mock('../../../src/context/AppContext', () => ({ useApp: () => ({ pages: [], user: { smartTrackingEnabled: false } }) }));

const TODAY = '2026-11-27';
const data = {
  today: TODAY, memorized: new Set([582]), learning: new Set(), rating: () => undefined, ratedWeak: new Map(),
  revised: [], read: [], memorizations: [], capacity: 5, revo: false, smartTracking: false, range: 30, firstDay: TODAY, itemsFrom: '2025-11-27',
} as unknown as InsightsData;

const LARGEST = 3.571;
let dims: jest.SpyInstance | undefined;
afterEach(async () => {
  cleanup();
  dims?.mockRestore();
  await i18n.changeLanguage('en');
});
const flat = (style: unknown): Record<string, any> => StyleSheet.flatten(style as never) ?? {};

describe('Consistency’s pills (ACT-43)', () => {
  const PHONES = [['an SE', 375], ['a 360 pt phone', 360], ['a Pro Max', 440]] as const;
  // iPhone's text sizes up to the last before the large ones, and the largest.
  const cases = PHONES.flatMap(([phone, width]) => ([1, 1.118, 1.235, 1.353, LARGEST] as const).flatMap((size) => (['en', 'ar'] as const).map((lang) => [phone, size, lang, width] as const)));

  it.each(cases)('[ACT-43] on %s at %s times the usual text, in %s, no pill’s words are cut', async (_phone, size, lang, width) => {
    await i18n.changeLanguage(lang);
    dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 900, scale: 3, fontScale: size });
    render(<ConsistencyPage data={data} />);
    const row = flat(screen.getByTestId('consistency-kinds').props.style);
    const room = width - 32;
    const pills = ['revising', 'cycles', 'reading'].map((k) => screen.getByTestId(`pill-${k}`));
    for (const pill of pills) {
      const s = flat(pill.props.style);
      const label = pill.findByProps({ numberOfLines: 1 });
      const words = label.props.children as string;
      const wide = lineWidth(words, flat(label.props.style).fontSize * Math.min(size, label.props.maxFontSizeMultiplier), '600');
      // Equal pills get a third of the row each; pills of their own width, all of it if they need it, on the lines they need.
      const whole = s.flex === 1 ? (room - (row.gap ?? 0) * (pills.length - 1)) / pills.length : row.flexWrap === 'wrap' ? room : 0;
      expect([words, wide <= whole - 2 * s.paddingHorizontal]).toEqual([words, true]);
    }
    // And they still choose.
    fireEvent.press(pills[2]);
    expect(screen.getByTestId('pill-reading').props.accessibilityState.selected).toBe(true);
  });
});

it.each(['en', 'ar'] as const)('[ACT-42] in %s, the days in a bracket stay on one line', async (lang) => {
  await i18n.changeLanguage(lang);
  // Missed every Saturday of 30 days, and one Tuesday.
  const active = new Set<string>();
  for (let k = 0; k < 90; k++) {
    const day = shiftDay(TODAY, -k);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday !== 6 && day !== '2026-11-17') active.add(day);
  }
  const line = missedPattern(active, TODAY, 30)!;
  const bracket = /\(.*\)/.exec(line)![0];
  expect(bracket.split(NBSP)).toHaveLength(3);
  expect(bracket).not.toContain(' ');
});

describe('Arabic’s digits (NAME-1, ACT-18)', () => {
  it('[NAME-1] pages after a place: “pp. 542–544”', async () => {
    expect([[542], [544, 543, 542], [1, 3, 5, 7]].map((p) => pagesNote(p))).toEqual([`p.${NBSP}542`, `pp.${NBSP}542–544`, `pp.${NBSP}1, 3, 5, …`]);
    await i18n.changeLanguage('ar');
    expect([[542], [544, 543, 542], [1, 3, 5, 7]].map((p) => pagesNote(p))).toEqual([`ص${NBSP}٥٤٢`, `ص${NBSP}٥٤٢–٥٤٤`, `ص${NBSP}١، ٣، ٥، …`]);
  });

  it('[NAME-1] the pages read in a reading session, and the same pages typed back', async () => {
    const pages = [45, 46, 47, 60];
    expect(formatPageRanges(pages)).toBe('45–47, 60');
    await i18n.changeLanguage('ar');
    expect(formatPageRanges(pages)).toBe('٤٥–٤٧، ٦٠');
    expect(parsePageRanges(formatPageRanges(pages))).toEqual(pages);
  });

  it('[ACT-18] the calendars’ weeks, the month said once', async () => {
    expect([heatmap.weekTitle('2026-10-25', TODAY), heatmap.weekTitle('2026-09-27', TODAY), heatmap.weekTitle('2025-11-02', TODAY)]).toEqual(['Oct 25 – 31', 'Sep 27 – Oct 3', 'Nov 2 – 8, 2025']);
    expect([calendar.weekTitle('2026-11-01'), calendar.weekTitle('2026-10-25')]).toEqual(['Nov 1 – 7', 'Oct 25 – 31']);
    await i18n.changeLanguage('ar');
    expect([heatmap.weekTitle('2026-10-25', TODAY), heatmap.weekTitle('2026-09-27', TODAY), heatmap.weekTitle('2025-11-02', TODAY)]).toEqual(['٢٥ – ٣١ أكتوبر', '٢٧ سبتمبر – ٣ أكتوبر', '٢ – ٨ نوفمبر ٢٠٢٥']);
    expect([calendar.weekTitle('2026-11-01'), calendar.weekTitle('2026-10-25')]).toEqual(['١ – ٧ نوفمبر', '٢٥ – ٣١ أكتوبر']);
  });
});
