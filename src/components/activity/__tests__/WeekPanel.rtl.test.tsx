// The week's swipe right to left (BEHAVIOUR.md ACT-46, LANG-1): earlier weeks are to the right, so a swipe left shows last week,
// and the row moves the other way. And the tab pager waits for it (TAB-2): the days' swipe blocks the pager's.
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

jest.mock('react-native/Libraries/ReactNative/I18nManager', () => {
  const actual = jest.requireActual('react-native/Libraries/ReactNative/I18nManager').default;
  return { __esModule: true, default: { ...actual, isRTL: true, getConstants: () => ({ ...actual.getConstants(), isRTL: true }) } };
});
const mockSprings: number[] = [];
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useRef } = require('react');
  return {
    ...mock,
    useSharedValue: (init: unknown) => {
      const ref = useRef(null);
      if (!ref.current) ref.current = { value: init };
      return ref.current;
    },
    useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
    withTiming: (to: number) => to,
    withSpring: (to: number) => {
      mockSprings.push(to);
      return to;
    },
  };
});
require('react-native-gesture-handler/jestSetup');
const mockPager: { current: unknown } = { current: null };
jest.mock('../../../navigation/PagerTabs', () => ({ ...jest.requireActual('../../../navigation/PagerTabs'), usePagerGesture: () => mockPager.current }));

import { Gesture, State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { WeekPanel } from '../WeekPanel';
import { paletteV2 } from '../../../theme/v2';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

const show = (back = 0, day = '2026-11-25') =>
  render(
    <WeekPanel today="2026-11-25" day={day} back={back} most={10} onBack={jest.fn()} onToday={jest.fn()} onPick={jest.fn()} onOpen={jest.fn()} data={{ revised: [], memorized: [], read: [], noteDays: new Set() }} />,
  );
const swipe = (dx: number) =>
  act(() => {
    fireGestureHandler(getByGestureTestId('week-swipe'), [{ state: State.BEGAN }, { state: State.ACTIVE, translationX: Math.sign(dx) * 14 }, { state: State.ACTIVE, translationX: dx }, { state: State.END, translationX: dx }]);
  });

beforeEach(() => {
  mockSprings.length = 0;
  mockPager.current = null;
});

it('[ACT-46] right to left, a swipe left shows last week and a swipe right stays on this one', () => {
  show();
  swipe(500);
  expect(mockSprings).toEqual([0]);
  screen.unmount();
  show();
  swipe(-500);
  expect(mockSprings[mockSprings.length - 1]).toBe(-1);
});

it('[ACT-46] right to left, a week stands by its start, so last week is at the right', () => {
  show(1, '2026-11-18');
  const beside = (day: string) => StyleSheet.flatten(screen.getByTestId(`calendar-week-beside-${day}`, { includeHiddenElements: true }).props.style) as { start: number };
  // A week's place on the screen is the row's and its own in it (WeekPanel.test: the row holds every week it draws).
  const row = StyleSheet.flatten(screen.getByTestId('week-row').props.style) as { marginStart: number };
  expect(row.marginStart + beside('2026-11-22').start).toBeGreaterThanOrEqual(0);
  expect(row.marginStart + beside('2026-11-08').start).toBeLessThan(0);
  const shown = StyleSheet.flatten(screen.getByTestId('calendar-week-shown').props.style) as { marginStart: number };
  expect(row.marginStart + shown.marginStart).toBeLessThan(0);
});

// A text with no alignment doesn't turn on iOS (direction.ts): "٢٠ من ٢٠" stood at the far end, away from its ring (the Pro Max
// pictures, Nov 30 2026; Android's were right).
it('[ACT-45] every text of the card starts where its line does, the figure too', () => {
  const TODAY = '2026-11-25';
  render(
    <WeekPanel
      today={TODAY}
      day={TODAY}
      back={0}
      most={13}
      onBack={jest.fn()}
      onToday={jest.fn()}
      onPick={jest.fn()}
      onOpen={jest.fn()}
      data={{ revised: [{ day: TODAY, countsFor: TODAY, pages: [582, 583], assigned: [582, 583], minutes: 41 }], memorized: [], read: [], noteDays: new Set() } as never}
    />,
  );
  const align = (id: string) => (StyleSheet.flatten(screen.getByTestId(id).props.style) as { textAlign?: string }).textAlign;
  expect(align('preview-ring-figure')).toBe('left');
});

it('[ACT-46] [TAB-2] the tab pager waits for the days’ swipe', () => {
  const pager = Gesture.Pan();
  mockPager.current = pager;
  show();
  const pan = getByGestureTestId('week-swipe') as unknown as { config: { blocksHandlers?: unknown[] } };
  expect(pan.config.blocksHandlers).toContain(pager);
  // A vertical drag is the page's: the swipe gives up on it.
  expect(pan.config).toMatchObject({ failOffsetYStart: -10, failOffsetYEnd: 10, activeOffsetXStart: -12, activeOffsetXEnd: 12 });
});
