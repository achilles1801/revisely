// How long things take as rendered (ACT-51, ACT-52): the figures first, one for each thing there is enough of; a tap shows that
// one's drawing; a drag lights a day, with a tick each, and lets go of it; the opening over by the clock; VoiceOver's one
// adjustable; nothing to wonder at with nothing to say. What is where in the drawings: lib/howLong's tests and howLong.property.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

// Shared values that last across renders and animations that do nothing, as when a phone loses their frames.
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
    useAnimatedProps: (fn: () => unknown) => fn(),
    withTiming: () => 0,
    withDelay: () => 0,
    Easing: { out: () => (x: number) => x, quad: (x: number) => x },
    runOnJS: (fn: unknown) => fn,
  };
});
require('react-native-gesture-handler/jestSetup');
let mockDark = true;
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(mockDark, 'crimson'), isDark: mockDark }) };
});
let mockReduce = false;
jest.mock('../../../design/motion', () => ({ useReduceMotion: () => mockReduce }));
const mockTick = jest.fn();
jest.mock('../../../design/haptics', () => ({ ...jest.requireActual('../../../design/haptics'), useHaptics: () => ({ selection: mockTick }) }));

import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { shiftDay } from '../../../lib/dayKeys';
import type { TimeSources } from '../../../lib/howLong/times';
import { HourPage, RingsPage } from '../HowLongPage';
import { OPEN_AFTER_MS, OPEN_MS } from '../Rings';

const TODAY = '2026-11-30';
const ago = (k: number) => shiftDay(TODAY, -k);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const revised = (k: number, minutes: number | null = 40) => ({ day: ago(k), countsFor: ago(k), pages: range(1, 20), minutes });
const ALL: TimeSources = {
  revised: range(0, 29).filter((k) => k !== 2).map((k) => revised(k)),
  read: range(0, 5).map((k) => ({ day: ago(7 * k), pages: range(293, 304), minutes: 36 })),
  memorized: [1, 3, 5].map((k) => ({ day: ago(k), pages: [300 - k], minutes: 45 })),
  sessions: [],
};
const HALF = { kind: 'pages', n: 0.5 } as const;
const rings = (o: Partial<React.ComponentProps<typeof RingsPage>> = {}) => render(<RingsPage sources={ALL} today={TODAY} from={ago(29)} goal={null} open={false} {...o} />);
const hour = (o: Partial<React.ComponentProps<typeof HourPage>> = {}) => render(<HourPage sources={ALL} today={TODAY} from={ago(29)} goal={null} work={{ pages: 20, done: 9, goalDone: 0 }} {...o} />);
const text = (id: string) => {
  const flat = (c: unknown): string => (Array.isArray(c) ? c.map(flat).join('') : c == null || typeof c === 'boolean' ? '' : typeof c === 'object' ? flat((c as { props: { children: unknown } }).props.children) : String(c));
  return flat(screen.getByTestId(id, { includeHiddenElements: true }).props.children);
};
const hidden = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true });

type Handlers = Record<'onStart' | 'onUpdate' | 'onFinalize', (e: unknown, began?: boolean) => void>;
const finger = () => (getByGestureTestId('how-long-rings-finger') as unknown as { handlers: Handlers }).handlers;
const drag = (...dx: number[]) =>
  act(() => {
    finger().onStart({});
    dx.forEach((translationX) => finger().onUpdate({ translationX }));
  });
const lift = (began = true) => act(() => finger().onFinalize({}, began));

beforeEach(() => {
  jest.useFakeTimers();
  mockReduce = false;
  mockDark = true;
  mockTick.mockClear();
});
afterEach(() => jest.useRealTimers());

