// Pace's page (ACT-63), as rendered: the question and its answer, what can be asked and how, the sheets, the strip, the magnifier, what it
// says with nothing, and that the clock and its words fit any phone at any text size.
import React from 'react';
import { Dimensions, Modal, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useRef } = require('react');
  return { ...mock, useSharedValue: (v: unknown) => useRef({ value: v }).current, runOnJS: (fn: unknown) => fn };
});
require('react-native-gesture-handler/jestSetup');
jest.mock('../../../context/ThemeContext', () => {
  const palette = jest.requireActual('../../../theme/v2').paletteV2(true, 'crimson');
  return { useTheme: () => ({ palette, theme: palette, isDark: true }) };
});
jest.mock('../../../navigation/TabBar', () => ({ useTabBarFootprint: () => 86 }));
jest.mock('../../../lib/revo/presence', () => ({ useRevoFootprint: () => 72 }));
jest.mock('react-native-safe-area-context', () => ({ ...jest.requireActual('react-native-safe-area-context'), useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
const mockTick = jest.fn();
jest.mock('../../../design/haptics', () => ({ ...jest.requireActual('../../../design/haptics'), useHaptics: () => ({ selection: mockTick }) }));

import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { i18n } from '../../../i18n/instance';
import { shiftDay } from '../../../lib/dayKeys';
import type { TimeSources } from '../../../lib/howLong/times';
import { plainText } from '../../../lib/passages';
import { getPagesForJuz } from '../../../lib/quranData';
import { PacePage, type PaceData } from '../PacePage';

const TODAY = '2026-12-02';
const ago = (k: number) => shiftDay(TODAY, -k);
const juz = (...n: number[]) => n.flatMap(getPagesForJuz);
const rev = (k: number, minutes: number, pages: number[]) => ({ day: ago(k), countsFor: ago(k), pages, minutes });
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const sources: TimeSources = {
  ...none,
  revised: [rev(1, 52, juz(30)), rev(18, 47, juz(30)), rev(40, 49, juz(30)), rev(5, 41, juz(29)), rev(33, 46, juz(29))],
  read: [{ day: ago(12), pages: juz(15).slice(0, 12), minutes: 30 }],
};
let uid = 0;
const data = (o: Partial<PaceData> = {}): PaceData => ({ sources, today: TODAY, from: '2026-06-01', memorized: juz(29, 30), plan: { pages: 43, perDay: 10 }, counted: true, uid: `u${(uid += 1)}`, ...o });
let dims: jest.SpyInstance | undefined;
const phone = (width: number, height = 956, fontScale = 1) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale });
};
const draw = (d: PaceData = data(), o: { finding?: boolean; onFound?: () => void } = {}) => render(<PacePage {...d} {...o} />);
const read = () => plainText(screen.getByTestId('pace-words').props.accessibilityLabel);
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
/** An ActionSheet's row runs once the sheet has gone (iOS: the modal's onDismiss). */
const choose = (key: string) => {
  act(() => void fireEvent.press(screen.getByTestId(`sheet-action-${key}`)));
  act(() => screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.()));
};
beforeEach(() => {
  jest.clearAllMocks();
  phone(440);
});
afterEach(async () => {
  cleanup();
  dims?.mockRestore();
  dims = undefined;
  await i18n.changeLanguage('en');
});

it('opens on the juz timed most lately, its answer on the clock, and where it comes from', () => {
  draw();
  expect(read()).toBe('Revising Juz 30 takes 50 minutes. on 3 days in the last 3 months');
  expect(screen.getByTestId('pace-clock-number')).toHaveTextContent('50');
  expect(screen.getByTestId('pace-clock').props.accessibilityLabel).toBe('A clock: 50 minutes');
  expect(screen.getByTestId('pace-chip-juz').props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByTestId('pace-strip').props.accessibilityValue).toEqual({ text: 'Juz 30, 50 minutes' });
});

it('only what they do: a kind with no minutes isn’t there, nor all of it without a plan', () => {
  draw(data({ sources: { ...none, revised: sources.revised }, plan: null }));
  expect(screen.queryByTestId('pace-kind-read')).toBeNull();
  expect(screen.queryByTestId('pace-kind-memorize')).toBeNull();
  expect(screen.queryByTestId('pace-chip-all')).toBeNull();
});

it('the chips: a page, a surah, all of it with its amount a day, and back to the juz it was on', () => {
  draw();
  tap('pace-chip-page');
  expect(read()).toMatch(/^Revising a page takes about 2 minutes\. on 5 days in the last 3 months$/);
  expect(screen.queryByTestId('pace-strip')).toBeNull();
  tap('pace-chip-all');
  expect(read()).toMatch(/^Revising all 43 pages takes about 1 hour 30 minutes\. at 10 pages a day\. 20 minutes a day, for 5 days$/);
  expect(screen.getByTestId('pace-clock-number')).toHaveTextContent(/^1/);
  tap('pace-chip-surah');
  expect(read()).toMatch(/^Revising .+ takes about \d+ minutes?\./);
  tap('pace-chip-juz');
  expect(read()).toMatch(/^Revising Juz 30 /);
});

