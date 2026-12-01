// Coverage's page with Juz | Surah | Page under the sun, and the sun turning under its mark (ACT-54, ACT-56), as rendered: the
// capsule, the words of what is lit and what puts the sentence back, VoiceOver, the list's cut kept for the account,
// and that nothing on it is cut from 320 pt at any text size. What a finger lights: useSunMover.test.
import React, { Profiler } from 'react';
import { Dimensions, I18nManager, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { textWidth } from '../../../../jest/textWidth';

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
jest.mock('../../../context/ThemeContext', () => {
  const palette = jest.requireActual('../../../theme/v2').paletteV2(true, 'crimson');
  return { useTheme: () => ({ palette, theme: palette, isDark: true }) };
});
jest.mock('../../../navigation/TabBar', () => ({ useTabBarFootprint: () => 86 }));
jest.mock('../../../lib/revo/presence', () => ({ useRevoFootprint: () => 72 }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
let mockReduce = false;
jest.mock('../../../design/motion', () => ({ useReduceMotion: () => mockReduce }));
const mockTick = jest.fn();
jest.mock('../../../design/haptics', () => ({
  ...jest.requireActual('../../../design/haptics'),
  useHaptics: () => ({ selection: mockTick }),
}));

import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { i18n } from '../../../i18n/instance';
import { shiftDay } from '../../../lib/dayKeys';
import { plainText } from '../../../lib/passages';
import { cutLayout, type SunCut } from '../../../lib/sunCut';
import { forgetSunCuts, sunCutKey } from '../../../lib/sunCutPref';
import type { SunData } from '../../../lib/sunData';
import { sunPages, sunPoint, sunRadii } from '../../../lib/sunView';
import { CUT_MS } from '../QuranSun';
import { capsuleWidth } from '../SunCutRow';
import { OPEN_AFTER_MS, OPEN_MS, REST_MS } from '../sunParts';
import { SunPage } from '../SunPage';

type Node = ReturnType<typeof screen.getByTestId>;
const TODAY = '2026-11-29';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
function data(memorized: number[], wait: (p: number) => number | null, o: Partial<SunData> = {}): SunData {
  return {
    uid: 'me',
    input: {
      memorized,
      last: (p) => (wait(p) == null ? null : shiftDay(TODAY, -wait(p)!)),
      since: () => shiftDay(TODAY, -60),
      today: TODAY,
      cycleDays: 23,
      comesRound: new Map(memorized.map((p) => [p, shiftDay(TODAY, p % 20)])),
    },
    perDay: 20,
    since: '2026-08-31',
    firstRoundUntil: '2026-09-22',
    todayLeft: true,
    ...o,
  };
}
// Yusuf, Al-Anbiya and Ya-Sin late, by pages of their own.
const LATE = new Map([
  ...range(236, 247).map((p) => [p, 37] as const),
  ...range(323, 331).map((p) => [p, 32] as const),
  ...range(441, 444).map((p) => [p, 27] as const),
]);
const late = data(range(1, 604), (p) => LATE.get(p) ?? 3);
const onTime = data(range(1, 604), (p) => Math.floor((604 - p) / 30));
const props = { onReviseTomorrow: jest.fn(), onStartToday: jest.fn() };
let renders = 0;
let dims: jest.SpyInstance | undefined;
const phone = (width: number, height = 956, fontScale = 1) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale });
};
const draw = (sun: SunData, o: Partial<React.ComponentProps<typeof SunPage>> = {}) =>
  render(
    <Profiler id="page" onRender={() => void (renders += 1)}>
      <SunPage sun={sun} revised={[{ countsFor: TODAY, pages: range(1, 604) }]} {...props} {...o} />
    </Profiler>,
  );
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const clean = (s: string | undefined) => (s == null ? null : plainText(s).replace(/ /g, ' ').replace(/‑/g, '-'));
/** The words as they are read out: the sentence's, or of what is lit. */
const read = (id: 'sun-words' | 'sun-touched') => clean(screen.queryByTestId(id)?.props.accessibilityLabel as string | undefined);
const told = () => {
  wait(REST_MS);
  return read('sun-touched');
};
const value = () => clean((screen.getByTestId('quran-sun').props.accessibilityValue as { text: string } | undefined)?.text);
const say = (actionName: string) => fireEvent(screen.getByTestId('quran-sun'), 'accessibilityAction', { nativeEvent: { actionName } });
type H = Record<string, (...a: unknown[]) => void>;
const tapAt = (p: { x: number; y: number }) =>
  act(() => (getByGestureTestId('quran-sun-tap') as unknown as { handlers: H }).handlers.onEnd({ x: p.x, y: p.y }, true));
