// [MEM-20] Memorization, "The page you're on": the surah being memorized as its pages, what is memorized lit, the week driving the
// page, and Continue. With nothing, a few days, a break, a long surah, a day's large number and none chosen (Majd, Nov 27 2026: the
// UI is never broken on edge data).
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ayahKey, ayahsOnPage } from '../../../lib/ayahKeys';

jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true), theme: {}, isDark: true }) };
});
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
let mockPages: { pageNumber: number; status: string; verses?: number[] | null }[] = [];
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: mockPages }) }));
let mockCurrent: number | null = 17;
let mockOn = true;
jest.mock('../../../hooks/useSurahSets', () => ({
  useSurahSets: () => ({ on: mockOn, model: { current: mockCurrent == null ? null : { surah: mockCurrent }, sealed: [] } }),
}));
// The page's image is the phone's copy or fetched: here there is one at once.
jest.mock('../../../lib/pageCache', () => ({ getCachedPageUri: (page: number) => `file:///pages/${page}.png`, cachePage: async () => null }));

import { MemorizationPageOn } from '../MemorizationPageOn';

// Saturday 5 December 2026; a week runs Sunday to Saturday. Al-Isra (17) is on pages 282 to 293: 17:1–7 on 282.
const TODAY = '2026-12-05';
const verses = (sura: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ayahKey(sura, from + i));
const item = (day: string, sura: number, from: number, to: number) => ({ day, pages: [] as number[], verses: verses(sura, from, to) });
const part = (page: number, v: number[]) => ({ pageNumber: page, status: 'in_progress', verses: v });
const whole = (page: number) => ({ pageNumber: page, status: 'memorized' });
const HIDDEN = { includeHiddenElements: true } as const;
const words = (id: string) => {
  const el = screen.queryByTestId(id, HIDDEN);
  if (!el) return null;
  const out: string[] = [];
  const walk = (n: any) => (typeof n === 'string' ? out.push(n) : n?.children?.forEach(walk));
  walk(el);
  return out.join('').replace(/\u00a0/g, ' ').replace(/\u2011/g, '-');
};
const has = (id: string) => screen.queryAllByTestId(id, HIDDEN).length > 0;
const action = async (id: string, name: 'increment' | 'decrement') => {
  await act(async () => {
    fireEvent(screen.getByTestId(id), 'accessibilityAction', { nativeEvent: { actionName: name } });
  });
};
type Props = React.ComponentProps<typeof MemorizationPageOn>;
const show = async (props: Partial<Props> = {}) => {
  const view = render(<MemorizationPageOn items={[]} today={TODAY} {...props} />);
  // Reduce Motion's answer and the icons' fonts.
  await act(async () => {});
  return view;
};