it('another amount a day: what it would be, and nothing of the schedule changes', () => {
  draw();
  tap('pace-chip-all');
  tap('pace-words-rate');
  expect(screen.getByTestId('sheet-action-rate-10')).toBeTruthy();
  choose('rate-20');
  expect(read()).toMatch(/at 20 pages a day\. would be 45 minutes a day, for 3 days$/);
});

it('another kind, and another period: what there was then, and that kind’s own', () => {
  draw();
  tap('pace-kind-read');
  expect(read()).toMatch(/^Reading /);
  tap('pace-kind-revise');
  tap('pace-words-period');
  choose('week');
  expect(read()).toBe('Revising Juz 30 took 52 minutes. on 1 December in this week');
  tap('pace-words-period');
  choose('2026-11');
  expect(read()).toMatch(/in November$/);
});

it('the days it comes from open as a month, each with its minutes', () => {
  draw();
  tap('pace-words-days');
  expect(screen.getByTestId('pace-calendar')).toBeTruthy();
  expect(plainText(screen.getByTestId(`pace-calendar-${ago(1)}`).props.accessibilityLabel)).toBe('1 December, 52 minutes');
  expect(screen.getByTestId('pace-calendar-total')).toHaveTextContent('52 minutes revising Juz 30 in December');
  tap('pace-calendar-back');
  expect(screen.getByTestId('pace-calendar-total')).toHaveTextContent('47 minutes revising Juz 30 in November');
});

it('a thumb along the strip asks each juz with a time in turn, the nearest, a tick each; the magnifier goes to any of them', () => {
  let clock = 1;
  const now = jest.spyOn(Date, 'now').mockImplementation(() => (clock += 100));
  draw();
  const strip = screen.getByTestId('pace-strip');
  act(() => strip.props.onLayout({ nativeEvent: { layout: { width: 300, height: 58, x: 0, y: 0 } } }));
  act(() => fireGestureHandler(getByGestureTestId('pace-strip-slide'), [{ state: State.BEGAN, x: 295 }, { state: State.ACTIVE, x: 295 }, { state: State.ACTIVE, x: 260 }, { state: State.ACTIVE, x: 40 }, { state: State.END, x: 40 }]));
  expect(read()).toMatch(/^Revising Juz 29 /);
  expect(mockTick).toHaveBeenCalledTimes(2);
  now.mockRestore();
  act(() => fireEvent(strip, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } }));
  expect(read()).toMatch(/^Revising Juz 30 /);
  screen.unmount();
  const onFound = jest.fn();
  draw(data(), { finding: true, onFound });
  expect(plainText(screen.getByTestId('find-juz-29').props.accessibilityLabel)).toBe('Juz 29, 45 minutes');
  expect(screen.getByTestId('find-juz-1').props.accessibilityState).toEqual({ disabled: true });
  tap('find-juz-29');
  expect(onFound).toHaveBeenCalled();
  expect(read()).toMatch(/^Revising Juz 29 /);
});

it('VoiceOver hears the sentence whole, with each coloured word as an action on it', () => {
  draw();
  const words = screen.getByTestId('pace-words');
  expect(words.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['thing', 'days', 'period']);
  act(() => fireEvent(words, 'accessibilityAction', { nativeEvent: { actionName: 'thing' } }));
  expect(screen.getByTestId('find-sheet')).toBeTruthy();
});

it('nothing timed: it says so, and how to have it; with time not counted, ACT-53’s line', () => {
  draw(data({ sources: none }));
  expect(screen.getByTestId('pace-empty-line')).toHaveTextContent('Revise with the timer, or turn on Count my time in Settings, Revision.');
  expect(screen.queryByTestId('pace-clock')).toBeNull();
  screen.unmount();
  draw(data({ sources: none, counted: false }));
  expect(screen.getByTestId('pace-empty-line')).toHaveTextContent(/isn’t counted/);
});

it('it opens again on the one looked at last', () => {
  const d = data();
  draw(d);
  tap('pace-chip-page');
  screen.unmount();
  draw(d);
  expect(read()).toMatch(/^Revising a page/);
});

describe('room: whatever the phone and the text size', () => {
  it.each([320, 375, 402, 440].flatMap((w) => [1, 1.4, 3.1].map((s) => [w, s] as const)))('%s pt at text ×%s: the clock and its words inside the screen', (width, scale) => {
    phone(width, width < 400 ? 667 : 956, scale);
    draw();
    const clock = StyleSheet.flatten(screen.getByTestId('pace-clock').props.style);
    expect(clock.width).toBeLessThanOrEqual(width - 88);
    expect(clock.width).toBeGreaterThanOrEqual(200);
    for (const i of [0, 1, 2, 3]) {
      const s = StyleSheet.flatten(screen.getByTestId(`pace-clock-label-${i}`).props.style);
      const margin = (width - clock.width) / 2;
      expect(margin + s.left).toBeGreaterThanOrEqual(0);
      expect(margin + s.left + s.width).toBeLessThanOrEqual(width);
      expect(s.top).toBeGreaterThanOrEqual(-1);
      expect(s.top + 18).toBeLessThanOrEqual(clock.width + 1);
    }
  });
});

it('in Arabic: its words and the clock’s, with no Latin digit', async () => {
  await i18n.changeLanguage('ar');
  draw();
  expect(read()).not.toMatch(/[0-9a-z]/i);
  expect(screen.getByTestId('pace-clock-number')).toHaveTextContent('٥٠');
});
