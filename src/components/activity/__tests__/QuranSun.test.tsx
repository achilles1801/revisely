// The sun as rendered (ACT-47, ACT-48): a path a juz and no more; the middle with and without its number; every kind of account;
// a finger that renders nothing while it moves, ticks as each surah passes, says where it rests, lets a scroll go and keeps a
// quick tap's surah a moment; the opening over by the clock; VoiceOver's one adjustable. What is where: sunView.property.
import React, { Profiler } from 'react';
import { act, render, screen } from '@testing-library/react-native';

// Shared values that last across renders and animations that do nothing, as when a phone loses their frames.
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useRef } = require('react');
  return {
    ...mock,
    useSharedValue: (init: unknown) => {
      const ref = useRef(null);
      if (!ref.current) {
        let v = init;
        ref.current = {
          get value() {
            return v;
          },
          set value(next: unknown) {
            if (!(next as { lost?: boolean } | null)?.lost) v = next;
          },
        };
      }
      return ref.current;
    },
    useAnimatedProps: (fn: () => unknown) => fn(),
    withTiming: (to: number) => ({ lost: true, to }),
    withDelay: (_ms: number, v: unknown) => v,
    Easing: { out: () => (x: number) => x, quad: (x: number) => x },
    runOnJS: (fn: unknown) => fn,
  };
});
require('react-native-gesture-handler/jestSetup');
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'crimson'), isDark: true }) };
});
let mockReduce = false;
jest.mock('../../../design/motion', () => ({ useReduceMotion: () => mockReduce }));
const mockTick = jest.fn();
jest.mock('../../../design/haptics', () => ({ ...jest.requireActual('../../../design/haptics'), useHaptics: () => ({ selection: mockTick }) }));

import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { HOLD_MS, OPEN_AFTER_MS, OPEN_MS, QuranSun, REST_MS, TAP_STAYS_MS, type SunTarget } from '../QuranSun';
import { sunLayout, sunPages, sunPoint, sunRadii, fingerStretches, roundDays, type SunPage } from '../../../lib/sunView';
import { sunRounds } from '../../../lib/sunWords';
import { shiftDay } from '../../../lib/dayKeys';

const TODAY = '2026-11-30';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const CYCLE = 23;
/** Pages and how long each has waited; null: never revised, memorized `since` days ago. */
function pagesOf(memorized: number[], wait: (p: number) => number | null, since = 3): SunPage[] {
  return sunPages({
    memorized,
    last: (p) => (wait(p) == null ? null : shiftDay(TODAY, -wait(p)!)),
    since: () => shiftDay(TODAY, -since),
    today: TODAY,
    cycleDays: CYCLE,
  });
}
const usual = pagesOf(range(1, 604), (p) => Math.floor((604 - p) / 30));
const SIZE = 402;
const rested: SunTarget[] = [];
let renders = 0;
const steps = [
  { surah: 12, value: 'Yusuf, 37 days, late' },
  { surah: 1, value: 'Al-Fatihah, Revised today.' },
  { surah: 2, value: 'Al-Baqarah, Revised yesterday.' },
];
const onRest = (at: SunTarget) => void rested.push(at);
function draw(pages: SunPage[], o: Partial<React.ComponentProps<typeof QuranSun>> = {}) {
  return render(
    <Profiler id="sun" onRender={() => void (renders += 1)}>
      <QuranSun pages={pages} days={roundDays(pages, CYCLE)} size={SIZE} fontScale={1} mirrored={false} rounds={sunRounds(3.5)} label="Your Qur’an, 3.5 times round" hint="Swipe" steps={steps} onRest={onRest} open={false} {...o} />
    </Profiler>,
  );
}
const ids = (id: RegExp) => screen.queryAllByTestId(id, { includeHiddenElements: true });
const one = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true });

/** Where a surah is under a finger (half way out), or the middle. */
function place(surah: number | 'middle', pages = usual, mirrored = false) {
  const { inner, outer } = sunRadii(SIZE);
  if (surah === 'middle') return { x: SIZE / 2 + 3, y: SIZE / 2 };
  const all = fingerStretches(pages, sunLayout(pages));
  const i = all.findIndex((x) => x.surah === surah);
  const [from, to] = [i > 0 ? all[i - 1].to : 0, all[i].to];
  return sunPoint({ size: SIZE, mirrored }, (inner + outer) / 2, (from + to) / 2);
}
type Handlers = Record<'onTouchesDown' | 'onTouchesMove' | 'onTouchesUp' | 'onTouchesCancelled' | 'onFinalize', (e: unknown, s: unknown) => void>;
const state = { fail: jest.fn(), activate: jest.fn(), end: jest.fn(), begin: jest.fn() };
const finger = () => (getByGestureTestId('quran-sun-finger') as unknown as { handlers: Handlers }).handlers;
const touch = (at: { x: number; y: number }, numberOfTouches = 1) => ({ changedTouches: [at], numberOfTouches });
const down = (at: { x: number; y: number }, n = 1) => act(() => finger().onTouchesDown(touch(at, n), state));
const move = (at: { x: number; y: number }) => act(() => finger().onTouchesMove(touch(at), state));
const lift = () =>
  act(() => {
    finger().onTouchesUp(touch({ x: 0, y: 0 }, 0), state);
    finger().onFinalize({}, true);
  });