beforeEach(() => {
  mockNavigate.mockClear();
  mockPages = [];
  mockCurrent = 17;
  mockOn = true;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

describe("[MEM-20] The page you're on", () => {
  it('nothing memorized yet: the first page, all of it faint, gold where Continue starts, an empty week, and Continue opens the memorizing page', async () => {
    await show();
    expect(words('pageon-surah')).toMatch(/^Al-Isra/);
    expect(words('pageon-sub')).toBe('Page 1 of 12 · 7 ayahs left on it');
    expect(screen.getByTestId('pageon-dashes', HIDDEN).props.children).toHaveLength(12);
    expect(has('pageon-page-282')).toBe(true);
    // One veil over the whole page; the first ayah's lines marked in the margin.
    expect(screen.getAllByTestId('pageon-veil', HIDDEN)).toHaveLength(screen.getAllByTestId(/^pageon-page-/, HIDDEN).length);
    expect(has('pageon-next-margin')).toBe(true);
    expect(has('pageon-whole')).toBe(false);
    expect(words('pageon-line-text')).toBe('Nothing memorized yet this week');
    expect(has('pageon-dots')).toBe(false);
    for (const d of ['2026-11-29', '2026-12-05']) expect(has(`pageon-day-count-${d}`)).toBe(false);
    fireEvent.press(screen.getByTestId('pageon-continue'));
    expect(mockNavigate).toHaveBeenCalledWith('QuranReader', { pageNumber: 282, memorizing: true });
  });

  it('a few days: what is left on the page, the week in one line, a day with its number; a tapped day says itself, washes its ayahs and opens', async () => {
    mockPages = [part(282, verses(17, 1, 5))];
    const onOpenDay = jest.fn();
    await show({ items: [item('2026-12-03', 17, 1, 2), item('2026-12-04', 17, 3, 5)], sessions: [{ day: '2026-12-01' }], onOpenDay });
    expect(words('pageon-sub')).toBe('Page 1 of 12 · 2 ayahs left on it');
    expect(words('pageon-line-text')).toBe('This week · 5 ayahs');
    expect(words('pageon-day-count-2026-12-04')).toBe('3');
    expect(words('pageon-day-count-2026-12-03')).toBe('2');
    // A session with nothing marked is a ring; a day with nothing has neither.
    expect(has('pageon-day-worked-2026-12-01')).toBe(true);
    expect(has('pageon-day-worked-2026-11-30')).toBe(false);
    // The line is not a button until a day is tapped.
    expect(screen.getByTestId('pageon-line').props.accessibilityRole).toBe('text');
    expect(has('pageon-day-box')).toBe(false);
    fireEvent.press(screen.getByTestId('pageon-day-2026-12-04'));
    expect(words('pageon-line-text')).toMatch(/^Yesterday · 3 ayahs · .*Al-Isra/);
    expect(has('pageon-day-box')).toBe(true);
    fireEvent.press(screen.getByTestId('pageon-line'));
    expect(onOpenDay).toHaveBeenCalledWith('2026-12-04');
    // Tapped again, it is let go.
    fireEvent.press(screen.getByTestId('pageon-day-2026-12-04'));
    expect(words('pageon-line-text')).toBe('This week · 5 ayahs');
    expect(has('pageon-day-box')).toBe(false);
  });

  it("the week drives the page: a break is one page that says how long; the week before it turns to the page it reached; this week, back to where Continue starts", async () => {
    // 17:1–7 (page 282, whole) on 10 November; 17:8–9 (page 283) yesterday: two whole weeks with nothing between... and one more.
    mockPages = [whole(282), part(283, verses(17, 8, 9))];
    await show({ items: [item('2026-11-10', 17, 1, 7), item('2026-12-04', 17, 8, 9)] });
    expect(words('pageon-sub')).toBe('Page 2 of 12 · 8 ayahs left on it');
    expect(has('pageon-dots')).toBe(true);
    await action('pageon-line', 'decrement');
    expect(words('pageon-line-text')).toBe('2 weeks off · 15–28 Nov');
    expect(has('pageon-break-2026-11-15')).toBe(true);
    // The page stays through a break.
    expect(words('pageon-sub')).toBe('Page 2 of 12 · 8 ayahs left on it');
    await action('pageon-line', 'decrement');
    expect(words('pageon-line-text')).toBe('8–14 Nov · 1 page');
    expect(words('pageon-sub')).toBe('Page 1 of 12 · All memorized');
    expect(has('pageon-whole')).toBe(true);
    // The earliest week: no further back.
    expect(screen.getByTestId('pageon-line').props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['increment']);
    await action('pageon-line', 'increment');
    await action('pageon-line', 'increment');
    expect(words('pageon-line-text')).toBe('This week · 2 ayahs');
    expect(words('pageon-sub')).toBe('Page 2 of 12 · 8 ayahs left on it');
  });

  it('the page turns through the surah, first page to last and no further', async () => {
    await show();
    const names = () => screen.getByTestId('pageon-window').props.accessibilityActions.map((a: { name: string }) => a.name);
    expect(names()).toEqual(['increment']);
    await action('pageon-window', 'increment');
    expect(words('pageon-sub')).toBe('Page 2 of 12 · 10 ayahs left on it');
    expect(names()).toEqual(['increment', 'decrement']);
    for (let i = 0; i < 10; i++) await action('pageon-window', 'increment');
    expect(words('pageon-sub')).toMatch(/^Page 12 of 12 · /);
    expect(names()).toEqual(['decrement']);
    // Gold in the margin only on the page Continue starts on.
    expect(has('pageon-next-margin')).toBe(false);
  });

  it('back from Continue with the page finished: it shows whole, then turns to where memorizing goes on', async () => {
    jest.useFakeTimers();
    try {
      mockPages = [part(282, verses(17, 1, 5))];
      const { rerender } = await show({ items: [item('2026-12-04', 17, 1, 5)] });
      expect(words('pageon-sub')).toBe('Page 1 of 12 · 2 ayahs left on it');
      mockPages = [whole(282)];
      rerender(<MemorizationPageOn items={[item('2026-12-04', 17, 1, 5), item(TODAY, 17, 6, 7)]} today={TODAY} />);
      expect(words('pageon-sub')).toBe('Page 1 of 12 · All memorized');
      expect(has('pageon-whole')).toBe(true);
      await act(async () => {
        jest.advanceTimersByTime(1400);
      });
      expect(words('pageon-sub')).toBe('Page 2 of 12 · 10 ayahs left on it');
    } finally {
      jest.useRealTimers();
    }
  });

  it('a long surah has a dash a page; a short one a single page with nowhere to turn', async () => {
    mockCurrent = 2;
    const long = await show();
    expect(screen.getByTestId('pageon-dashes', HIDDEN).props.children).toHaveLength(48);
    expect(words('pageon-sub')).toMatch(/^Page 1 of 48 · /);
    long.unmount();
    mockCurrent = 112;
    await show();
    expect(words('pageon-sub')).toBe('Page 1 of 1 · 4 ayahs left on it');
    expect(screen.getByTestId('pageon-window').props.accessibilityActions).toEqual([]);
  });

  it("a day's large number stays on one line in its disc, shrinking to fit", async () => {
    const all = ayahsOnPage(2, 'madani1405').concat(...Array.from({ length: 20 }, (_, i) => ayahsOnPage(3 + i, 'madani1405')));
    mockCurrent = 2;
    mockPages = Array.from({ length: 21 }, (_, i) => whole(2 + i));
    await show({ items: [{ day: '2026-12-04', pages: [], verses: all }] });
    const count = screen.getByTestId('pageon-day-count-2026-12-04');
    expect(Number(words('pageon-day-count-2026-12-04'))).toBeGreaterThan(100);
    expect(count.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  });

  it('no surah chosen: the surah of what was marked last, no Continue, and the way to choose one; nothing at all, the week alone', async () => {
    mockCurrent = null;
    mockPages = [part(282, verses(17, 1, 5))];
    const some = await show({ items: [item('2026-12-04', 17, 1, 5)] });
    expect(words('pageon-surah')).toMatch(/^Al-Isra/);
    expect(has('pageon-continue')).toBe(false);
    expect(has('today-choose-surah')).toBe(true);
    fireEvent.press(screen.getByTestId('pageon-surah'));
    expect(mockNavigate).toHaveBeenCalledWith('SurahSets', { choose: true });
    some.unmount();
    mockPages = [];
    await show();
    expect(has('pageon-surah')).toBe(false);
    expect(has('pageon-window')).toBe(false);
    expect(has('today-choose-surah')).toBe(true);
    expect(words('pageon-line-text')).toBe('Nothing memorized yet this week');
    expect(has('pageon-week')).toBe(true);
  });

  it('a day still to come cannot be tapped', async () => {
    await show({ today: '2026-12-02' });
    expect(screen.getByTestId('pageon-day-2026-12-04').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByTestId('pageon-day-2026-12-02').props.accessibilityState).toMatchObject({ disabled: false });
  });
});