describe('[ACT-51] the figures', () => {
  it('come first, a figure for each thing there is enough of, the first one’s drawing under them', () => {
    rings();
    expect(['revise', 'read', 'memorize'].map((k) => [text(`how-long-${k}-value`), text(`how-long-${k}-of`)])).toEqual([
      ['2 min', 'to revise a page'],
      ['3 min', 'to read a page'],
      ['45 min', 'to memorize a page'],
    ]);
    expect(screen.getByLabelText('About 2 minutes to revise a page').props.accessibilityState).toMatchObject({ selected: true });
    expect(text('how-long-line')).toBe('About 40 minutes on a day you revise.');
    expect([text('clock-figure'), text('clock-words')]).toEqual(['29', 'of 30 days']);
  });
  it('a tap shows that one', () => {
    rings({ goal: HALF });
    expect(text('how-long-memorize-of')).toBe('to memorize half a page');
    fireEvent.press(screen.getByTestId('how-long-memorize'));
    expect(text('how-long-line')).toBe('About 45 minutes on a day you memorize.');
    expect(text('clock-figure')).toBe('3');
    expect(mockTick).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('how-long-memorize'));
    expect(mockTick).toHaveBeenCalledTimes(1);
  });
  it('one alone is drawn alone: nothing to tap', () => {
    rings({ sources: { ...none, revised: ALL.revised } });
    expect(text('how-long-revise-value')).toBe('2 min');
    expect(screen.queryByRole('tab')).toBeNull();
    expect(hidden('how-long-read')).toBeNull();
  });
  it('when the one picked goes, the first is shown', () => {
    const { rerender } = rings();
    fireEvent.press(screen.getByTestId('how-long-read'));
    expect(text('how-long-line')).toContain('you read');
    rerender(<RingsPage sources={{ ...ALL, read: [] }} today={TODAY} from={ago(29)} goal={null} open={false} />);
    expect(text('how-long-line')).toContain('you revise');
  });
  it('before there is enough it says what is missing, and still draws the days', () => {
    rings({ sources: { ...none, revised: range(0, 4).map((k) => revised(k)) }, from: ago(4) });
    expect(text('how-long-not-yet')).toBe('How long a page takes you shows after 10 days of revising. 5 so far.');
    expect(hidden('how-long-rings-path')).not.toBeNull();
    expect(text('how-long-line')).toBe('About 40 minutes on a day you revise.');
  });
  it('logged by hand, dots and no time; with nothing at all, the sentence and no empty clock', () => {
    const { unmount } = rings({ sources: { ...none, revised: range(0, 4).map((k) => revised(k, null)) }, from: ago(4) });
    expect(text('how-long-not-yet')).toContain('have none');
    expect(hidden('how-long-rings-dots')).not.toBeNull();
    expect(hidden('how-long-rings-path')).toBeNull();
    expect(hidden('how-long-line')).toBeNull();
    unmount();
    rings({ sources: none, from: TODAY });
    expect(text('how-long-not-yet')).toBe('How long things take you shows here once you have revised.');
    expect(hidden('how-long-rings')).toBeNull();
  });
  it('every number shrinks before it would be cut, and what it is of wraps', () => {
    rings({ goal: { kind: 'pages', n: 2 } });
    for (const k of ['revise', 'read', 'memorize']) {
      expect(screen.getByTestId(`how-long-${k}-value`).props).toMatchObject({ adjustsFontSizeToFit: true, numberOfLines: 1 });
      expect(screen.getByTestId(`how-long-${k}-of`).props.numberOfLines).toBeUndefined();
    }
    expect(text('how-long-memorize-value')).toBe('1 h 30');
  });
});

