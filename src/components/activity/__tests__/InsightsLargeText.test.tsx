// Activity's sections at the largest text (CLAUDE.md, UI traps; Overview had the same fix, #390): the one tab's rows and
// each section's own page (ACT-35). Every piece is chrome, so it stops growing at 1.4×; side-by-side figures stack.
import React from 'react';
import { Dimensions, Text } from 'react-native';
import { act, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { InsightsView, type InsightsData } from '../InsightsView';
import { INSIGHTS_SECTIONS, type InsightsSection } from '../../../lib/activitySections';


const mockPalette = new Proxy({}, { get: (_t, k) => (k === 'heat' || k === 'heatInk' ? ['#000000', '#000000', '#000000', '#000000', '#000000'] : '#000000') });
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: [], user: { smartTrackingEnabled: true } }) }));
jest.mock('../../../lib/revo/open', () => ({ openRevo: jest.fn() }));
jest.mock('../../../lib/revo/useRevoContext', () => ({ useRevoContext: () => ({ sources: () => null }) }));
// Memorization's page holds Your surahs' row, which navigates (SEAL-7).
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../services/firestoreService', () => ({ getActivityItemsBetween: jest.fn(async () => ({ revisions: [], memorized: [], reads: [] })) }));

const METRICS = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };
const TODAY = '2026-11-03';
const JUZ30 = Array.from({ length: 23 }, (_, i) => 582 + i);
const localAt = (day: string, h: number) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), h, 10).getTime();
const dayBefore = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
// Everything Insights can show: twelve timed revisions (Pace), pages left unrevised, weak pages, a month
// of memorizing, Juz 4 untouched for 41 days.
const data: InsightsData = {
  today: TODAY,
  memorized: new Set([...JUZ30, ...Array.from({ length: 20 }, (_, i) => 62 + i)]),
  learning: new Set(),
  rating: (p) => (p === 585 ? 2 : 4),
  ratedWeak: new Map([[585, 3]]),
  revised: Array.from({ length: 13 }, (_, n) => {
    const day = dayBefore(n);
    return { day, countsFor: day, pages: JUZ30.slice(0, 20), skipped: [], minutes: 36 + n, occurredAt: localAt(day, 6) };
  }),
  read: [],
  memorizations: [
    { day: '2026-10-20', pages: [600] },
    { day: '2026-10-29', pages: [601, 602] },
  ],
  capacity: 20,
  revo: true,
  smartTracking: true,
  range: 30,
  lastRevisedOn: new Map(Array.from({ length: 20 }, (_, i) => [62 + i, '2026-09-23'] as [number, string])),
};

const flat = (st: unknown): Record<string, unknown> => (Array.isArray(st) ? Object.assign({}, ...st.map(flat)) : ((st as Record<string, unknown>) ?? {}));
// Words and numbers only: an icon is a Text holding its glyph (a private-use character).
const words = (c: unknown): string =>
  Array.isArray(c) ? c.map(words).join('') : typeof c === 'string' || typeof c === 'number' ? String(c).replace(/[-]/g, '') : '';
const uncapped = () =>
  screen
    .UNSAFE_getAllByType(Text)
    .filter((t) => words(t.props.children).trim() !== '')
    .filter((t) => !(typeof t.props.maxFontSizeMultiplier === 'number' && t.props.maxFontSizeMultiplier <= 1.4))
    .map((t) => words(t.props.children));

let dims: jest.SpyInstance;
const actions = { onReviseTomorrow: jest.fn(), onPlanIt: jest.fn(), onOpenPage: jest.fn(), onOpenDay: jest.fn(), onOpenCalendar: jest.fn() };
/** A section's own page, or with none the tab's rows. */
function open(section?: InsightsSection, fontScale = 3.1) {
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      {section ? (
        <InsightsView data={data} {...actions} sections={{ order: [section], hidden: [] }} alone />
      ) : (
        <InsightsView data={data} {...actions} mode="rows" onOpenSection={jest.fn()} />
      )}
    </SafeAreaProvider>,
  );
}

describe('Activity’s sections at the largest text', () => {
  afterEach(async () => {
    dims?.mockRestore();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
  });

  it('every text in the rows stops growing at 1.4×', () => {
    open();
    expect(screen.getByTestId('insights-row-coverage')).toBeTruthy();
    expect(uncapped()).toEqual([]);
  });

  it.each(INSIGHTS_SECTIONS.filter((id) => id !== 'recitation' && id !== 'gaps'))('every text on %s’s page stops growing at 1.4×', (id) => {
    open(id);
    expect(uncapped()).toEqual([]);
  });

  it('[SEAL-7] Your surahs’ row on Memorization’s page: its words stop growing at 1.4× too', () => {
    open('memorization');
    const row = screen.getByTestId('surah-sets-row');
    const texts = within(row).UNSAFE_getAllByType(Text).filter((t) => words(t.props.children).trim() !== '');
    expect(texts.map((t) => words(t.props.children))).toEqual(expect.arrayContaining(['Your surahs']));
    expect(texts.filter((t) => !(typeof t.props.maxFontSizeMultiplier === 'number' && t.props.maxFontSizeMultiplier <= 1.4)).map((t) => words(t.props.children))).toEqual([]);
  });

  it('a figure’s right-hand words go under it rather than squeeze it', () => {
    open('memorization');
    expect(flat(screen.getByTestId('insights-memorization-figure').props.style).flexWrap).toBe('wrap');
  });
});
