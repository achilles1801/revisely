// The time tab (ACT-58, ACT-59) as rendered: the figures, the cuts that have a time and no other, what is lit and what puts the sentence
// back, what everything they set takes and where it is changed, turning under the mark, VoiceOver's one adjustable, and its room on a
// small phone. What is where in the drawing: lib/howLong's tests. What a finger does: useSunMover.test.
import React, { Profiler } from 'react';
import { Dimensions, I18nManager } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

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
    useAnimatedReaction: () => undefined,
    withTiming: (to: number) => ({ lost: true, to }),
    withDelay: (_ms: number, v: unknown) => v,
    cancelAnimation: () => undefined,
    Easing: { out: () => (x: number) => x, quad: (x: number) => x, cubic: (x: number) => x, linear: (x: number) => x },
    runOnJS: (fn: unknown) => fn,
  };
});
require('react-native-gesture-handler/jestSetup');
let mockDark = true;
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(mockDark, 'crimson'), isDark: mockDark }) };
});
jest.mock('../../../navigation/TabBar', () => ({ useTabBarFootprint: () => 86 }));
jest.mock('../../../lib/revo/presence', () => ({ useRevoFootprint: () => 72 }));
jest.mock('react-native-safe-area-context', () => ({ ...jest.requireActual('react-native-safe-area-context'), useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }) }));
let mockReduce = false;
jest.mock('../../../design/motion', () => ({ useReduceMotion: () => mockReduce }));
const mockTick = jest.fn();
jest.mock('../../../design/haptics', () => ({ ...jest.requireActual('../../../design/haptics'), useHaptics: () => ({ selection: mockTick }) }));

import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { t } from '../../../i18n';
import { i18n } from '../../../i18n/instance';
import { shiftDay } from '../../../lib/dayKeys';
import { plainText } from '../../../lib/passages';
import { getPagesForJuz as J } from '../../../lib/quranData';
import { sunPoint, sunRadii } from '../../../lib/sunView';
import type { TimeSources } from '../../../lib/howLong/times';
import { paletteV2, sunV2 } from '../../../theme/v2';
import { OPEN_AFTER_MS, OPEN_MS, REST_MS } from '../../activity/sunParts';
import { kindTokens } from '../TimeSun';
import { timeBox, TimePage, type TimePageProps } from '../TimePage';

const TODAY = '2026-11-30';
const ago = (k: number) => shiftDay(TODAY, -k);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const revised = (k: number, pages: number[], minutes: number | null = 40) => ({ day: ago(k), countsFor: ago(k), pages, minutes });
// Juz 25 and 26 in turn, two minutes and three a page; one day missed and one by hand.
const ALL: TimeSources = {
  revised: range(0, 29).filter((k) => k !== 2).map((k) => (k === 4 ? revised(k, J(25), null) : k % 2 ? revised(k, J(26), 60) : revised(k, J(25), 40))),
  read: range(0, 5).map((k) => ({ day: ago(4 * k), pages: range(293, 304), minutes: 36 })),
  memorized: [1, 3, 5].map((k) => ({ day: ago(k), pages: [599 - k], minutes: 40 })),
  sessions: [],
};
const PLAN = { perDay: 20, pages: 451, days: 23 };
let renders = 0;
const page = (o: Partial<TimePageProps> = {}) => (
  <Profiler id="page" onRender={() => void (renders += 1)}>
    <TimePage sources={ALL} today={TODAY} from={ago(29)} goal={null} memorized={[...J(25), ...J(26)]} plan={PLAN} onEditSchedule={schedule} onGoal={goal} {...o} />
  </Profiler>
);
const schedule = jest.fn();
const goal = jest.fn();
const draw = (o: Partial<TimePageProps> = {}) => render(page(o));
/** Another cut: its gestures are put in place in a microtask. */
const choose = async (id: string) => {
  fireEvent.press(screen.getByTestId(id));
  await act(async () => undefined);
};
const has = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true }) != null;
const clean = (s: string | undefined) => (s == null ? null : plainText(s).replace(/ /g, ' ').replace(/‑/g, '-'));
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
/** As read out; nothing while it is under what is lit. */
const rest = () => clean(screen.queryByTestId('time-rest')?.props.accessibilityLabel as string | undefined);
const lit = () => {
  wait(REST_MS);
  return clean(screen.queryByTestId('time-lit-words')?.props.accessibilityLabel as string | undefined);
};
const cuts = () => ['day', 'juz', 'surah'].filter((c) => has(`time-cut-${c}`));
const value = () => clean((screen.getByTestId('time-sun').props.accessibilityValue as { text: string } | undefined)?.text);
const say = (actionName: string) => fireEvent(screen.getByTestId('time-sun'), 'accessibilityAction', { nativeEvent: { actionName } });
type H = Record<string, (...a: unknown[]) => void>;
const handlers = (id: string) => (getByGestureTestId(id) as unknown as { handlers: H }).handlers;
const tapAt = (turn: number, by = 30) => {
  const size = screen.getByTestId('time-sun').props.style.width as number;
  const p = sunPoint({ size, mirrored: false }, sunRadii(size).inner + by, turn);
  act(() => handlers('time-sun-tap').onEnd(p, true));
};
const state = { fail: jest.fn(), activate: jest.fn(), end: jest.fn(), begin: jest.fn() };
/** A thumb `dx` along, on the ground at `y`, not let go. */
const drag = (dx: number, y = 100) =>
  act(() => {
    const h = handlers('time-sun-page');
    const touch = (x: number, atY = y) => ({ numberOfTouches: 1, changedTouches: [{ x, y: atY }] });
    h.onTouchesDown(touch(200), state);
    h.onTouchesMove(touch(212), state);
    h.onUpdate({ x: 212 + dx });
  });
