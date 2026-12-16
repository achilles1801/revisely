// Pace "One number" (ACT-65), as rendered: the pill, the number, each way with its time, all time with no line of days, little or no
// time and what it is for, that it is one screen (nothing to scroll), that it fits a small phone at the largest text, and Arabic.
import React from 'react';
import { Dimensions, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useRef } = require('react');
  return { ...mock, useSharedValue: (v: unknown) => useRef({ value: v }).current, runOnJS: (fn: unknown) => fn };
});
require('react-native-gesture-handler/jestSetup');
jest.mock('../../../context/ThemeContext', () => {
  const palette = jest.requireActual('../../../theme/v2').paletteV2(false, 'indigo');
  return { useTheme: () => ({ palette, theme: palette, isDark: false }) };
});
jest.mock('../../../navigation/TabBar', () => ({ useTabBarFootprint: () => 86 }));
jest.mock('../../../lib/revo/presence', () => ({ useRevoFootprint: () => 72 }));
jest.mock('react-native-safe-area-context', () => ({ ...jest.requireActual('react-native-safe-area-context'), useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import { i18n } from '../../../i18n/instance';
import { shiftDay } from '../../../lib/dayKeys';
import type { TimeSources } from '../../../lib/howLong/times';
import { plainText } from '../../../lib/passages';
import { getPagesForJuz } from '../../../lib/quranData';
import { layoutV2 } from '../../../theme/v2';
import { BAR } from '../../activity/pageParts';
import type { PaceData } from '../PacePage';
import { OneNumberPace } from '../OneNumberPace';

const TODAY = '2026-12-06';
const ago = (k: number) => shiftDay(TODAY, -k);
const juz = (...n: number[]) => n.flatMap(getPagesForJuz);
const rev = (k: number, minutes: number, pages: number[]) => ({ day: ago(k), countsFor: ago(k), pages, minutes });
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const sources: TimeSources = {
  ...none,
  revised: [rev(1, 52, juz(30)), rev(18, 47, juz(30)), rev(40, 49, juz(30)), rev(5, 41, juz(29)), rev(33, 46, juz(29))],
  memorized: [{ day: ago(3), pages: juz(30).slice(0, 2), minutes: 90 }],
};
let uid = 0;
const data = (o: Partial<PaceData> = {}): PaceData => ({ sources, today: TODAY, from: '2026-06-01', memorized: juz(29, 30), plan: { pages: 43, perDay: 10 }, counted: true, uid: `u${(uid += 1)}`, ...o });
let dims: jest.SpyInstance | undefined;
const phone = (width: number, height = 956, fontScale = 1) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale });
};
const draw = (d: PaceData = data()) => render(<OneNumberPace {...d} />);
const said = (id: string) => plainText(screen.getByTestId(id).props.accessibilityLabel ?? '');
const text = (id: string) => plainText(String(screen.getByTestId(id).props.children ?? ''));
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
const flat = (id: string): Record<string, unknown> =>
  [screen.getByTestId(id).props.style].flat(3).reduce((a: Record<string, unknown>, s: Record<string, unknown> | null) => ({ ...a, ...(s ?? {}) }), {});
type Node = ReturnType<typeof screen.getByTestId>;

beforeEach(() => phone(440));
afterEach(async () => {
  cleanup();
  dims?.mockRestore();
  dims = undefined;
  await i18n.changeLanguage('en');
});

it('opens on the juz timed most lately: one pill, one number, and no line of days or dates under it', () => {
  draw();
  expect(said('pace-one-pick')).toBe('About Juz 30');
  expect(said('pace-one-answer')).toBe('Revising Juz 30 takes 50 minutes');
  expect(screen.getByTestId('pace-one-number')).toHaveTextContent(/^50 min$/);
  expect(screen.queryByTestId('pace-one-days')).toBeNull();
  expect(screen.queryByText(/months|From /)).toBeNull();
});