const state = { fail: jest.fn(), activate: jest.fn(), end: jest.fn(), begin: jest.fn() };
const place = (sun: SunData, cut: SunCut, unit: number, size = 440) => {
  const u = cutLayout(sunPages(sun.input), cut).units.find((x) => x.unit === unit)!;
  return sunPoint({ size, mirrored: false }, sunRadii(size).inner + 30, (u.arc.from + u.arc.to) / 2);
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-29T15:00:00Z'));
  jest.clearAllMocks();
  mockReduce = false;
  forgetSunCuts();
  await AsyncStorage.clear();
  phone(440);
  renders = 0;
});
afterEach(async () => {
  cleanup();
  dims?.mockRestore();
  jest.useRealTimers();
  await i18n.changeLanguage('en');
});

describe('[ACT-54] Juz | Surah | Page', () => {
  it('is under the sun, on Juz until they choose, and the sentence doesn’t change with it', () => {
    draw(late);
    const words = read('sun-words');
    expect(words).toBe('3 surahs are late. Yusuf 37 days, Al-Anbiya 32 days, Ya-Sin 27 days. They all come round by 18 December.');
    const pills = () => ['juz', 'surah'].map((c) => screen.getByTestId(`sun-cut-${c}`).props.accessibilityState.selected);
    expect(pills()).toEqual([true, false]);
    expect(['juz', 'surah'].map((c) => screen.getByTestId(`sun-cut-${c}`).props.accessibilityLabel)).toEqual(['Juz, 1 of 2', 'Surah, 2 of 2']);
    for (const cut of ['surah', 'juz'] as const) {
      fireEvent.press(screen.getByTestId(`sun-cut-${cut}`));
      expect(read('sun-words')).toBe(words);
      expect(screen.getByTestId('sun-first-tomorrow')).toBeTruthy();
    }
    expect(pills()).toEqual([true, false]);
    // The one that is chosen says nothing more.
    mockTick.mockClear();
    fireEvent.press(screen.getByTestId('sun-cut-juz'));
    expect(mockTick).not.toHaveBeenCalled();
  });

  it('Page is for 40 pages or fewer, and theirs until they choose; everyone else has Juz and Surah, whatever they chose before', async () => {
    const there = () => ['juz', 'surah', 'page'].filter((c) => screen.queryByTestId(`sun-cut-${c}`) != null);
    const chosen = () => there().find((c) => screen.getByTestId(`sun-cut-${c}`).props.accessibilityState.selected);
    const pagesOf = (n: number) => data(range(604 - n + 1, 604), () => 2);
    draw(pagesOf(40));
    expect(there()).toEqual(['juz', 'surah', 'page']);
    expect(chosen()).toBe('page');
    expect(screen.getByTestId('sun-cut-page').props.accessibilityLabel).toBe('Page, 3 of 3');
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    expect(chosen()).toBe('surah');
    fireEvent.press(screen.getByTestId('sun-cut-page'));
    screen.unmount();
    // More of it memorized since.
    draw(pagesOf(41));
    expect(there()).toEqual(['juz', 'surah']);
    expect(chosen()).toBe('juz');
    screen.unmount();
    draw({ ...data([], () => 0), uid: 'new' });
    expect(there()).toEqual(['juz', 'surah']);
    expect(chosen()).toBe('juz');
    await act(async () => undefined);
  });

  it('is kept on the phone for the account, and another account starts on Juz', async () => {
    draw(late);
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    await act(async () => undefined);
    expect(await AsyncStorage.getItem(sunCutKey('me'))).toBe('surah');
    // The app opened again.
    screen.unmount();
    forgetSunCuts();
    draw(late);
    await act(async () => undefined);
    expect(screen.getByTestId('sun-cut-surah').props.accessibilityState.selected).toBe(true);
    screen.unmount();
    draw({ ...late, uid: 'someone else' });
    await act(async () => undefined);
    expect(screen.getByTestId('sun-cut-juz').props.accessibilityState.selected).toBe(true);
  });

  it('what the phone kept, read late, doesn’t undo what was chosen meanwhile; nonsense is Juz', async () => {
    await AsyncStorage.setItem(sunCutKey('me'), 'juz');
    draw(late);
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    await act(async () => undefined);
    expect(screen.getByTestId('sun-cut-surah').props.accessibilityState.selected).toBe(true);
    screen.unmount();
    forgetSunCuts();
    await AsyncStorage.setItem(sunCutKey('me'), 'hizb');
    draw(late);
    await act(async () => undefined);
    expect(screen.getByTestId('sun-cut-juz').props.accessibilityState.selected).toBe(true);
  });

  it('the cut that was shown fades off the next one and is gone by the clock; never with Reduce Motion', () => {
    draw(onTime);
    const leaving = () => screen.queryAllByTestId(/^quran-sun-leaving-juz-/, { includeHiddenElements: true }).length;
    expect(leaving()).toBe(0);
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    expect(leaving()).toBe(30);
    wait(CUT_MS + 60);
    expect(leaving()).toBe(0);
    screen.unmount();
    mockReduce = true;
    draw(onTime);
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    expect(leaving()).toBe(0);
  });

  it('each with its name: the juz, the surah, and the page by its place in its surah; their days are Last revised’s', () => {
    draw(onTime);
    tapAt(place(onTime, 'juz', 15));
    // Juz 15 is 282 to 301: the least recently revised of them is 10 days ago.
    expect(told()).toBe('Juz 15. Revised 10 days ago. It comes round on 1 December.');
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    expect(told()).toBe('Al-Isra. Revised 10 days ago. It comes round on 1 December.');
    fireEvent.press(screen.getByTestId('sun-cut-juz'));
    expect(told()).toMatch(/^Juz 15\./);
    screen.unmount();
    // A few pages: by page, its place in its surah.
    draw(data(range(285, 300), (p) => (p === 285 ? 5 : 1), { uid: 'few' }));
    tapAt(
      place(
        data(range(285, 300), () => 1),
        'page',
        285,
      ),
    );
    expect(told()).toMatch(/^Al-Isra, 4th page\. Revised 5 days ago\./);
  });

  it('what is lit stays lit; a tap on the words, the empty ground or it puts the sentence back, and the button with it', () => {
    draw(late);
    tapAt(place(late, 'juz', 5));
    expect(told()).toBe('Juz 5. Revised 3 days ago. It comes round on 1 December.');
    expect(read('sun-words')).toBeNull();
    expect(screen.queryByTestId('sun-first-tomorrow')).toBeNull();
    wait(120_000);
    expect(read('sun-touched')).toMatch(/^Juz 5/);
    fireEvent.press(screen.getByTestId('insights-coverage'));
    expect(read('sun-touched')).toBeNull();
    expect(screen.getByTestId('sun-first-tomorrow')).toBeTruthy();
    tapAt(place(late, 'juz', 5));
    expect(told()).toMatch(/^Juz 5/);
    tapAt(place(late, 'juz', 5));
    expect(told()).toBeNull();
    // At rest the ground is nobody's button.
    expect(screen.getByTestId('insights-coverage').props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByTestId('insights-coverage'));
    expect(read('sun-words')).toMatch(/^3 surahs/);
  });

  it('one not memorized only says so; the middle says the rounds', () => {
    const some = data([...range(1, 41), ...range(582, 604)], () => 2);
    draw(some);
    const cells = cutLayout(sunPages(some.input), 'juz').cells.filter((c) => c.unit === 16);
    tapAt(sunPoint({ size: 440, mirrored: false }, 130, cells[0].arc.from + 0.0001));
    expect(told()).toBe('Juz 16. Not memorized.');
    tapAt({ x: 224, y: 220 });
    expect(told()).toBeNull();
    tapAt({ x: 224, y: 220 });
    expect(told()).toMatch(/times? round\. All you’ve memorized, since 31 August\./);
  });

  it('a late one says its days; with nothing revised and none in the plan it says so', () => {
    draw(late);
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    say('increment');
    // The sentence names Yusuf first.
    expect(told()).toMatch(/^Yusuf\. Revised 37 days ago\./);
    screen.unmount();
    const bare = data(range(582, 604), () => null);
    draw({ ...bare, uid: 'other', input: { ...bare.input, comesRound: new Map() } });
    say('increment');
    expect(told()).toBe('An-Naba, 1st page. Never revised. It isn’t in your plan.');
  });

  it('nothing memorized: the sentence, no arrows, nothing to say', () => {
    draw(data([], () => 0));
    expect(read('sun-words')).toBe('Nothing memorized yet. Every page you memorize becomes a ray here.');
    expect(screen.queryByTestId('sun-next')).toBeNull();
    expect(value()).toBeNull();
    say('increment');
    expect(read('sun-touched')).toBeNull();
  });
});

