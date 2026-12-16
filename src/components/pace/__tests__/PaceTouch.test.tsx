// Pace's "Touch to ask" (ACT-67), as rendered: the bow, a finger on it asking about the surah or juz under it, the answer in its middle,
// what it says with nothing, one page, a surah or a juz timed, and that its words fit an SE and a Pro Max at the largest text, in Arabic too.
import React from 'react';
import { Dimensions, Modal, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';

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
import type { PaceData } from '../PacePage';
import { PaceTouch } from '../PaceTouch';
import { bowLayout, pointAt, along } from '../../../lib/pace/bow';
import { allOf, find, heightOf, lineWidth, type HostNode } from '../../../../jest/staticFit';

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
const draw = (d: PaceData = data(), o: { finding?: boolean; onFound?: () => void } = {}) => render(<PaceTouch {...d} {...o} />);
const text = (id: string) => plainText(String((screen.getByTestId(id).props.children as unknown[] | string) instanceof Array ? (screen.getByTestId(id).props.children as unknown[]).join('') : screen.getByTestId(id).props.children));
const touch = (page: number) => {
  // The bow as drawn: its own width.
  const bow = bowLayout(StyleSheet.flatten(screen.getByTestId('pace-touch-bow').props.style).width as number);
  const at = pointAt(bow, along(page - 0.5), false);
  act(() => fireGestureHandler(getByGestureTestId('pace-touch-pan'), [{ state: State.BEGAN, x: at.x, y: at.y }, { state: State.ACTIVE, x: at.x, y: at.y }, { state: State.END, x: at.x, y: at.y }]));
};

it('[ACT-67] opens on all they have, the bow drawn: memorized and timed solid, memorized and never timed faint, the rest a hairline', () => {
  draw(data({ memorized: juz(28, 29, 30) }));
  expect(text('pace-touch-question')).toBe('Revising all 43 pages');
  expect(screen.getByTestId('pace-touch-time')).toBeTruthy();
  const ids = screen.UNSAFE_root.findAll((n: { props: { testID?: string } }) => /^pace-touch-run-/.test(n.props.testID ?? '')).map((n: { props: { testID: string } }) => n.props.testID);
  expect(ids).toEqual(expect.arrayContaining(['pace-touch-run-none-1', 'pace-touch-run-faint-542', 'pace-touch-run-solid-562']));
});

it('[ACT-67] a finger on Juz 30 asks about the surah under it, then the juz with the Juz choice, with a tick each time it changes', () => {
  draw();
  touch(582);
  expect(text('pace-touch-question')).toBe('Revising An-Naba');
  expect(mockTick).toHaveBeenCalledTimes(1);
  touch(582);
  expect(mockTick).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId('pace-touch-cut-juz'));
  touch(590);
  expect(text('pace-touch-question')).toBe('Revising Juz 30');
  expect(screen.getByTestId('pace-touch-part')).toBeTruthy();
  expect(text('pace-touch-from')).toMatch(/3 days in the last 3 months/);
});

it('[ACT-67] Juz, after a finger on a surah, asks about the juz under it at once; Surah asks about the surah again', () => {
  draw();
  touch(582);
  expect(text('pace-touch-question')).toBe('Revising An-Naba');
  fireEvent.press(screen.getByTestId('pace-touch-cut-juz'));
  expect(text('pace-touch-question')).toBe('Revising Juz 30');
  fireEvent.press(screen.getByTestId('pace-touch-cut-surah'));
  expect(text('pace-touch-question')).toBe('Revising An-Naba');
});

