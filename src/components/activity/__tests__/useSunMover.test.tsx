// Moving round the sun (ACT-54 to ACT-56), the hook alone: what a tap, a drag round it and a sideways drag light, how far it turns,
// what stays lit and what puts it back, what is carried to another cut; no React render while a finger moves, a tick a unit and no
// more than 20 a second. The page: SunMoving.test. Where everything is: sunCut.property.
import React, { Profiler } from 'react';
import { act, render } from '@testing-library/react-native';
import { View } from 'react-native';

// Shared values that last across renders. Animations end at once (`mockTimed`), or do nothing, as when a phone loses their frames.
let mockTimed = true;
const mockReactions: (() => void)[] = [];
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
            const timing = next as { timing?: boolean; to?: unknown; done?: (ok: boolean) => void } | null;
            if (!timing?.timing) {
              v = next;
              return;
            }
            if (!mockTimed) return;
            v = timing.to;
            mockReactions.forEach((r) => r());
            timing.done?.(true);
          },
        };
      }
      return ref.current;
    },
    useAnimatedReaction: (what: () => unknown, run: (v: unknown) => void) => {
      const at = useRef(-1);
      if (at.current < 0) at.current = mockReactions.push(() => undefined) - 1;
      mockReactions[at.current] = () => run(what());
    },
    withTiming: (to: unknown, _o: unknown, done?: (ok: boolean) => void) => ({ timing: true, to, done }),
    cancelAnimation: () => undefined,
    Easing: { out: () => (x: number) => x, cubic: (x: number) => x, linear: (x: number) => x },
    runOnJS: (fn: unknown) => fn,
  };
});
require('react-native-gesture-handler/jestSetup');
const mockTick = jest.fn();
jest.mock('../../../design/haptics', () => ({
  ...jest.requireActual('../../../design/haptics'),
  useHaptics: () => ({ selection: mockTick }),
}));

import { GestureDetector } from 'react-native-gesture-handler';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { cutLayout, unitAt, type SunCut } from '../../../lib/sunCut';
import { HOLD_FROM_MS, middles, TURN_PT, turnedTo, WHEEL_TURN } from '../../../lib/sunMove';
import { sunPages, sunPoint, sunRadii, type SunFrame } from '../../../lib/sunView';
import { shiftDay } from '../../../lib/dayKeys';
import { HOLD_MS, MIDDLE, NONE, REST_MS } from '../QuranSun';
import { useSunMover, type SunMover, type SunTold } from '../useSunMover';

const TODAY = '2026-11-30';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const pagesOf = (memorized: number[]) => sunPages({ memorized, last: () => shiftDay(TODAY, -2), since: () => null, today: TODAY, cycleDays: 23 });
const ALL = pagesOf(range(1, 604));
/** Juz 1, 2 and 30: Juz 3 to 29 aren't memorized. */
const SOME = pagesOf([...range(1, 41), ...range(582, 604)]);
const SIZE = 440;