describe('[ACT-54] VoiceOver', () => {
  it('the sun is one adjustable, a unit at a time in the mushaf’s order, with its place', () => {
    draw(onTime);
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    const sun = () => screen.getByTestId('quran-sun').props;
    expect(sun().accessibilityRole).toBe('adjustable');
    expect(sun().accessibilityLabel).toMatch(/^Your Qur’an/);
    expect(sun().accessibilityHint).toBe('Swipe up or down for each surah');
    // At rest: what the sentence names.
    expect(value()).toBe('Al-Fatihah, Revised 20 days ago, 1 of 114');
    say('increment');
    expect(read('sun-touched')).toMatch(/^Al-Fatihah/);
    say('increment');
    expect(value()).toBe('Al-Baqarah, Revised 20 days ago, 2 of 114');
    expect(read('sun-touched')).toMatch(/^Al-Baqarah/);
    say('decrement');
    say('decrement');
    expect(value()).toBe('An-Nas, Revised today, 114 of 114');
  });

  it('“Next late part” while there is one, whichever way it is cut', () => {
    draw(late);
    const names = () =>
      (screen.getByTestId('quran-sun').props.accessibilityActions as { name: string; label?: string }[]).map((a) => a.label ?? a.name);
    expect(names()).toEqual(['increment', 'decrement', 'Next late part']);
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    say('nextLate');
    expect(value()).toMatch(/^Al-Anbiya, 32 days, late, 21 of 114$/);
    say('nextLate');
    expect(value()).toMatch(/^Ya-Sin, 27 days, late, 36 of 114$/);
    say('nextLate');
    expect(value()).toMatch(/^Yusuf, 37 days, late, 12 of 114$/);
    screen.unmount();
    draw(onTime);
    expect(names()).toEqual(['increment', 'decrement']);
  });
});

