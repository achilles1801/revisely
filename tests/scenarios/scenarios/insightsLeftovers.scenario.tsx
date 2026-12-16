// Insights' leftovers (Majd, Nov 30 2026: "u can fix the small leftovers"): a bracket is never broken (ACT-22), and Arabic's page numbers and weeks are in its own digits (NAME-1, ACT-18).
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { lineWidth } from '../../../jest/staticFit';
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

it.each(['en', 'ar'] as const)('[ACT-22] in %s, the days in a bracket stay on one line', async (lang) => {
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