let dims: jest.SpyInstance | undefined;
const phone = (width: number, height = 956, fontScale = 1) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale });
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockReduce = false;
  mockDark = true;
  renders = 0;
  phone(440);
});
afterEach(async () => {
  cleanup();
  dims?.mockRestore();
  jest.useRealTimers();
  await i18n.changeLanguage('en');
});

describe('[ACT-59] the page', () => {
  it('first a page’s time for each thing; under it the days; in the middle how many of them', () => {
    draw();
    expect(['revise', 'read', 'memorize'].map((k) => has(`how-long-${k}`))).toEqual([true, true, true]);
    expect(cuts()).toEqual(['day', 'juz', 'surah']);
    expect(screen.getByTestId('time-cut-day').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('time-sun-number', { includeHiddenElements: true }).props.children).toBe('29');
    expect(screen.getByTestId('time-sun-unit', { includeHiddenElements: true }).props.children).toBe('of 30 days');
    expect(has('time-dots')).toBe(true);
  });
  it('at rest, what everything they set takes; its button is where that is changed', () => {
    draw();
    expect(rest()).toBe('About 1 hour. for your 20 pages a day. All 451 pages: about 23 hours, over 23 days');
    fireEvent.press(screen.getByTestId('time-schedule'));
    expect(schedule).toHaveBeenCalledTimes(1);
  });
  it('a tap on a figure shows that one’s: memorizing has the goal and its sheet, reading nothing to set', () => {
    draw({ goal: { kind: 'pages', n: 0.5 } });
    fireEvent.press(screen.getByTestId('how-long-memorize'));
    expect(rest()).toBe('About 20 minutes. for half a page, your goal');
    expect(screen.getByText('Change goal')).toBeTruthy();
    fireEvent.press(screen.getByTestId('time-goal'));
    expect(goal).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('how-long-read'));
    expect(rest()).toBe('About 35 minutes. on a day you read');
    expect([has('time-goal'), has('time-schedule')]).toEqual([false, false]);
  });
  it('no goal: one can be set, where the account has memorizing', () => {
    const { rerender } = draw();
    fireEvent.press(screen.getByTestId('how-long-memorize'));
    expect(screen.getByText('Set a goal')).toBeTruthy();
    rerender(page({ onGoal: undefined }));
    expect(has('time-goal')).toBe(false);
  });
  it('only the cuts that have a time, and with one of them no capsule', () => {
    draw({ sources: { ...none, read: [{ day: ago(1), pages: [5], minutes: 9 }] } });
    expect(has('time-cut')).toBe(false);
    screen.unmount();
    draw({ sources: { ...none, revised: ALL.revised } });
    expect([has('how-long-read'), has('how-long-memorize')]).toEqual([false, false]);
  });
  it('a kind without the cut that was chosen shows its first, and back again the chosen one', () => {
    const only = { ...ALL, read: range(0, 5).map((k) => ({ day: ago(4 * k), pages: range(293, 304), minutes: 36 })), memorized: [1, 3, 5].map((k) => ({ day: ago(k), pages: [] as number[], minutes: 40 })), sessions: [{ day: ago(1), minutes: 20 }] };
    draw({ sources: only });
    fireEvent.press(screen.getByTestId('time-cut-juz'));
    expect(screen.getByTestId('time-cut-juz').props.accessibilityState.selected).toBe(true);
    fireEvent.press(screen.getByTestId('how-long-read'));
    expect(screen.getByTestId('time-cut-juz').props.accessibilityState.selected).toBe(true);
  });
  it('before there is enough for a page’s time it says what is missing, and still draws the days', () => {
    draw({ sources: { ...none, revised: range(0, 4).map((k) => revised(k, J(25))) }, from: ago(4) });
    expect(has('how-long-not-yet')).toBe(true);
    expect(rest()).toBe('About 40 minutes. on a day you revise');
  });
  it('[ACT-53] nothing counted and nothing kept: the one line, nothing drawn, nothing to press', () => {
    draw({ sources: { ...none, revised: [revised(1, J(25), null)] }, counted: false });
    expect(clean(screen.getByTestId('how-long-not-yet').props.children)).toMatch(/^Your time isn’t counted\./);
    expect([has('time-turned'), has('time-sun'), has('time-schedule')]).toEqual([false, false, false]);
  });
  it('nothing done at all: the sentence, and no empty circle', () => {
    draw({ sources: none, from: TODAY });
    expect([has('how-long-not-yet'), has('time-turned')]).toEqual([true, false]);
  });
  it('no plan: a usual day, and the schedule is still one tap away', () => {
    draw({ plan: null });
    expect(rest()).toBe('About 1 hour. on a day you revise');
    expect(has('time-schedule')).toBe(true);
  });
});