describe('[ACT-48] the opening', () => {
  // The cover is the one path filled even-odd.
  const opens = () => screen.UNSAFE_root.findAll((n: Node) => n.props.fillRule === 'evenodd').length > 0;
  it('is over by the clock, at the first touch, with another cut, and never with Reduce Motion', () => {
    draw(onTime);
    expect(opens()).toBe(true);
    wait(OPEN_AFTER_MS + OPEN_MS + 100);
    expect(opens()).toBe(false);
    screen.unmount();
    draw(onTime);
    say('increment');
    expect(opens()).toBe(false);
    screen.unmount();
    draw(onTime);
    tapAt(place(onTime, 'juz', 4));
    expect(opens()).toBe(false);
    screen.unmount();
    forgetSunCuts();
    draw(onTime);
    fireEvent.press(screen.getByTestId('sun-cut-surah'));
    expect(opens()).toBe(false);
    screen.unmount();
    mockReduce = true;
    draw(onTime);
    expect(opens()).toBe(false);
  });
});

describe('[ACT-56] turning', () => {
  const one = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true });
  it('has a mark and no arrows; with Reduce Motion no mark', () => {
    draw(onTime);
    expect(one('sun-mark')).not.toBeNull();
    expect(one('sun-next')).toBeNull();
    expect(screen.getByTestId('sun-cut-juz')).toBeTruthy();
    screen.unmount();
    mockReduce = true;
    draw(onTime);
    expect(one('sun-mark')).toBeNull();
    expect(one('sun-next')).toBeNull();
  });

  it('a tap says what it is, and it stays', () => {
    draw(onTime);
    act(() => (getByGestureTestId('quran-sun-tap') as unknown as { handlers: H }).handlers.onEnd({ ...place(onTime, 'juz', 15) }, true));
    expect(told()).toMatch(/^Juz 15\. Revised 10 days ago\./);
    fireEvent.press(screen.getByTestId('insights-coverage'));
    expect(told()).toBeNull();
  });

  it('a drag may begin anywhere but on the capsule or the button, and on the button’s place once it is gone', () => {
    draw(late);
    const page = (getByGestureTestId('quran-sun-page') as unknown as { handlers: H }).handlers;
    const layout = (id: string, y: number, height: number) =>
      fireEvent(screen.getByTestId(id, { includeHiddenElements: true }), 'layout', {
        nativeEvent: { layout: { x: 0, y, width: 440, height } },
      });
    const begins = (y: number) => {
      state.fail.mockClear();
      act(() => page.onTouchesDown({ changedTouches: [{ x: 200, y }], numberOfTouches: 1 }, state));
      return state.fail.mock.calls.length === 0;
    };
    layout('sun-row', 446, 44);
    layout('sun-says', 490, 200);
    layout('sun-action', 80, 64);
    expect([300, 440, 446, 470, 490, 500, 580, 584, 640, 660, 800].map(begins)).toEqual([
      true,
      true,
      false,
      false,
      false,
      true,
      true,
      false,
      false,
      true,
      true,
    ]);
    // Something lit: the button is gone, and its place is the page's.
    act(() => (getByGestureTestId('quran-sun-tap') as unknown as { handlers: H }).handlers.onEnd({ ...place(late, 'juz', 5) }, true));
    told();
    expect(begins(640)).toBe(true);
    expect(begins(470)).toBe(false);
  });
});