it('all time: a juz timed only five months ago still has its time', () => {
  // Juz 28 revised 150 days ago, once, beyond the three months the other versions look at.
  draw(data({ sources: { ...none, revised: [rev(150, 44, juz(28)), rev(1, 52, juz(30))] }, memorized: juz(28, 30) }));
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-juz-28')));
  expect(said('pace-one-answer')).toBe('Revising Juz 28 took 44 minutes');
});

it('all time: a day four months ago counts in the middle of the days with today’s', () => {
  draw(data({ sources: { ...none, revised: [rev(1, 40, juz(30)), rev(120, 60, juz(30))] }, memorized: juz(30) }));
  expect(said('pace-one-answer')).toBe('Revising Juz 30 takes 50 minutes');
});

it.each([
  [440, 956],
  [320, 568],
])('one screen at %i × %i: the page and what the scroll view leaves under it (tab bar, Revo, a row’s gap) fill the screen, no more', (w, h) => {
  phone(w, h);
  draw();
  const style = flat('pace-page');
  expect(style.paddingBottom ?? 0).toBe(0);
  const all = Number(style.minHeight) + 86 + 72 + layoutV2.rowPad;
  expect(all).toBeLessThanOrEqual(h - 62 - BAR);
  expect(all).toBeGreaterThanOrEqual(h - 62 - BAR - 2);
});

it('the number is centred, every piece of it: on iOS a piece aligned to the start edge pulls its whole line there', () => {
  draw(data({ sources: { ...none, revised: [rev(1, 65, juz(30))] }, memorized: juz(30) }));
  const n = screen.getByTestId('pace-one-number');
  const align = (node: Node) => StyleSheet.flatten(node.props.style as StyleProp<TextStyle>)?.textAlign;
  expect(align(n)).toBe('center');
  const pieces = n.findAll((c: Node) => c !== n && c.props.style != null && typeof c.props.children === 'string');
  expect(pieces.length).toBeGreaterThanOrEqual(4);
  for (const p of pieces) expect(align(p)).toBe('center');
});

it('revising and memorizing side by side, each with its own time; one not timed for it says so', () => {
  draw();
  expect(said('pace-one-way-revise')).toBe('Revising, 50 minutes');
  expect(screen.getByTestId('pace-one-way-revise').props.accessibilityState).toMatchObject({ selected: true });
  expect(said('pace-one-way-memorize')).toMatch(/^Memorizing, /);
  expect(screen.queryByTestId('pace-one-way-read')).toBeNull();
  tap('pace-one-way-memorize');
  expect(screen.getByTestId('pace-one-way-memorize').props.accessibilityState).toMatchObject({ selected: true });
  expect(said('pace-one-answer')).toMatch(/^Memorizing Juz 30 /);
});

it('the pill opens the magnifier: a page, all of it with what a day of theirs takes, any juz or surah', () => {
  draw();
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-extra-page')));
  expect(said('pace-one-pick')).toBe('About A page');
  expect(said('pace-one-answer')).toMatch(/^Revising a page takes about 2 minutes$/);
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-extra-all')));
  expect(said('pace-one-answer')).toMatch(/^Revising all 43 pages takes about 1 hour 30 minutes, Your 10 pages a day take 20 minutes$/);
  expect(screen.getByText('Your 10 pages a day take 20 minutes')).toBeTruthy();
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-juz-29')));
  expect(said('pace-one-pick')).toBe('About Juz 29');
});

it('a juz only partly theirs and partly timed: the time is "for your 10 pages of it", then what it was spread from', () => {
  // Ten of Juz 30's 23 pages memorized, two of them timed.
  draw(data({ sources: { ...none, revised: [rev(1, 6, juz(30).slice(0, 2))] }, memorized: juz(30).slice(0, 10) }));
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-juz-30')));
  expect(text('pace-one-line-0')).toBe('for your 10 pages of it');
  expect(text('pace-one-from')).toBe('based on the 2 you’ve timed');
});