describe('[ACT-59] what is lit', () => {
  const juz = async () => {
    draw();
    await choose('time-cut-juz');
  };
  it('a tap on a juz says how long it takes and what that is of, over the sentence; it stays lit', async () => {
    await juz();
    tapAt(0.47);
    expect(lit()).toBe('Juz 25. 40 minutes to revise. 20 pages, timed on 13 days');
    expect(rest()).toBeNull();
    expect(screen.queryByTestId('time-schedule')).toBeNull();
    // Under it: not read, and not pressed, on either platform.
    const under = { pointerEvents: 'none', accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };
    expect(screen.getByTestId('time-at-rest', { includeHiddenElements: true }).props).toMatchObject(under);
    wait(60_000);
    expect(lit()).toMatch(/^Juz 25/);
    tapAt(0.53);
    expect(lit()).toBe('Juz 26. 1 hour to revise. 20 pages, timed on 15 days');
  });
  it('tapped again, the middle, the words, or ground that is nobody’s: the sentence is back', async () => {
    await juz();
    for (const away of [() => tapAt(0.47), () => tapAt(0, -60), () => fireEvent.press(screen.getByTestId('time-turned')), () => tapAt(0.9)]) {
      tapAt(0.47);
      expect(lit()).toMatch(/^Juz 25/);
      away();
      expect(lit()).toBeNull();
      expect(rest()).toMatch(/^About 1 hour/);
    }
    // At rest the ground is nobody's button.
    expect(screen.getByTestId('time-turned').props.accessibilityState).toMatchObject({ disabled: true });
  });
  it('ground that is nobody’s is the way back, not something lit: no tick, and nothing to tap twice', async () => {
    await juz();
    tapAt(0.47);
    lit();
    mockTick.mockClear();
    tapAt(0.9);
    expect(mockTick).not.toHaveBeenCalled();
    tapAt(0.47);
    expect(lit()).toMatch(/^Juz 25/);
  });
  it('another cut lights the same part, and back again; a day says its own', async () => {
    await juz();
    tapAt(0.53);
    expect(lit()).toMatch(/^Juz 26/);
    await choose('time-cut-surah');
    expect(lit()).toMatch(/^Al-Jathiyah\. About .* to revise\. /);
    await choose('time-cut-day');
    expect(lit()).toBeNull();
    await choose('time-cut-juz');
    expect(lit()).toMatch(/^Juz 26/);
  });
  it('another thing lights the same juz if it has one', async () => {
    await juz();
    tapAt(0.47);
    expect(lit()).toMatch(/^Juz 25/);
    await choose('how-long-read');
    expect(lit()).toBeNull();
    await choose('how-long-revise');
    expect(lit()).toMatch(/^Juz 25/);
  });
});