let mover!: SunMover;
let renders = 0;
const began = jest.fn();
function Harness({
  cut = 'juz',
  way = 'step',
  mirrored = false,
  still = false,
  pages = ALL,
  start = 4,
  hasMiddle = true,
}: Partial<{
  cut: SunCut;
  way: 'step' | 'turn';
  mirrored: boolean;
  still: boolean;
  pages: typeof ALL;
  start: number;
  hasMiddle: boolean;
}>) {
  const layout = React.useMemo(() => cutLayout(pages, cut), [pages, cut]);
  const frame: SunFrame = { size: SIZE, ...sunRadii(SIZE), mirrored };
  const shown = (told: SunTold) =>
    told == null || told === 'middle'
      ? null
      : unitAt(
          told,
          layout,
          pages.map((p) => p.page),
        );
  mover = useSunMover({ layout, frame, way, start, shown, hasMiddle, still, onMove: began, testID: 'sun' });
  const sun = (
    <GestureDetector gesture={mover.onSun}>
      <View />
    </GestureDetector>
  );
  return mover.onPage ? (
    <GestureDetector gesture={mover.onPage}>
      <View>{sun}</View>
    </GestureDetector>
  ) : (
    sun
  );
}
const draw = (o: React.ComponentProps<typeof Harness> = {}) => {
  const tree = (p: React.ComponentProps<typeof Harness>) => (
    <Profiler id="sun" onRender={() => void (renders += 1)}>
      <Harness {...p} />
    </Profiler>
  );
  const r = render(tree(o));
  renders = 0;
  return (next: React.ComponentProps<typeof Harness>) => r.rerender(tree({ ...o, ...next }));
};
const layoutOf = (cut: SunCut = 'juz', pages = ALL) => cutLayout(pages, cut);
/** The unit that is lit, its number. */
const lit = (cut: SunCut = 'juz', pages = ALL) =>
  mover.lit.value > 0 ? layoutOf(cut, pages).units[mover.lit.value - 1].unit : mover.lit.value === MIDDLE ? 'middle' : null;
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
type H = Record<string, (...a: unknown[]) => void>;
const of = (id: string) => (getByGestureTestId(id) as unknown as { handlers: H }).handlers;
const state = { fail: jest.fn(), activate: jest.fn(), end: jest.fn(), begin: jest.fn() };
type P = { x: number; y: number };
const touch = (p: P, n = 1) => ({ changedTouches: [p], numberOfTouches: n });
const down = (p: P, n = 1, id = 'sun-finger') => act(() => of(id).onTouchesDown(touch(p, n), state));
const move = (p: P, id = 'sun-finger') => act(() => of(id).onTouchesMove(touch(p), state));
const up = (p: P) => act(() => of('sun-finger').onTouchesUp(touch(p, 0), state));
const tap = (p: P) => {
  down(p);
  up(p);
};
/** The middle of a unit, at a distance from the sun's middle. */
const place = (unit: number, { cut = 'juz' as SunCut, pages = ALL, far = 120, mirrored = false, turned = 0 } = {}) => {
  const u = layoutOf(cut, pages).units.find((x) => x.unit === unit)!;
  return sunPoint({ size: SIZE, mirrored }, far, (u.arc.from + u.arc.to) / 2 + turned);
};
const MID = { x: SIZE / 2 + 4, y: SIZE / 2 };

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-30T15:00:00Z'));
  mockTimed = true;
  mockReactions.length = 0;
  mockTick.mockClear();
  began.mockClear();
  Object.values(state).forEach((f) => f.mockClear());
});
afterEach(() => jest.useRealTimers());

describe('[ACT-55] a tap', () => {
  it('lights what is at that angle, at any distance from the rim out, and it stays lit', () => {
    draw();
    for (const far of [72, 120, 178, 215]) {
      tap(place(15, { far }));
      expect(lit()).toBe(15);
      tap(place(22, { far }));
      expect(lit()).toBe(22);
    }
    wait(REST_MS);
    expect(mover.told).toEqual({ cut: 'juz', unit: 22 });
    wait(60_000);
    expect(lit()).toBe(22);
    expect(mover.told).toEqual({ cut: 'juz', unit: 22 });
  });

  it('on what is lit, and on the middle while something is, puts it back; on the middle with nothing lit it says the rounds', () => {
    draw();
    tap(place(15));
    tap(place(15, { far: 200 }));
    expect(lit()).toBeNull();
    expect(mover.told).toBeNull();
    tap(MID);
    expect(lit()).toBe('middle');
    wait(REST_MS);
    expect(mover.told).toBe('middle');
    tap(MID);
    expect(lit()).toBeNull();
    tap(place(3));
    tap(MID);
    expect(lit()).toBeNull();
    expect(mover.told).toBeNull();
  });

  it('on the middle with no number yet does nothing', () => {
    draw({ hasMiddle: false });
    tap(MID);
    expect(lit()).toBeNull();
    wait(REST_MS);
    expect(mover.told).toBeNull();
  });

  it('where nothing is memorized lights nothing and only the words say it; ‹ and › go on from there', () => {
    draw({ pages: SOME });
    // Juz 3 to 29 are one stretch: half way round it.
    const cells = layoutOf('juz', SOME).cells.filter((c) => c.unit === 16);
    const p = sunPoint({ size: SIZE, mirrored: false }, 130, cells[0].arc.from + 0.0001);
    tap(p);
    expect(lit('juz', SOME)).toBeNull();
    wait(REST_MS);
    expect(mover.told).toEqual({ cut: 'juz', unit: 16 });
    act(() => mover.step(1));
    expect(lit('juz', SOME)).toBe(30);
    tap(p);
    act(() => mover.step(-1));
    expect(lit('juz', SOME)).toBe(2);
  });

  it('in Arabic the pages go the other way round', () => {
    draw({ mirrored: true });
    tap(place(15, { mirrored: true }));
    expect(lit()).toBe(15);
    tap(place(15));
    expect(lit()).not.toBe(15);
  });

  it('a finger that moved 8 points isn’t a tap, and two fingers are nobody’s', () => {
    draw();
    const p = place(15);
    down(p);
    up({ x: p.x + 9, y: p.y });
    expect(lit()).toBeNull();
    down(p, 2);
    expect(state.fail).toHaveBeenCalled();
    expect(lit()).toBeNull();
  });
});

