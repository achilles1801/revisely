// Coverage's page, the sun (ACT-47, ACT-48), as rendered: its words at rest and under a finger, its action and when it is done,
// what waits for the items, and that nothing on it is cut from 320 pt at any text size. The drawing: QuranSun.test; the touch: SunTurning.test.
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { textWidth } from '../../../../jest/textWidth';
import { i18n } from '../../../i18n/instance';
import { shiftDay } from '../../../lib/dayKeys';
import { getAllSurahs } from '../../../lib/quranData';
import { NBSP, plainText } from '../../../lib/passages';
import type { SunData } from '../../../lib/sunData';

jest.mock('../../../context/ThemeContext', () => {
  const palette = jest.requireActual('../../../theme/v2').paletteV2(true, 'crimson');
  return { useTheme: () => ({ palette, theme: palette, isDark: true }) };
});
jest.mock('../../../navigation/TabBar', () => ({ useTabBarFootprint: () => 86 }));
jest.mock('../../../lib/revo/presence', () => ({ useRevoFootprint: () => 72 }));
jest.mock('react-native-safe-area-context', () => ({ ...jest.requireActual('react-native-safe-area-context'), useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
let mockSun: { rounds: { text: string } | null; frame: { size: number }; label: string; drawing: { layout: { units: unknown[] } }; mover: { go: (i: number) => void }; value?: string };
let mockRenders = 0;
require('react-native-gesture-handler/jestSetup');
jest.mock('../QuranSun', () => ({
  QuranSun: (props: typeof mockSun) => {
    mockSun = props;
    mockRenders += 1;
    return null;
  },
}));
import { SunPage } from '../SunPage';

const TODAY = '2026-11-29';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
function data(memorized: number[], wait: (p: number) => number | null, o: Partial<SunData> & { cycleDays?: number | null } = {}): SunData {
  const { cycleDays = 23, ...rest } = o;
  return {
    input: {
      memorized,
      last: (p) => (wait(p) == null ? null : shiftDay(TODAY, -wait(p)!)),
      since: () => shiftDay(TODAY, -60),
      today: TODAY,
      cycleDays,
      comesRound: new Map(memorized.map((p) => [p, shiftDay(TODAY, p % 20)])),
    },
    uid: 'me',
    perDay: 20,
    since: '2026-08-31',
    firstRoundUntil: '2026-09-22',
    todayLeft: true,
    ...rest,
  };
}
// Yusuf, Al-Anbiya and Ya-Sin late, by pages of their own.
const LATE = new Map([...range(236, 247).map((p) => [p, 37] as const), ...range(323, 331).map((p) => [p, 32] as const), ...range(441, 444).map((p) => [p, 27] as const)]);
const late = data(range(1, 604), (p) => LATE.get(p) ?? 3);
const onTime = data(range(1, 604), (p) => Math.floor((604 - p) / 30));
const away = data(range(1, 604), () => 36);

let dims: jest.SpyInstance | undefined;
const phone = (width: number, height = 900, fontScale = 1) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale });
};
afterEach(async () => {
  cleanup();
  dims?.mockRestore();
  dims = undefined;
  await i18n.changeLanguage('en');
});
const props = { onReviseTomorrow: jest.fn(), onStartToday: jest.fn() };
const draw = (sun: SunData, o: Record<string, unknown> = {}) => render(<SunPage sun={sun} revised={[{ countsFor: TODAY, pages: range(1, 302) }]} {...props} {...o} />);
const read = (id: string) => plainText(screen.getByTestId(id).props.accessibilityLabel);
/** A unit lit, by its place in the order. */
const rest = (at: number) => act(() => mockSun.mover.go(at - 1));
beforeEach(() => {
  jest.clearAllMocks();
  mockRenders = 0;
});

it('says how it stands, and VoiceOver hears the title and its sentence together', () => {
  draw(late);
  expect(read('sun-words')).toBe('3 surahs are late. Yusuf 37 days, Al-Anbiya 32 days, Ya-Sin 27 days. They all come round by 18 December.');
});

it('the one action: these pages first tomorrow, then done and not tappable, with Add to plan on a custom plan', () => {
  draw(late);
  fireEvent.press(screen.getByTestId('sun-first-tomorrow'));
  expect(props.onReviseTomorrow).toHaveBeenCalledWith([...LATE.keys()]);
  screen.unmount();
  const add = jest.fn();
  draw(late, { firstTomorrow: new Set(LATE.keys()), onAddToPlan: add });
  expect(screen.queryByTestId('sun-first-tomorrow')).toBeNull();
  expect(screen.getByTestId('sun-first-tomorrow-done')).toBeTruthy();
  fireEvent.press(screen.getByTestId('sun-first-tomorrow-add-to-plan'));
  expect(add).toHaveBeenCalledWith([...LATE.keys()]);
  screen.unmount();
  // Some of them already first: the button is still for the rest.
  draw(late, { firstTomorrow: new Set([236]) });
  expect(screen.getByTestId('sun-first-tomorrow')).toBeTruthy();
});

it('away: today’s pages, while today has some', () => {
  draw(away);
  fireEvent.press(screen.getByTestId('sun-start-today'));
  expect(props.onStartToday).toHaveBeenCalledTimes(1);
  screen.unmount();
  draw({ ...away, todayLeft: false });
  expect(screen.queryByTestId('sun-start-today')).toBeNull();
});