it('[ACT-67] a finger in the middle, or under it on the words, asks nothing and gives no tick; a tap there goes back to all they have', () => {
  mockTick.mockClear();
  draw();
  const bow = bowLayout(StyleSheet.flatten(screen.getByTestId('pace-touch-bow').props.style).width as number);
  for (const [x, y] of [[bow.cx, bow.cy - bow.r / 2], [bow.cx + 20, bow.cy + 40]]) {
    act(() => fireGestureHandler(getByGestureTestId('pace-touch-pan'), [{ state: State.BEGAN, x, y }, { state: State.ACTIVE, x, y }, { state: State.END, x, y }]));
    expect(text('pace-touch-question')).toBe('Revising all 43 pages');
  }
  expect(mockTick).not.toHaveBeenCalled();
  // A finger that starts on the bow follows it, even when it slides into the middle.
  const on = pointAt(bow, along(581.5), false);
  act(() =>
    fireGestureHandler(getByGestureTestId('pace-touch-pan'), [
      { state: State.BEGAN, x: on.x, y: on.y },
      { state: State.ACTIVE, x: on.x, y: on.y },
      { state: State.ACTIVE, x: (on.x + bow.cx) / 2, y: (on.y + bow.cy) / 2 },
      { state: State.END, x: (on.x + bow.cx) / 2, y: (on.y + bow.cy) / 2 },
    ]),
  );
  expect(text('pace-touch-question')).toBe('Revising An-Naba');
  // A tap in the middle goes back to all they have; a tap on the bow asks.
  const tapAt = (x: number, y: number) => act(() => fireGestureHandler(getByGestureTestId('pace-touch-tap'), [{ state: State.BEGAN, x, y }, { state: State.ACTIVE, x, y }, { state: State.END, x, y }]));
  tapAt(bow.cx, bow.cy - bow.r / 2);
  expect(text('pace-touch-question')).toBe('Revising all 43 pages');
  tapAt(on.x, on.y);
  expect(text('pace-touch-question')).toBe('Revising An-Naba');
});

it('[ACT-67] the bow’s pan and tap go side by side, so the pan never takes a tap from the middle; a drag is never a tap', () => {
  draw();
  const detector = screen.UNSAFE_root.findAll((n: { props: { gesture?: { constructor: { name: string } } } }) => n.props.gesture != null)[0];
  expect(detector.props.gesture.constructor.name).toBe('SimultaneousGesture');
  const tap = getByGestureTestId('pace-touch-tap') as unknown as { config: { maxDist?: number } };
  expect(tap.config.maxDist).toBe(10);
});

it('[ACT-67] at rest, Surah or Juz changes nothing until a finger asks', () => {
  draw();
  fireEvent.press(screen.getByTestId('pace-touch-cut-juz'));
  expect(text('pace-touch-question')).toBe('Revising all 43 pages');
});

it('[ACT-67] what to time is one row, Surah and Juz another, in any language', () => {
  draw();
  const kinds = screen.getByTestId('pace-touch-kinds');
  const cuts = screen.getByTestId('pace-touch-cuts');
  expect(within(kinds).getByTestId('pace-touch-kind-revise')).toBeTruthy();
  expect(within(kinds).queryByTestId('pace-touch-cut-surah')).toBeNull();
  expect(within(cuts).getByTestId('pace-touch-cut-surah')).toBeTruthy();
  expect(within(cuts).getByTestId('pace-touch-cut-juz')).toBeTruthy();
});

it('[ACT-67] the number keeps its place: "about"’s line is held when it isn’t about, and the number shrinks to fit the middle', () => {
  draw();
  fireEvent.press(screen.getByTestId('pace-touch-cut-juz'));
  touch(590);
  expect(screen.queryByTestId('pace-touch-about')).toBeNull();
  expect(screen.getByTestId('pace-touch-about-room')).toBeTruthy();
  const figure = screen.getByTestId('pace-touch-time');
  expect([figure.props.numberOfLines, figure.props.adjustsFontSizeToFit]).toEqual([1, true]);
});

it('[ACT-67] each line under the answer is a line of its own, as Current’s page has them', () => {
  draw();
  const lines = String(([] as unknown[]).concat(screen.getByTestId('pace-touch-from').props.children).join('')).split('\n');
  expect(lines.length).toBe(2);
  expect(lines[0]).toMatch(/^at 10 pages a day$/);
});