/** The touch taken by a scroll: nothing is lifted. */
const taken = () =>
  act(() => {
    finger().onTouchesCancelled(touch({ x: 0, y: 0 }, 0), state);
    finger().onFinalize({}, false);
  });
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-30T15:00:00Z'));
  rested.length = 0;
  renders = 0;
  mockReduce = false;
  mockTick.mockClear();
  Object.values(state).forEach((f) => f.mockClear());
});
afterEach(() => jest.useRealTimers());

describe('what is drawn', () => {
  it('a path a juz, the number and its words, one adjustable', () => {
    draw(usual);
    expect(ids(/^quran-sun-juz-/)).toHaveLength(30);
    expect(one('quran-sun-number')!.props.children).toBe('3.5');
    expect(one('quran-sun-unit')!.props.children).toBe('times round');
    expect(one('quran-sun-round')).not.toBeNull();
    expect(one('quran-sun-ghosts')).toBeNull();
  });

  it('until the items are in there is no number and no arc, and every ray is there', () => {
    draw(usual, { rounds: null });
    expect(one('quran-sun-number')).toBeNull();
    expect(one('quran-sun-round')).toBeNull();
    expect(ids(/^quran-sun-juz-/)).toHaveLength(30);
  });

  it('a whole number of rounds has no arc: it would be a speck', () => {
    draw(usual, { rounds: sunRounds(3) });
    expect(one('quran-sun-round')).toBeNull();
    expect(one('quran-sun-number')!.props.children).toBe('3');
  });

  it('a small account is lines with round ends; a large one is not', () => {
    draw(pagesOf(range(562, 604), () => 1));
    // react-native-svg's native value for a round cap.
    expect(ids(/^quran-sun-juz-/)[0].props.strokeLinecap).toBe(1);
    screen.unmount();
    draw(usual);
    expect(ids(/^quran-sun-juz-/)[0].props.strokeLinecap).not.toBe(1);
  });

  it('over half late: no ray, where they were', () => {
    draw(pagesOf(range(1, 604), () => 36));
    expect(ids(/^quran-sun-juz-/)).toHaveLength(0);
    expect(one('quran-sun-ghosts')).not.toBeNull();
  });

  it('not revised yet: dots; a few of them, nothing', () => {
    draw(pagesOf(range(1, 100), (p) => (p <= 20 ? 1 : null)));
    expect(one('quran-sun-fresh')).not.toBeNull();
    screen.unmount();
    draw(pagesOf(range(1, 604), (p) => (p <= 590 ? 1 : null)));
    expect(one('quran-sun-fresh')).toBeNull();
  });

  it.each([0, 1, 2, 23, 60, 61, 604])('%s pages memorized: nothing breaks, and no path has a number that isn’t one', (n) => {
    draw(pagesOf(range(1, n), (p) => p % 20));
    const d = ids(/^quran-sun-(juz|round|ghosts|fresh)/).map((x) => x.props.d as string);
    for (const path of d) expect(path).not.toMatch(/NaN|Infinity|undefined/);
    expect(ids(/^quran-sun-juz-/).length).toBe(n === 0 ? 0 : new Set(range(1, n).map((p) => (p === 1 ? 1 : Math.min(30, Math.floor((p - 2) / 20) + 1)))).size);
  });

  it('in Arabic it is mirrored and the number is not', () => {
    draw(usual);
    const left = ids(/^quran-sun-juz-10$/)[0].props.d as string;
    screen.unmount();
    draw(usual, { mirrored: true });
    const right = ids(/^quran-sun-juz-10$/)[0].props.d as string;
    const x = (d: string) => Number(d.match(/^M(-?[\d.]+)/)![1]);
    expect(x(right)).toBeCloseTo(SIZE - x(left), 1);
    expect(one('quran-sun-number')!.props.style).not.toHaveProperty('transform');
  });
});