it('nothing late: no action', () => {
  draw(onTime);
  expect(read('sun-words')).toMatch(/^Nothing is late\. .* has waited longest, 20 days\./);
  expect(screen.queryByTestId('sun-first-tomorrow')).toBeNull();
  expect(screen.queryByTestId('sun-start-today')).toBeNull();
});

it('the middle’s number waits for the items; the rays and the words don’t', () => {
  draw(onTime, { revised: null });
  expect(mockSun.rounds).toBeNull();
  expect(mockSun.label).toBe('Your Qur’an');
  expect(mockSun.drawing.layout.units).toHaveLength(30);
  expect(read('sun-words')).toMatch(/^Nothing is late/);
  screen.rerender(<SunPage sun={onTime} revised={[{ countsFor: TODAY, pages: range(1, 302) }]} {...props} />);
  expect(mockSun.rounds!.text).toBe('50%');
});

it('nothing memorized: it says so, with no number', () => {
  draw(data([], () => 0));
  expect(read('sun-words')).toBe('Nothing memorized yet. Every page you memorize becomes a ray here.');
  expect(mockSun.rounds).toBeNull();
  expect(mockSun.value).toBeUndefined();
});

describe('room', () => {
  it('as wide as a Pro Max; on an SE with a button, what the words leave', () => {
    phone(440, 956);
    draw(late);
    expect(mockSun.frame.size).toBe(440);
    screen.unmount();
    phone(375, 667);
    draw(late);
    expect(mockSun.frame.size).toBe(236);
    screen.unmount();
    phone(375, 760);
    draw(onTime);
    expect(mockSun.frame.size).toBe(760 - 62 - 48 - 86 - 72 - 170);
  });

  // The largest the page's text grows to is 1.4×.
  const BIG = 1.4;
  it.each(['en', 'ar'] as const)('%s: no piece of a line that can’t be broken is wider than a 320 pt screen at the largest text', async (lang) => {
    await i18n.changeLanguage(lang);
    phone(320, 568, 3.1);
    const wide = (text: string, size: number, bold: boolean) => Math.max(...text.split(' ').map((w) => textWidth(w, bold ? 'figure@20' : 'meta@13', (size * BIG) / (bold ? 20 : 13))));
    const bad: string[] = [];
    const check = (id: string) => {
      const words = screen.getByTestId(id);
      const [title, ...lines] = words.findAll((n: { type: unknown }) => n.type === 'Text');
      const of = (n: { props: { children: unknown } }) => [n.props.children].flat().join('');
      const size = (n: { props: { style: unknown } }) => (StyleSheet.flatten(n.props.style as never) as { fontSize: number }).fontSize;
      if (lang === 'en' && wide(of(title), size(title), true) > 320 - 36) bad.push(`title: ${of(title)}`);
      for (const l of lines) if (lang === 'en' && wide(of(l), size(l), false) > 320 - 36) bad.push(of(l));
      // Nothing limits the lines, so a long one wraps whole words and is never cut.
      for (const n of [title, ...lines]) expect(n.props.numberOfLines).toBeUndefined();
    };
    for (const s of getAllSurahs()) {
      const pages = range(s.startPage, s.endPage);
      draw(data(range(1, 604), (p) => (pages.includes(p) ? 365 : 3)));
      check('sun-words');
      fireEvent.press(screen.getByTestId('sun-cut-surah'));
      rest(s.number);
      check('sun-touched');
      screen.unmount();
    }
    draw(data(range(1, 604), (p) => (p > 400 ? null : 3)));
    check('sun-words');
    screen.unmount();
    draw(away);
    check('sun-words');
    const label = screen.getByTestId('sun-start-today').findByProps({ accessibilityRole: undefined, maxFontSizeMultiplier: BIG });
    expect(label.props.numberOfLines).toBeUndefined();
    expect(bad).toEqual([]);
  });

  it('a name and its days are one piece', () => {
    draw(late);
    expect(screen.getByTestId('sun-words-line-0').props.children).toContain(`Yusuf${NBSP}37${NBSP}days`);
  });

  it('the title is the boards’ 30 and 27, and smaller on a 320 pt screen, where a long name at the largest text would break', () => {
    const size = (width: number) => {
      phone(width);
      draw(onTime);
      const { fontSize } = StyleSheet.flatten(screen.getByText('Nothing is late').props.style) as { fontSize: number };
      screen.unmount();
      return fontSize;
    };
    expect([440, 402, 375, 320].map(size)).toEqual([30, 30, 27, 24]);
  });

  it('Arabic’s title has taller lines than English’s', async () => {
    draw(onTime);
    const en = StyleSheet.flatten(screen.getByText('Nothing is late').props.style) as { lineHeight: number; letterSpacing: number };
    screen.unmount();
    await i18n.changeLanguage('ar');
    draw(onTime);
    const ar = StyleSheet.flatten(screen.getByText('لا شيء متأخر').props.style) as { lineHeight: number; letterSpacing: number };
    expect(ar.lineHeight).toBeGreaterThan(en.lineHeight);
    // Tracking pulls Arabic's joined letters out of shape: English has the boards', Arabic none.
    expect([en.letterSpacing, ar.letterSpacing]).toEqual([-0.5, 0]);
  });
});