it('[ACT-67] a juz with some of it timed answers at once: about, from how many of its pages were timed', () => {
  draw(data({ sources: { ...none, revised: [rev(1, 9, [582, 583, 584])] }, memorized: juz(30) }));
  fireEvent.press(screen.getByTestId('pace-touch-cut-juz'));
  touch(590);
  expect(text('pace-touch-question')).toBe('Revising Juz 30');
  expect(screen.getByTestId('pace-touch-about')).toBeTruthy();
  expect(text('pace-touch-from')).toBe('from 3 of 23 pages timed');
});

it('[ACT-67] a juz with none of it timed says it isn’t known, and gives no time', () => {
  draw(data({ sources: { ...none, revised: [rev(1, 9, [1, 2])] }, memorized: [1, 2, ...juz(30)] }));
  fireEvent.press(screen.getByTestId('pace-touch-cut-juz'));
  touch(590);
  expect(screen.queryByTestId('pace-touch-time')).toBeNull();
  expect(text('pace-touch-question')).toBe('How long revising Juz 30 takes isn’t known');
});

it('[ACT-67] one page timed: it answers for a page and for all', () => {
  draw(data({ sources: { ...none, revised: [rev(1, 4, [604])] }, memorized: [604] }));
  expect(screen.getByTestId('pace-touch-time')).toBeTruthy();
});

it('[ACT-67] nothing timed: it says so, and how to count', () => {
  const first = draw(data({ sources: none }));
  expect(text('pace-touch-empty-line')).toMatch(/timer/);
  first.unmount();
  draw(data({ sources: none, counted: false }));
  expect(text('pace-touch-empty-line')).toMatch(/Count my time/);
});

it('[ACT-67] the magnifier picks a juz the same way', () => {
  const found = jest.fn();
  draw(data(), { finding: true, onFound: found });
  fireEvent.press(screen.getByTestId('find-juz-29'));
  expect(text('pace-touch-question')).toBe('Revising Juz 29');
});

describe.each([[375, 667], [440, 956]])('[ACT-67] on a %s pt phone', (width, height) => {
  it.each([[1, 'en'], [3.12, 'en'], [1, 'ar'], [3.12, 'ar']] as const)('at text ×%s in %s: the middle’s words fit inside the bow, nothing cut', async (scale, lang) => {
    await i18n.changeLanguage(lang);
    phone(width, height, scale);
    const { toJSON } = draw();
    const tree = toJSON() as unknown as HostNode;
    const bow = bowLayout(StyleSheet.flatten(screen.getByTestId('pace-touch-bow').props.style).width as number);
    expect(bow.width).toBe(width - 32);
    for (const id of ['pace-touch-question', 'pace-touch-from']) {
      const node = find(tree, id)!;
      expect(node.props.numberOfLines ?? null).toBeNull();
      const cap = Math.min(scale, node.props.maxFontSizeMultiplier ?? 9);
      for (const word of plainText(String(([] as unknown[]).concat(node.children ?? []).join(''))).split(/\s+/)) expect(lineWidth(word, 15 * cap)).toBeLessThanOrEqual(bow.r * 1.56);
    }
    void allOf;
  });

  it.each([[1, 'en'], [3.12, 'en'], [1, 'ar'], [3.12, 'ar']] as const)('at text ×%s in %s: the bow’s box holds the middle’s words, so nothing is drawn over the hint or the choices', async (scale, lang) => {
    await i18n.changeLanguage(lang);
    phone(width, height, scale);
    const { toJSON } = draw();
    // Asked about a juz: the middle at its tallest (about, the number, the question, the days).
    fireEvent.press(screen.getByTestId('pace-touch-cut-juz'));
    touch(590);
    const tree = toJSON() as unknown as HostNode;
    const bow = bowLayout(width - 32);
    const middle = find(tree, 'pace-touch-middle')!;
    const kids = (middle.children ?? []).filter((k): k is HostNode => typeof k !== 'string');
    const words = kids.reduce((h, k) => h + heightOf(k, bow.r * 1.56, scale), 0) + 2 * (kids.length - 1);
    expect(heightOf(find(tree, 'pace-touch-bow')!, bow.width, scale)).toBeGreaterThanOrEqual(bow.cy - bow.r * 0.62 + words - 1);
  });
});