describe('[ACT-55] the arrows', () => {
  it('from nothing lit go to what the sentence names first, then one by one, round past the end', () => {
    draw({ start: 28 });
    act(() => mover.step(1));
    expect(lit()).toBe(29);
    act(() => mover.step(1));
    act(() => mover.step(1));
    expect(lit()).toBe(1);
    act(() => mover.step(-1));
    expect(lit()).toBe(30);
    act(() => mover.rest());
    act(() => mover.step(-1));
    expect(lit()).toBe(29);
    expect(began).toHaveBeenCalled();
  });

  it('the words come once it rests, and a tick a unit, 20 a second at most', () => {
    draw();
    for (let i = 0; i < 10; i++) {
      act(() => mover.step(1));
      wait(20);
    }
    // 200 ms of steps every 20: one tick every 60 (the first at 0).
    expect(mockTick.mock.calls.length).toBeLessThanOrEqual(5);
    expect(mockTick.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(mover.told).toBeNull();
    wait(REST_MS);
    expect(mover.told).toEqual({ cut: 'juz', unit: 14 });
  });

  it('a lost animation leaves the light where it went', () => {
    mockTimed = false;
    draw();
    act(() => mover.step(1));
    expect(lit()).toBe(5);
    wait(REST_MS);
    expect(mover.told).toEqual({ cut: 'juz', unit: 5 });
  });

  it('nothing memorized: nothing to step to', () => {
    draw({ pages: [] as unknown as typeof ALL, start: 0 });
    act(() => mover.step(1));
    expect(mover.lit.value).toBe(NONE);
    tap({ x: 220, y: 40 });
    expect(mover.lit.value).toBe(NONE);
  });
});

describe('[ACT-55] the wheel', () => {
  /** A drag round the sun from 3 o'clock, `deg` degrees clockwise, a degree at a time. */
  function wheel(deg: number, far = 140) {
    const at = (d: number) => ({
      x: 220 + far * Math.cos((d * Math.PI) / 180),
      y: 220 + far * Math.sin((d * Math.PI) / 180),
    });
    down(at(0));
    wait(HOLD_MS);
    const sign = Math.sign(deg);
    // Past the first 8 points it is the sun's; what it turns is counted from there.
    let from = 0;
    while (!state.activate.mock.calls.length) move(at((from += sign)));
    for (let d = 1; d <= Math.abs(deg); d += 1) move(at(from + sign * d));
    return at(from + deg);
  }
  it.each([
    ['juz', 15],
    ['surah', 18],
    ['page', 300],
  ] as const)('%s: one unit for its part of the circle, clockwise on, whatever the rays under it', (cut, from) => {
    draw({ cut });
    act(() => mover.go(layoutOf(cut).units.findIndex((u) => u.unit === from)));
    const end = wheel(WHEEL_TURN[cut] * 360 * 5);
    expect(lit(cut)).toBe(from + 5);
    up(end);
    expect(lit(cut)).toBe(from + 5);
    state.activate.mockClear();
    wheel(-WHEEL_TURN[cut] * 360 * 3);
    expect(lit(cut)).toBe(from + 2);
  });

  it('from nothing lit its first unit is what the sentence names first, either way', () => {
    draw({ start: 9 });
    wheel(WHEEL_TURN.juz * 360);
    expect(lit()).toBe(10);
    act(() => mover.rest());
    state.activate.mockClear();
    wheel(-WHEEL_TURN.juz * 360 * 2);
    expect(lit()).toBe(9);
  });

  it('in Arabic anticlockwise is on', () => {
    draw({ mirrored: true });
    act(() => mover.go(14));
    wheel(-WHEEL_TURN.juz * 360 * 4);
    expect(lit()).toBe(19);
  });

  it('a quick move up or down is the page’s; sideways, or held, it is the sun’s; nothing lights before', () => {
    draw();
    down({ x: 360, y: 220 });
    move({ x: 361, y: 235 });
    expect(state.fail).toHaveBeenCalledTimes(1);
    expect(state.activate).not.toHaveBeenCalled();
    expect(lit()).toBeNull();
    state.fail.mockClear();
    down({ x: 360, y: 220 });
    wait(HOLD_MS);
    move({ x: 361, y: 235 });
    expect(state.fail).not.toHaveBeenCalled();
    expect(state.activate).toHaveBeenCalledTimes(1);
  });

  it('a finger that only trembles is still a tap', () => {
    draw();
    const p = place(15);
    down(p);
    move({ x: p.x + 5, y: p.y + 2 });
    wait(HOLD_MS);
    move({ x: p.x + 3, y: p.y - 4 });
    expect(state.activate).not.toHaveBeenCalled();
    up({ x: p.x + 3, y: p.y - 4 });
    expect(lit()).toBe(15);
  });

  it('nothing renders while the finger moves; it does once, when it rests', () => {
    draw();
    wheel(WHEEL_TURN.juz * 360 * 6);
    expect(lit()).not.toBeNull();
    expect(renders).toBe(0);
    wait(REST_MS);
    expect(renders).toBe(1);
  });
});

describe('[ACT-54] another cut', () => {
  it('carries what is lit over, and back again it is the same one', () => {
    const next = draw({ cut: 'juz' });
    act(() => mover.go(14));
    next({ cut: 'surah' });
    expect(lit('surah')).toBe(17);
    next({ cut: 'page' });
    expect(lit('page')).toBe(282);
    next({ cut: 'juz' });
    expect(lit('juz')).toBe(15);
    // Al-Fil, the third surah on its page: not Al-'Asr when it comes back.
    next({ cut: 'surah' });
    act(() => mover.go(104));
    next({ cut: 'page' });
    expect(lit('page')).toBe(601);
    next({ cut: 'surah' });
    expect(lit('surah')).toBe(105);
    // Moved on meanwhile, that is what is carried.
    next({ cut: 'page' });
    act(() => mover.step(1));
    next({ cut: 'surah' });
    expect(lit('surah')).toBe(layoutOf('page').units[601].cells[0].page === 602 ? 106 : -1);
  });

  it('before the words were told too, and the arrows go on from it', () => {
    const next = draw({ cut: 'juz' });
    act(() => mover.step(1));
    next({ cut: 'surah' });
    expect(lit('surah')).toBe(4);
    act(() => mover.step(1));
    expect(lit('surah')).toBe(5);
  });

  it('with nothing lit, or the middle, nothing is lit there either', () => {
    const next = draw({ cut: 'juz' });
    next({ cut: 'page' });
    expect(lit('page')).toBeNull();
    tap(MID);
    next({ cut: 'surah' });
    expect(lit('surah')).toBe('middle');
  });

  it('the account’s pages changed: the same one is lit', () => {
    const next = draw({ cut: 'juz' });
    act(() => mover.go(29));
    expect(lit()).toBe(30);
    next({ cut: 'juz', pages: SOME });
    expect(lit('juz', SOME)).toBe(30);
  });
});

describe('[ACT-56] turning', () => {
  const PAGE = 'sun-page';
  /** A sideways drag from `x`, `by` points, in steps of 4; it takes hold after 8. */
  function drag(by: number, { y = 700, velocity = 0 } = {}) {
    const sign = Math.sign(by);
    down({ x: 200, y }, 1, PAGE);
    move({ x: 200 + sign * 8, y }, PAGE);
    for (let d = 4; d <= Math.abs(by); d += 4) act(() => of(PAGE).onUpdate({ x: 200 + sign * (8 + d), y }));
    const end = { x: 200 + sign * 8 + by, y, velocityX: velocity };
    return { let: () => act(() => of(PAGE).onEnd(end)) };
  }
  const brought = (unit: number, cut: SunCut = 'juz') => {
    const mids = middles(layoutOf(cut).units);
    return turnedTo(
      layoutOf(cut).units.findIndex((u) => u.unit === unit),
      mids,
    );
  };
  const same = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));

  it.each([
    ['juz', 15],
    ['surah', 18],
    ['page', 300],
  ] as const)('%s: one unit for so many points, right on, whatever its width', (cut, from) => {
    draw({ cut, way: 'turn' });
    act(() => mover.go(layoutOf(cut).units.findIndex((u) => u.unit === from)));
    drag(TURN_PT[cut] * 4).let();
    expect(lit(cut)).toBe(from + 4);
    expect(same(mover.turned.value, brought(from + 4, cut))).toBeLessThan(1e-6);
    drag(-TURN_PT[cut] * 6).let();
    expect(lit(cut)).toBe(from - 2);
    expect(same(mover.turned.value, brought(from - 2, cut))).toBeLessThan(1e-6);
  });

  it('in Arabic left is on', () => {
    draw({ way: 'turn', mirrored: true });
    act(() => mover.go(14));
    drag(-TURN_PT.juz * 3).let();
    expect(lit()).toBe(18);
  });

  it('let go between two, it comes to the nearest; a flick goes on by its speed', () => {
    draw({ way: 'turn' });
    act(() => mover.go(14));
    drag(TURN_PT.juz * 1.25).let();
    expect(lit()).toBe(16);
    expect(same(mover.turned.value, brought(16))).toBeLessThan(1e-6);
    drag(TURN_PT.juz, { velocity: 900 }).let();
    expect(lit()).toBe(16 + 1 + 4);
    drag(-TURN_PT.juz, { velocity: -9000 }).let();
    expect(lit()).toBe(21 - 1 - 8);
    expect(mover.moving.value).toBe(0);
  });

  it('it takes hold of what is at the mark, and what that was off is taken up over the first step', () => {
    draw({ way: 'turn' });
    const before = mover.turned.value;
    down({ x: 200, y: 700 }, 1, PAGE);
    move({ x: 208, y: 700 }, PAGE);
    // Lit, and nothing has moved.
    const i = mover.lit.value - 1;
    expect(i).toBeGreaterThanOrEqual(0);
    act(() => of(PAGE).onUpdate({ x: 208, y: 700 }));
    expect(same(mover.turned.value, before)).toBeLessThan(1e-9);
    act(() => of(PAGE).onUpdate({ x: 208 + TURN_PT.juz, y: 700 }));
    expect(mover.lit.value - 1).toBe(i + 1);
    expect(same(mover.turned.value, turnedTo(i + 1, middles(layoutOf().units)))).toBeLessThan(1e-9);
    expect(mover.moving.value).toBe(1);
    act(() => of(PAGE).onEnd({ x: 208 + 2, y: 700, velocityX: 0 }));
    expect(same(mover.turned.value, turnedTo(i, middles(layoutOf().units)))).toBeLessThan(1e-9);
  });

  it('let go part of the way, it doesn’t jump before it comes to rest', () => {
    draw({ way: 'turn' });
    down({ x: 200, y: 700 }, 1, PAGE);
    move({ x: 208, y: 700 }, PAGE);
    const half = { x: 208 + TURN_PT.juz * 0.4, y: 700 };
    act(() => of(PAGE).onUpdate(half));
    const was = mover.turned.value;
    // Its first frame, before anything has moved.
    mockTimed = false;
    act(() => of(PAGE).onEnd({ ...half, velocityX: 0 }));
    act(() => mockReactions.forEach((r) => r()));
    expect(same(mover.turned.value, was)).toBeLessThan(1e-9);
  });

  it('past the last it goes on to the first', () => {
    draw({ way: 'turn' });
    act(() => mover.go(29));
    drag(TURN_PT.juz * 2).let();
    expect(lit()).toBe(2);
  });

  it('a tap brings what is there to the mark the short way; on what is lit it turns home', () => {
    draw({ way: 'turn' });
    const end = (p: P) => act(() => of('sun-tap').onEnd({ x: p.x, y: p.y }, true));
    end(place(15));
    expect(lit()).toBe(15);
    expect(same(mover.turned.value, brought(15))).toBeLessThan(1e-9);
    expect(Math.abs(mover.turned.value)).toBeLessThanOrEqual(0.5);
    // It is at 6 o'clock now.
    end({ x: 220, y: 220 + 120 });
    expect(lit()).toBeNull();
    expect(mover.turned.value).toBe(0);
    // Turned, a tap finds what it sees.
    end(place(15));
    end(place(16, { turned: brought(15) }));
    expect(lit()).toBe(16);
    act(() => mover.rest());
    expect(mover.turned.value).toBe(0);
    // A tap the phone took for something else.
    act(() => of('sun-tap').onEnd({ x: 220, y: 340 }, false));
    expect(lit()).toBeNull();
  });

  it('a finger resting on it lights what is at the mark, and nothing moves', () => {
    draw({ way: 'turn' });
    const before = mover.turned.value;
    act(() => of('sun-press').onStart({}));
    expect(mover.lit.value).toBeGreaterThan(0);
    expect(mover.turned.value).toBe(before);
    const held = mover.lit.value;
    act(() => of('sun-press').onStart({}));
    expect(mover.lit.value).toBe(held);
  });

  it('not on a control, not up or down, and not with two fingers', () => {
    draw({ way: 'turn' });
    mover.kept.value = [{ from: 500, to: 544 }];
    down({ x: 200, y: 520 }, 1, PAGE);
    expect(state.fail).toHaveBeenCalledTimes(1);
    down({ x: 200, y: 560 }, 1, PAGE);
    expect(state.fail).toHaveBeenCalledTimes(1);
    move({ x: 203, y: 575 }, PAGE);
    expect(state.fail).toHaveBeenCalledTimes(2);
    down({ x: 200, y: 560 }, 2, PAGE);
    expect(state.fail).toHaveBeenCalledTimes(3);
    expect(state.activate).not.toHaveBeenCalled();
  });

  it('one unit alone has nowhere to turn to', () => {
    const one = pagesOf(range(582, 604));
    draw({ way: 'turn', pages: one, start: 0 });
    act(() => mover.go(0));
    const at = mover.turned.value;
    const d = drag(200);
    expect(mover.turned.value).toBe(at);
    d.let();
    expect(lit('juz', one)).toBe(30);
    expect(same(mover.turned.value, at)).toBeLessThan(1e-9);
  });

  it('nothing renders while it turns; the words come once it rests', () => {
    draw({ way: 'turn' });
    const d = drag(TURN_PT.juz * 6);
    expect(renders).toBe(0);
    d.let();
    expect(renders).toBe(0);
    wait(REST_MS);
    expect(renders).toBe(1);
    expect(mover.told).toEqual({ cut: 'juz', unit: lit() });
  });

  it('another cut brings what is lit to the mark; with nothing lit it is home', () => {
    const next = draw({ way: 'turn' });
    next({ cut: 'surah' });
    expect(mover.turned.value).toBe(0);
    next({ cut: 'juz' });
    act(() => mover.go(14));
    next({ cut: 'surah' });
    expect(lit('surah')).toBe(17);
    expect(same(mover.turned.value, brought(17, 'surah'))).toBeLessThan(1e-9);
  });

  it('a lost animation still ends where the light is', () => {
    mockTimed = false;
    draw({ way: 'turn' });
    act(() => mover.go(14));
    expect(lit()).toBe(15);
    wait(REST_MS);
    expect(mover.told).toEqual({ cut: 'juz', unit: 15 });
  });

  it('with Reduce Motion nothing turns: the drag moves the light', () => {
    draw({ way: 'turn', still: true });
    act(() => mover.go(14));
    expect(mover.turned.value).toBe(0);
    drag(TURN_PT.juz * 3).let();
    expect(lit()).toBe(18);
    expect(mover.turned.value).toBe(0);
    act(() => of('sun-tap').onEnd(place(4), true));
    expect(lit()).toBe(4);
    expect(mover.turned.value).toBe(0);
  });
});

it('a hold is longer than a tap', () => expect(HOLD_FROM_MS).toBeGreaterThan(HOLD_MS));