it('a juz partly theirs, all of that timed: what the time is for, and nothing about spreading', () => {
  draw(data({ sources: { ...none, revised: [rev(1, 30, juz(30).slice(0, 10)), rev(3, 30, juz(30).slice(0, 10))] }, memorized: juz(30).slice(0, 10) }));
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-juz-30')));
  expect(text('pace-one-line-0')).toBe('for your 10 pages of it');
  expect(screen.queryByTestId('pace-one-from')).toBeNull();
});

it('one day of it: "took", and no date', () => {
  draw(data({ sources: { ...none, revised: [rev(2, 44, juz(30))] }, memorized: juz(30) }));
  expect(text('pace-one-over')).toBe('took');
  expect(screen.queryByTestId('pace-one-days')).toBeNull();
});

it('a juz under half timed: "about" a number "for all 20 pages", and quieter, "based on the 5 you’ve timed"', () => {
  draw(data({ sources: { ...none, revised: [rev(1, 52, juz(30)), rev(2, 9, juz(29).slice(0, 5))] } }));
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-juz-29')));
  expect(text('pace-one-over')).toBe('about');
  expect(screen.getByTestId('pace-one-number')).toHaveTextContent(/^35 min$/);
  expect(text('pace-one-line-0')).toBe('for all 20 pages');
  expect(text('pace-one-from')).toBe('based on the 5 you’ve timed');
  // The second line is the quieter of the two.
  expect(Number(flat('pace-one-from').fontSize)).toBeLessThan(Number(flat('pace-one-line-0').fontSize));
  expect(said('pace-one-answer')).toBe('Revising Juz 29 took about 35 minutes, for all 20 pages, based on the 5 you’ve timed');
});

it('a juz they have with none of it timed: asked from the magnifier, it says so', () => {
  draw(data({ sources: { ...none, revised: [rev(1, 52, juz(30))] } }));
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-juz-29')));
  expect(said('pace-one-answer')).toBe('None of its 20 pages were timed');
});

it('nothing timed: one line that says how to have it', () => {
  draw(data({ sources: none }));
  expect(screen.getByTestId('pace-empty-line')).toHaveTextContent('Revise with the timer, or turn on Count my time in Settings, Revision.');
});

it('nothing timed and nothing counted: the line says how to have it counted', () => {
  draw(data({ sources: none, counted: false }));
  expect(screen.getByTestId('pace-empty-line')).not.toHaveTextContent('Revise with the timer, or turn on Count my time in Settings, Revision.');
});

it('an SE at the largest text: the number may shrink, nothing is cut, every control 44 pt or more', () => {
  phone(320, 568, 3.1);
  draw();
  const n = screen.getByTestId('pace-one-number');
  expect(n.props.numberOfLines).toBe(1);
  expect(n.props.adjustsFontSizeToFit).toBe(true);
  for (const id of ['pace-one-pick', 'pace-one-way-revise']) expect(Number(flat(id).minHeight)).toBeGreaterThanOrEqual(44);
  // The lines under the number wrap rather than cut.
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-juz-29')));
  for (const id of ['pace-one-line-0', 'pace-one-from']) expect(screen.queryByTestId(id)?.props.numberOfLines ?? 0).toBe(0);
});

it('in Arabic: the same page, its own words', async () => {
  await act(async () => void (await i18n.changeLanguage('ar')));
  draw(data({ sources: { ...none, revised: [rev(1, 52, juz(30)), rev(2, 9, juz(29).slice(0, 5))] } }));
  expect(said('pace-one-way-revise')).toMatch(/^المراجعة، /);
  tap('pace-one-pick');
  act(() => void fireEvent.press(screen.getByTestId('find-juz-29')));
  expect(text('pace-one-line-0')).toBe('لصفحاته كلها، وهي ٢٠ صفحة');
  expect(text('pace-one-from')).toBe('بناءً على ٥ صفحات حُسب وقتها');
});