describe('room', () => {
  const texts = () => screen.UNSAFE_root.findAll((n: Node) => typeof n.type === 'string' && n.type === 'Text');
  const str = (c: unknown): string => (Array.isArray(c) ? c.map(str).join('') : typeof c === 'string' ? c : typeof c === 'number' ? String(c) : '');
  it('the capsule’s words fit their pills at every width and text size', () => {
    for (const width of [320, 360, 375, 393, 402, 440])
      for (const fontScale of [1, 1.35, 3.1]) {
        phone(width, 800, fontScale);
        draw(onTime);
        const pill = (capsuleWidth(width, 2) - 4) / 2;
        for (const word of ['Juz', 'Surah']) {
          const label = texts().find((n: Node) => str(n.props.children) === word)!;
          expect(label.props.maxFontSizeMultiplier).toBe(1.2);
          // 15 pt semibold, from 16's widths.
          expect(textWidth(word, 'gold@16', (15 / 16) * Math.min(fontScale, 1.2))).toBeLessThanOrEqual(pill);
        }
        screen.unmount();
      }
  });

  it('on an SE, the sun, the row, three lines and the button end above Revo’s button', () => {
    phone(375, 667);
    draw(late);
    const sun = StyleSheet.flatten(screen.getByTestId('quran-sun').props.style) as { width: number; height: number };
    expect(sun.width).toBe(sun.height);
    expect(sun.width).toBeGreaterThanOrEqual(236);
    expect(-2 + sun.height + 4 + 44 + 14 + 33 + 3 + 3 * 22 + 16 + 48).toBeLessThanOrEqual(667 - 62 - 48 - 86 + 72);
  });

  it('the row has room of its own: on a phone between, the sun is smaller by it', () => {
    phone(390, 760);
    draw(onTime);
    expect(StyleSheet.flatten(screen.getByTestId('quran-sun').props.style)).toMatchObject({ width: 760 - 62 - 48 - 86 - 72 - 170 });
  });

  it('on a Pro Max the sun is as wide as the screen and the capsule is under the thumb', () => {
    phone(440, 956);
    draw(onTime);
    const sun = StyleSheet.flatten(screen.getByTestId('quran-sun').props.style) as { width: number };
    expect(sun.width).toBe(440);
    const top = 62 + 48 + 4 + 440 + 2;
    expect(top).toBeGreaterThan(956 / 2);
    expect(top + 44).toBeLessThan(956 - 86 - 72);
  });
});