describe('[ACT-59] turning', () => {
  const opened = () => wait(OPEN_AFTER_MS + OPEN_MS + 60);
  it('a sideways thumb anywhere on the page turns it: today first, the past as it goes right, a day for every 14 points; nothing renders meanwhile', async () => {
    draw();
    opened();
    renders = 0;
    drag(0);
    drag(28);
    expect(renders).toBe(0);
    expect(lit()).toBe('Saturday 28 November. Nothing that day');
    drag(14);
    // From where it is: one more day back.
    expect(lit()).toBe('Friday 27 November. 1 hour revising. 20 pages');
  });
  it('a juz for every 36', async () => {
    draw();
    opened();
    await choose('time-cut-juz');
    drag(0);
    const first = lit();
    expect(first).toMatch(/^Juz 2[56]\. /);
    drag(36);
    expect(lit()).not.toBe(first);
  });
  it('not on the capsule, nor on the button; up and down scrolls', async () => {
    draw();
    fireEvent(screen.getByTestId('time-cut').parent!.parent!, 'layout', { nativeEvent: { layout: { x: 0, y: 340, width: 440, height: 44 } } });
    const h = handlers('time-sun-page');
    act(() => h.onTouchesDown({ numberOfTouches: 1, changedTouches: [{ x: 200, y: 360 }] }, state));
    expect(state.fail).toHaveBeenCalledTimes(1);
    act(() => h.onTouchesDown({ numberOfTouches: 1, changedTouches: [{ x: 200, y: 100 }] }, state));
    expect(state.fail).toHaveBeenCalledTimes(1);
    act(() => h.onTouchesMove({ numberOfTouches: 1, changedTouches: [{ x: 201, y: 120 }] }, state));
    expect(state.fail).toHaveBeenCalledTimes(2);
  });
  it('with Reduce Motion there is no mark and no opening; the thumb still moves the light', async () => {
    mockReduce = true;
    draw();
    expect(has('time-mark')).toBe(false);
    drag(0);
    expect(lit()).not.toBeNull();
  });
  it('Today is beside the mark, and with no mark (Reduce Motion) in its place', () => {
    const aside = () => {
      const word = screen.getByTestId('sun-word-today', { includeHiddenElements: true });
      for (let n: typeof word | null = word; n; n = n.parent) {
        const at = [n.props.style].flat(3).find((x) => x?.transform?.[0]?.translateX != null);
        if (at) return at.transform[0].translateX as number;
      }
      return null;
    };
    draw();
    expect(aside()).toBeGreaterThan(12);
    screen.unmount();
    mockReduce = true;
    draw();
    expect(aside()).toBeCloseTo(0, 6);
  });
  it('its opening is over by the clock, whatever the animation said', async () => {
    draw();
    expect(has('time-mark')).toBe(true);
    wait(OPEN_AFTER_MS + OPEN_MS + 60);
    expect(has('time-petals')).toBe(true);
  });
  it('in Arabic it goes round the other way', async () => {
    const was = I18nManager.isRTL;
    (I18nManager as { isRTL: boolean }).isRTL = true;
    try {
      await i18n.changeLanguage('ar');
      draw();
      expect(has('time-petals')).toBe(true);
      expect(screen.getByTestId('time-cut-juz').props.accessibilityLabel).toContain('الجزء');
    } finally {
      (I18nManager as { isRTL: boolean }).isRTL = was;
    }
  });
});

