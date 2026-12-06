// Memorization as one line you scrub (Revisely Dev, the Memorization page's picker): the words under the bead are the day it
// stands on; a month, Today and VoiceOver's two moves take the bead to a stop; a day with something opens; a break is one stop;
// Continue opens the memorizing page at the surah's first ayah not memorized. The line's own rules: lib/memorizing/scrubLine.test.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { MemorizationScrub, stopWords } from '../MemorizationScrub';
import { scrubLine, type ScrubItem } from '../../../lib/memorizing/scrubLine';
import { ayahCount, ayahKey, pageOfAyah } from '../../../lib/ayahKeys';
import { surahName } from '../../../lib/passages';

const mockPalette = require('../../../theme/v2').paletteV2(true, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: true }) }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
let mockPages: { pageNumber: number; status: string; verses?: number[] | null }[] = [];
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: mockPages }) }));
let mockSets: unknown = { on: false };
jest.mock('../../../hooks/useSurahSets', () => ({ useSurahSets: () => mockSets }));
jest.mock('../../../navigation/PagerTabs', () => ({ usePagerGesture: () => null }));
const mockTick = jest.fn();
jest.mock('../../../design/haptics', () => ({ useHaptics: () => ({ selection: mockTick }) }));

const ayahs = (day: string, sura: number, from: number, to: number): ScrubItem => ({
  day,
  pages: [],
  verses: Array.from({ length: to - from + 1 }, (_, i) => ayahKey(sura, from + i)),
});
const page = (day: string, ...pages: number[]): ScrubItem => ({ day, pages });
const TODAY = '2026-12-06';
// Names keep their words together with no-break spaces and hyphens: plain ones here.
const plain = (s: string) => s.replace(/\u00A0/g, ' ').replace(/\u2011/g, '-');
const words = () => [plain(screen.getByTestId('scrub-much').props.children), plain(screen.getByTestId('scrub-rest').props.children)];
const move = (name: 'increment' | 'decrement') => fireEvent(screen.getByTestId('scrub-stage'), 'accessibilityAction', { nativeEvent: { actionName: name } });

function show(items: ScrubItem[], extra: Partial<React.ComponentProps<typeof MemorizationScrub>> = {}) {
  return render(<MemorizationScrub items={items} today={TODAY} pages={102} share="17%" {...extra} />);
}

beforeEach(() => {
  mockNavigate.mockClear();
  mockTick.mockClear();
  mockPages = [];
  mockSets = { on: false };
});