describe('a finger', () => {
  it('lights the surah under it at once, and says so once it rests there; lifting says it has gone', () => {
    draw(usual);
    down(place(18));
    expect(mockTick).toHaveBeenCalledTimes(1);
    expect(rested).toEqual([]);
    wait(REST_MS);
    expect(rested).toEqual([18]);
    wait(HOLD_MS * 3);
    lift();
    expect(rested).toEqual([18, null]);
  });

  it('renders nothing while it goes round, ticks for each surah, and says only where it comes to rest', () => {
    draw(usual);
    down(place(36));
    wait(HOLD_MS);
    const before = renders;
    const at = mockTick.mock.calls.length;
    for (let s = 35; s >= 12; s--) {
      move(place(s));
      wait(16);
    }
    expect(renders).toBe(before);
    expect(mockTick.mock.calls.length - at).toBe(24);
    expect(state.activate).toHaveBeenCalledTimes(1);
    expect(rested).toEqual([36]);
    wait(REST_MS);
    expect(rested).toEqual([36, 12]);
  });

  it('back and forth over one surah ticks once', () => {
    draw(usual);
    const { x, y } = place(2);
    down({ x, y });
    wait(HOLD_MS);
    for (const k of [1, 2, 1, 0]) move({ x: x + k, y });
    expect(mockTick).toHaveBeenCalledTimes(1);
  });

  it('the middle is a place of its own, once there is a number', () => {
    draw(usual);
    down(place('middle'));
    wait(REST_MS);
    expect(rested).toEqual(['middle']);
    lift();
    screen.unmount();
    rested.length = 0;
    draw(usual, { rounds: null });
    down(place('middle'));
    wait(REST_MS);
    expect(rested).toEqual([]);
    expect(state.fail).toHaveBeenCalled();
  });

  it('a quick move up or down is the page’s scroll: it lets go and puts the light out', () => {
    draw(usual);
    const { x, y } = place(18);
    down({ x, y });
    wait(30);
    move({ x: x + 2, y: y + 14 });
    expect(state.fail).toHaveBeenCalledTimes(1);
    expect(state.activate).not.toHaveBeenCalled();
    taken();
    wait(REST_MS * 2);
    expect(rested).toEqual([]);
  });

  it('a scroll that takes the touch after its words were said takes them away at once, not after a tap’s moment', () => {
    draw(usual);
    down(place(18));
    wait(REST_MS + 10);
    expect(rested).toEqual([18]);
    taken();
    expect(rested).toEqual([18, null]);
  });

  it('held, it is the sun’s: the same move goes round instead of scrolling', () => {
    draw(usual);
    const { x, y } = place(18);
    down({ x, y });
    wait(HOLD_MS);
    move({ x: x + 2, y: y + 14 });
    expect(state.fail).not.toHaveBeenCalled();
    expect(state.activate).toHaveBeenCalledTimes(1);
  });

  it('a quick tap keeps its surah a moment, and the next touch takes over from it', () => {
    draw(usual);
    down(place(18));
    wait(40);
    lift();
    wait(REST_MS);
    expect(rested).toEqual([18]);
    wait(TAP_STAYS_MS - REST_MS - 10);
    expect(rested).toEqual([18]);
    wait(20);
    expect(rested).toEqual([18, null]);
    down(place(18));
    wait(40);
    lift();
    wait(500);
    down(place(36));
    wait(TAP_STAYS_MS);
    expect(rested).toEqual([18, null, 18, 36]);
  });

  it('outside the sun, or a second finger, nothing happens', () => {
    draw(usual);
    down({ x: 2, y: 2 });
    down(place(18), 2);
    wait(REST_MS);
    expect(rested).toEqual([]);
    expect(state.fail).toHaveBeenCalledTimes(2);
  });

  it('in Arabic it finds the same surah on the other side', () => {
    draw(usual, { mirrored: true });
    down(place(18, usual, true));
    wait(REST_MS);
    expect(rested).toEqual([18]);
  });

  it('gone with the page: nothing is said after', () => {
    draw(usual);
    down(place(18));
    screen.unmount();
    wait(TAP_STAYS_MS * 2);
    expect(rested).toEqual([]);
  });
});

describe('the opening', () => {
  const numberAt = () => one('quran-sun-round');
  it('is over by the clock, whatever the animation says: the arc and the number are then React’s own', () => {
    draw(usual, { open: true });
    expect(numberAt()).toBeNull();
    wait(OPEN_AFTER_MS + OPEN_MS + 60);
    expect(numberAt()).not.toBeNull();
  });

  it('Reduce Motion: it is simply there', () => {
    mockReduce = true;
    draw(usual, { open: true });
    expect(numberAt()).not.toBeNull();
  });
});

describe('VoiceOver', () => {
  it('is one adjustable that goes by surah, in the order given, and round again', () => {
    draw(usual);
    const sun = () => screen.getByTestId('quran-sun');
    expect(sun().props).toMatchObject({ accessibilityRole: 'adjustable', accessibilityLabel: 'Your Qur’an, 3.5 times round', accessibilityValue: { text: 'Yusuf, 37 days, late' } });
    const go = (actionName: string) => act(() => sun().props.onAccessibilityAction({ nativeEvent: { actionName } }));
    go('increment');
    expect(sun().props.accessibilityValue.text).toBe('Al-Fatihah, Revised today.');
    go('decrement');
    go('decrement');
    expect(sun().props.accessibilityValue.text).toBe('Al-Baqarah, Revised yesterday.');
    go('increment');
    expect(sun().props.accessibilityValue.text).toBe('Yusuf, 37 days, late');
    // Nothing inside is read by itself.
    expect(screen.queryByText('times round')).toBeNull();
  });

  it('with nothing memorized there is nothing to step to', () => {
    draw(pagesOf([], () => 0), { steps: [] });
    const sun = screen.getByTestId('quran-sun');
    act(() => sun.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(sun.props.accessibilityValue).toBeUndefined();
  });
});