describe('[ACT-59] VoiceOver', () => {
  it('has it as one adjustable: from today, one at a time, round past the end, with its place', () => {
    draw();
    const sun = screen.getByTestId('time-sun');
    expect(sun.props).toMatchObject({ accessibilityRole: 'adjustable', accessibilityLabel: 'How long it takes you, Day. Revised on 29 of the last 30 days', accessibilityHint: 'Swipe up or down for each day' });
    expect(value()).toBe('Monday 30 November. 40 minutes revising. 20 pages, 1 of 30');
    say('increment');
    expect(lit()).toMatch(/^Monday 30 November/);
    say('increment');
    expect(lit()).toBe('Sunday 29 November. 1 hour revising. 20 pages');
    expect(value()).toMatch(/2 of 30$/);
    say('decrement');
    say('decrement');
    expect(value()).toMatch(/30 of 30$/);
  });
  it('and says what the days in its middle are of, for each thing', async () => {
    draw();
    const label = () => screen.getByTestId('time-sun').props.accessibilityLabel;
    await choose('how-long-read');
    expect(label()).toBe('How long it takes you, Day. Read on 6 of the last 30 days');
    await choose('how-long-memorize');
    await choose('time-cut-juz');
    expect(label()).toBe('How long it takes you, Juz. Memorized on 3 of the last 30 days');
  });
  it('in Arabic the days are not called today', async () => {
    await i18n.changeLanguage('ar');
    draw();
    expect(screen.getByTestId('time-cut-day').props.accessibilityLabel).toContain(t('howLong.cutDay'));
    expect(t('howLong.cutDay')).not.toBe(t('common.today'));
  });
  it('a juz’s time is said with what it is of', () => {
    draw();
    fireEvent.press(screen.getByTestId('time-cut-juz'));
    expect(value()).toBe('Juz 25. 40 minutes to revise. 20 pages, timed on 13 days, 1 of 2');
  });
});

describe('room and colour', () => {
  it('as large as the figures, the words and a button leave, with Revo’s beside them; on an SE all of it fits; at the largest text Revo’s is under it', () => {
    expect(timeBox({ width: 440, height: 760, revo: 72, fontScale: 1 })).toBe(423);
    expect(timeBox({ width: 402, height: 678, revo: 72, fontScale: 1 })).toBe(341);
    expect(timeBox({ width: 375, height: 541, revo: 72, fontScale: 1 })).toBe(212);
    expect(timeBox({ width: 440, height: 760, revo: 72, fontScale: 3.1 })).toBe(302);
    expect(timeBox({ width: 320, height: 430, revo: 72, fontScale: 3.1 })).toBe(212);
    expect(timeBox({ width: 1000, height: 1200, revo: 72, fontScale: 1 })).toBe(470);
  });
  it('nothing jumps from one thing to the next: reading has no button, and the same drawing’s room', async () => {
    draw();
    const size = () => screen.getByTestId('time-sun').props.style.width;
    const was = size();
    await choose('how-long-read');
    expect(has('time-schedule')).toBe(false);
    expect(size()).toBe(was);
  });
  it('the middle always says what its number is of: on an SE in one word', () => {
    for (const [w, h, scale, said] of [[440, 956, 1, 'of 30 days'], [375, 667, 1, 'days'], [320, 568, 3.1, 'days']] as const) {
      phone(w, h, scale);
      draw();
      expect([w, screen.getByTestId('time-sun-unit', { includeHiddenElements: true }).props.children]).toEqual([w, said]);
      screen.unmount();
    }
  });
  it('nothing on it is cut: the words wrap, at every width and text size', () => {
    for (const [w, scale] of [[320, 1], [320, 3.1], [375, 3.1], [440, 1]] as const) {
      phone(w, 667, scale);
      draw();
      const lines = screen.getAllByTestId(/^time-rest-line-/);
      expect(lines.length).toBe(2);
      lines.forEach((l) => expect(l.props.numberOfLines).toBeUndefined());
      screen.unmount();
    }
  });
  it('each kind has its light, light and dark: revising the sun’s own, memorizing and reading apart from it and from each other', () => {
    for (const dark of [true, false]) {
      const palette = paletteV2(dark, 'crimson');
      const tips = (['revise', 'read', 'memorize'] as const).map((k) => kindTokens(k, sunV2(dark, 'crimson'), palette).tip);
      expect(new Set(tips).size).toBe(3);
      expect(kindTokens('revise', sunV2(dark, 'crimson'), palette)).toEqual(sunV2(dark, 'crimson'));
    }
  });
});