describe('the line you scrub', () => {
  it('nothing memorized: today alone under the bead, nothing to open, no way back to Today', () => {
    const onOpenDay = jest.fn();
    show([], { onOpenDay });
    expect(words()).toEqual(['Nothing memorized', 'Today']);
    expect(screen.getByTestId('scrub-detail').props.accessibilityState?.disabled).toBe(true);
    expect(screen.queryByTestId('scrub-today')).toBeNull();
    expect(screen.getByTestId('scrub-month-2026-12')).toBeTruthy();
    // VoiceOver has nowhere to go.
    expect(screen.getByTestId('scrub-stage').props.accessibilityActions).toEqual([]);
  });

  it('a few days: it opens on today; an earlier day says how much, when and where, and opens that day', () => {
    const onOpenDay = jest.fn();
    show([ayahs('2026-12-04', 17, 1, 5)], { onOpenDay });
    expect(words()).toEqual(['Nothing memorized', 'Today']);
    move('decrement');
    expect(words()).toEqual(['Nothing memorized', 'Yesterday']);
    move('decrement');
    expect(words()[0]).toBe('5 ayahs');
    expect(words()[1]).toBe('Fri 4 Dec · Al-Isra, 1st page · start');
    fireEvent.press(screen.getByTestId('scrub-detail'));
    expect(onOpenDay).toHaveBeenCalledWith('2026-12-04');
    // At the line's first day there is no earlier; Today goes back, and is gone once there.
    expect(screen.getByTestId('scrub-stage').props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['increment']);
    fireEvent.press(screen.getByTestId('scrub-today'));
    expect(words()).toEqual(['Nothing memorized', 'Today']);
    expect(screen.queryByTestId('scrub-today')).toBeNull();
    // A tap that goes somewhere is not a scrub: no tick.
    expect(mockTick).not.toHaveBeenCalled();
  });

  it('a break is one stop that says how long and when; a month goes to its last day', () => {
    show([page('2026-11-03', 377), page('2026-11-25', 378), ayahs('2026-12-04', 17, 1, 5)]);
    // 3 Nov | 21 days off | 25 Nov | 8 days off | 4 Dec | 5 Dec | today
    expect(screen.getByTestId('scrub-gap-2026-11-04').props.children).toBe('21 days off');
    expect(screen.getByTestId('scrub-gap-2026-11-26').props.children).toBe('8 days off');
    fireEvent.press(screen.getByTestId('scrub-month-2026-11'));
    expect(words()).toEqual(['1 page', 'Wed 25 Nov · An-Naml, 2nd page']);
    expect(screen.getByTestId('scrub-month-2026-11').props.accessibilityState).toEqual({ selected: true });
    move('decrement');
    expect(words()).toEqual(['No memorizing', '21 days off · 4–24 Nov']);
    expect(screen.getByTestId('scrub-detail').props.accessibilityState?.disabled).toBe(true);
    move('decrement');
    expect(words()[1]).toBe('Tue 3 Nov · An-Naml, 1st page');
    // A break that runs into the next month is that month's.
    move('increment');
    move('increment');
    move('increment');
    expect(words()).toEqual(['No memorizing', '8 days off · 26 Nov – 3 Dec']);
    expect(screen.getByTestId('scrub-month-2026-12').props.accessibilityState).toEqual({ selected: true });
  });

  it('today with something says "so far"; a day only worked on says so; the day a surah was finished says it', () => {
    const n = ayahCount(112);
    const line = scrubLine([ayahs('2026-12-03', 112, 1, n), ayahs(TODAY, 17, 1, 2)], TODAY, [{ day: '2026-12-05' }]);
    const of = (day: string) => stopWords(line.stops.find((s) => s.kind === 'day' && s.day === day)!, TODAY);
    expect(of(TODAY).much).toBe('2 ayahs so far');
    expect(of('2026-12-05')).toEqual({ much: 'Worked on', rest: 'Yesterday · Nothing marked', gold: false });
    expect(of('2026-12-03')).toEqual({ much: `${n} ayahs`, rest: `Thu 3 Dec · Finished ${surahName(112)}`, gold: true });
  });

  it('the foot: the pages in all and their share, and ✎', () => {
    const onEditMemorized = jest.fn();
    show([], { onEditMemorized });
    expect(screen.getByTestId('weeks-figure')).toHaveTextContent(/102/);
    expect(screen.getByTestId('weeks-figure')).toHaveTextContent(/pages · 17%/);
    fireEvent.press(screen.getByTestId('weeks-edit'));
    expect(onEditMemorized).toHaveBeenCalled();
  });

  it("with Your surahs: Home's card, Continue opening the memorizing page at the first ayah not memorized (MEM-16); none chosen, the way to choose", () => {
    mockPages = [{ pageNumber: 282, status: 'in_progress', verses: [ayahKey(17, 1), ayahKey(17, 2)] }];
    mockSets = { on: true, model: { current: { surah: 17, memorized: 0.3, pages: 11.7 }, sealed: [30] } };
    const view = show([ayahs('2026-12-04', 17, 1, 2)]);
    expect(screen.getByTestId('today-active-name')).toHaveTextContent(surahName(17));
    fireEvent.press(screen.getByTestId('today-active-continue'));
    expect(mockNavigate).toHaveBeenCalledWith('QuranReader', { pageNumber: pageOfAyah(ayahKey(17, 3)), memorizing: true });
    fireEvent.press(screen.getByTestId('weeks-seals'));
    expect(mockNavigate).toHaveBeenCalledWith('SurahSets', { view: 'seals' });
    view.unmount();
    mockSets = { on: true, model: { current: null, sealed: [] } };
    show([]);
    expect(screen.queryByTestId('today-active-surah')).toBeNull();
    expect(screen.queryByTestId('weeks-seals')).toBeNull();
  });
});
