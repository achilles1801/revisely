// Edit schedule's days rest on their dates even if Reanimated never draws what it was told after the rows were measured (BEHAVIOUR.md
// SCHED-9). Found in E2E (Nov 30 2026, Android, run 46395251179): the second and third days drawn 16 and 32 points too high, over each
// other, in a list 183 points tall instead of 231. Reanimated on Android keeps its updates back while a React commit waits to be
// mounted, and the measured heights arrive in such a commit; that once, they were never drawn. Here Reanimated draws nothing after the
// first frame: a shared value keeps what it was made with, as on that screen.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

/** Frozen: nothing set after a shared value is made is ever drawn. Off: drawn at the next render, as Reanimated's mock does. */
const mockReanimated = { frozen: true };
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useRef } = require('react');
  return {
    ...mock,
    useSharedValue: (init: unknown) => {
      const ref = useRef(null);
      if (!ref.current) {
        let value = init;
        ref.current = { get value() { return value; }, set value(v) { if (!mockReanimated.frozen) value = v; } };
      }
      return ref.current;
    },
    useFrameCallback: () => ({ setActive: () => undefined, isActive: false, callbackId: -1 }),
    withTiming: (to: number) => to,
    withSpring: (to: number) => to,
  };
});
require('react-native-gesture-handler/jestSetup');
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: async () => undefined,
  selectionAsync: async () => undefined,
  notificationAsync: async () => undefined,
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
}));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
jest.mock('../../../src/design/haptics', () => ({ useHaptics: () => ({ impact: () => undefined, selection: () => undefined, notify: () => undefined }) }));

import { ReorderableDayList, type ScrollLink } from '../../../src/components/plan/ReorderableDayList';
import { ReorderableRows } from '../../../src/components/v2/ReorderableRows';

const scroll = { ref: { current: null }, offset: { value: 0 }, contentHeight: { value: 2000 } } as unknown as ScrollLink;
const today = new Date(2026, 10, 3);
// The screen's own days: Juz 1 and 30; Juz 30; and a third whose text takes two lines.
const DAYS = [[1, 2, 3, 582, 583], [591, 592], [601, 602, 603, 604, 1, 2, 582]];
const Days = ({ days = DAYS }: { days?: number[][] }) => (
  <ReorderableDayList days={days} today={today} scroll={scroll} onPressDay={() => undefined} onMove={() => undefined} onDelete={() => undefined} />
);
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, any>;
/** Where a row is drawn: where React lays it out, and how far Reanimated has moved it. */
const drawnAt = (id: string) => {
  const s = flat(id);
  return (s.top ?? 0) + ((s.transform ?? []).find((t: Record<string, number>) => 'translateY' in t)?.translateY ?? 0);
};
/** How tall the list is drawn: what Reanimated says, between React's bounds (as the phone's layout clamps it). */
const tall = () => {
  const s = flat('day-list');
  return Math.min(Math.max(s.height, s.minHeight ?? 0), s.maxHeight ?? Infinity);
};
/** A row's text is measured, as the phone does after the first frame. */
const measure = (row: number, height: number) => {
  let at: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId(`day-title-${row}`);
  while (at && typeof at.props.onLayout !== 'function') at = at.parent;
  return act(async () => fireEvent(at!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 250, height } } }));
};

beforeEach(() => {
  mockReanimated.frozen = true;
});

it('[SCHED-9] the rows measured, and Reanimated never draws what followed: every day is on its date, and the list is as tall as they are', async () => {
  render(<Days />);
  // Before: the height a row is taken to have.
  expect([0, 1, 2].map((i) => drawnAt(`day-row-${i}`))).toEqual([0, 61, 122]);
  expect(tall()).toBe(183);
  // The third day's text takes two lines: every row is as tall as it, 77 points.
  for (const [row, height] of [[0, 38], [1, 38], [2, 57]]) await measure(row, height);
  expect([0, 1, 2].map((i) => drawnAt(`day-row-${i}`))).toEqual([0, 77, 154]);
  expect([0, 1, 2].map((i) => flat(`day-row-${i}`).height)).toEqual([77, 77, 77]);
  expect(tall()).toBe(231);
});

it('[SCHED-9] a larger text later: the same', async () => {
  render(<Days />);
  for (const row of [0, 1, 2]) await measure(row, 57);
  for (const row of [0, 1, 2]) await measure(row, 96);
  expect([0, 1, 2].map((i) => drawnAt(`day-row-${i}`))).toEqual([0, 116, 232]);
  expect(tall()).toBe(348);
});

it('[SCHED-9] a day added: it is under the others, and once the list has had its time to grow it is as tall as they are', async () => {
  const view = render(<Days />);
  for (const row of [0, 1, 2]) await measure(row, 57);
  view.rerender(<Days days={[...DAYS, []]} />);
  // While it grows its height is Reanimated's, between what it was and what it will be.
  expect(flat('day-list')).toMatchObject({ minHeight: 231, maxHeight: 308 });
  await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
  expect([0, 1, 2, 3].map((i) => drawnAt(`day-row-${i}`))).toEqual([0, 77, 154, 231]);
  expect(tall()).toBe(308);
  // And measured again after that: nothing it drew on the way holds it back.
  for (const row of [0, 1, 2, 3]) await measure(row, 96);
  expect(tall()).toBe(464);
});

it('[SCHED-9] days folded away: it may shrink with the rows still gliding, and then is as tall as those left', async () => {
  const view = render(<Days />);
  for (const row of [0, 1, 2]) await measure(row, 57);
  view.rerender(<Days days={DAYS.slice(0, 2)} />);
  expect(flat('day-list')).toMatchObject({ minHeight: 154, maxHeight: 231 });
  await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
  expect(flat('day-list')).toMatchObject({ minHeight: 154, maxHeight: 154 });
  expect(tall()).toBe(154);
});

it('[SCHED-9] with Reanimated drawing, a day moved is where it was dropped, and measured again it stays there', async () => {
  mockReanimated.frozen = false;
  const view = render(<Days />);
  for (const row of [0, 1, 2]) await measure(row, 57);
  // The second day before the first (as the parent does after a drop, or VoiceOver's Move up).
  view.rerender(<Days days={[DAYS[1], DAYS[0], DAYS[2]]} />);
  await act(async () => {});
  view.rerender(<Days days={[DAYS[1], DAYS[0], DAYS[2]]} />);
  const byTitle = [0, 1, 2].map((i) => [screen.getByTestId(`day-title-${i}`).props.children, drawnAt(`day-row-${i}`)]);
  expect(byTitle.map(([, y]) => y)).toEqual([0, 77, 154]);
});

it('[SCHED-9] the sections’ rows (Arrange sections) rest the same way', async () => {
  const rows = [{ k: 'a' }, { k: 'b' }, { k: 'c' }];
  render(
    <ReorderableRows
      rows={rows}
      keyOf={(r) => r.k}
      renderRow={(r) => <Text testID={`row-text-${r.k}`}>{r.k}</Text>}
      accessibility={(r) => ({ label: r.k })}
      scroll={scroll}
      onMove={() => undefined}
      testID="rows"
    />,
  );
  let at: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId('row-text-c');
  while (at && typeof at.props.onLayout !== 'function') at = at.parent;
  await act(async () => fireEvent(at!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 90 } } }));
  expect(['a', 'b', 'c'].map((k) => drawnAt(`rows-row-${k}`))).toEqual([0, 90, 180]);
  expect(flat('rows').height).toBe(270);
});