describe('[ACT-51] the rings', () => {
  it('are one path, a ring for each day with minutes, whatever their number', () => {
    rings();
    expect(String(hidden('how-long-rings-path')!.props.d).match(/M/g)).toHaveLength(29);
  });
  it('dragged across, a day every four points lights with a tick, and its words show; let go, the line is back', () => {
    rings();
    drag(-4, -4.5, -12);
    expect(text('how-long-title')).toBe('Friday 27 November');
    expect(text('how-long-line')).toBe('40 minutes revising');
    expect(hidden('how-long-lit')).not.toBeNull();
    expect(mockTick).toHaveBeenCalledTimes(2);
    lift();
    expect(hidden('how-long-title')).toBeNull();
    expect(text('how-long-line')).toBe('About 40 minutes on a day you revise.');
  });
  it('a missed day says so, and its groove is seen', () => {
    rings();
    drag(-8);
    expect(text('how-long-line')).toBe('Nothing that day');
    expect(hidden('how-long-lit-none')).not.toBeNull();
  });
  it('a drag goes no further than the first day, nor past today', () => {
    rings();
    drag(-4000);
    expect(text('how-long-title')).toBe('Sunday 1 November');
    lift();
    drag(400);
    expect(text('how-long-title')).toBe('Monday 30 November');
  });
  it('a drag taken by something else lets go of its day; a touch that was a scroll lets go of nothing', () => {
    rings();
    drag(-12);
    lift(false);
    expect(hidden('how-long-title')).toBeNull();
    act(() => screen.getByTestId('how-long-rings').props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    lift(false);
    expect(text('how-long-title')).toBe('Monday 30 November');
  });
  it('another figure picked lets go of the day', () => {
    rings();
    drag(-12);
    fireEvent.press(screen.getByTestId('how-long-read'));
    expect(hidden('how-long-title')).toBeNull();
  });
  it('VoiceOver: one adjustable, a day at a time, from today', () => {
    rings();
    const it_ = () => screen.getByTestId('how-long-rings');
    expect(it_().props).toMatchObject({ accessibilityRole: 'adjustable', accessibilityLabel: 'Your days, 29 of 30 days' });
    expect(it_().props.accessibilityValue).toBeUndefined();
    const go = (actionName: string) => act(() => it_().props.onAccessibilityAction({ nativeEvent: { actionName } }));
    go('decrement');
    expect(it_().props.accessibilityValue).toEqual({ text: 'Monday 30 November. 40 minutes revising' });
    go('decrement');
    go('decrement');
    expect(it_().props.accessibilityValue.text).toBe('Saturday 28 November. Nothing that day');
    go('increment');
    expect(it_().props.accessibilityValue.text).toContain('Sunday 29 November');
    go('magicTap');
    expect(it_().props.accessibilityValue.text).toContain('Sunday 29 November');
  });
  it('opens once, over by the clock whatever the animation does; not at all with Reduce Motion', () => {
    const { unmount } = rings({ open: true });
    expect(hidden('how-long-cover')).not.toBeNull();
    act(() => void jest.advanceTimersByTime(OPEN_AFTER_MS + OPEN_MS + 60));
    expect(hidden('how-long-cover')).toBeNull();
    unmount();
    mockReduce = true;
    rings({ open: true });
    expect(hidden('how-long-cover')).toBeNull();
  });
  it('the drawing is never mirrored', () => {
    rings();
    const box = hidden('clock-right')!.parent!.parent!;
    expect(JSON.stringify(box.props.style ?? '')).toContain('"direction":"ltr"');
  });
});

describe('[ACT-52] the hour', () => {
  it('today’s pages, a petal each, what is done in full colour, and how much is left', () => {
    hour();
    expect(text('how-long-line')).toBe('Today’s 20 pages take about 40 minutes. About 20 minutes left.');
    expect([text('clock-figure'), text('clock-words')]).toEqual(['40 min', 'today']);
    expect(String(hidden('how-long-done')!.props.d).match(/Z/g)).toHaveLength(9 * 15);
    expect(hidden('how-long-todo')!.props.fillOpacity).toBeLessThan(1);
    expect(screen.getByTestId('how-long-hour').props.accessibilityLabel).toBe('A clock: 40 minutes');
  });
  it('nothing done yet, all of it in full colour; all done, said; a day with no pages, no clock', () => {
    const at = (done: number, pages = 20) => hour({ work: { pages, done, goalDone: 0 } });
    let r = at(0);
    expect(hidden('how-long-todo')!.props.fillOpacity).toBe(1);
    expect(text('how-long-line')).toBe('Today’s 20 pages take about 40 minutes.');
    r.unmount();
    r = at(20);
    expect(hidden('how-long-todo')).toBeNull();
    expect(text('how-long-line')).toBe('Today’s 20 pages take about 40 minutes. They’re done.');
    r.unmount();
    at(0, 0);
    expect(hidden('how-long-hour')).toBeNull();
    expect(text('how-long-line')).toBe('Nothing to revise today.');
    expect(text('how-long-revise-value')).toBe('2 min');
  });
  it('the goal, as far as it is done; a page where there is none; a usual sitting read', () => {
    const { unmount } = hour({ goal: HALF, work: { pages: 20, done: 0, goalDone: 1 } });
    fireEvent.press(screen.getByTestId('how-long-memorize'));
    expect([text('clock-words'), text('how-long-line')]).toEqual(['your goal', 'Today’s goal takes about 25 minutes.']);
    expect(hidden('how-long-done')).not.toBeNull();
    unmount();
    hour();
    fireEvent.press(screen.getByTestId('how-long-memorize'));
    expect([text('clock-words'), text('how-long-line')]).toEqual(['a page', 'A page takes about 45 minutes.']);
    fireEvent.press(screen.getByTestId('how-long-read'));
    expect([text('clock-words'), text('how-long-line')]).toEqual(['at a time', 'You usually read for about 35 minutes.']);
  });
  it('longer than three hours: how long, and no clock', () => {
    hour({ work: { pages: 200, done: 0, goalDone: 0 } });
    expect(hidden('how-long-hour')).toBeNull();
    expect(text('how-long-line')).toBe('Today’s 200 pages take about 6 hours 40 minutes.');
  });
  it('before there is enough, what is missing and nothing drawn', () => {
    hour({ sources: { ...none, revised: range(0, 4).map((k) => revised(k)) } });
    expect(text('how-long-not-yet')).toContain('5 so far');
    expect(hidden('how-long-hour')).toBeNull();
    expect(hidden('how-long-line')).toBeNull();
  });
});
