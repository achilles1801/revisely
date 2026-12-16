// Coverage's page, the shelf (ACT-60) and its magnifier (ACT-61), as rendered: what it says at rest and of what is picked, by a tap and
// by a slide, its surahs, its action and when it is done, and that no word on a book is cut at any width, text size or number of books.
// What the books are and where they stand: lib/shelf.
import React from 'react';
import { Dimensions, I18nManager, Modal, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import { textWidth } from '../../../../jest/textWidth';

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
import { plainText } from '../../../lib/passages';
import { getPagesForJuz } from '../../../lib/quranData';
import type { ShelfData } from '../../../lib/shelf/data';
import { ShelfPage } from '../ShelfPage';

const TODAY = '2026-12-01';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const juz = (...n: number[]) => n.flatMap(getPagesForJuz);
function data(memorized: number[], wait: (p: number) => number | null, o: Partial<ShelfData> & { cycleDays?: number | null; since?: number } = {}): ShelfData {
  const { cycleDays = 23, since = 60, ...rest } = o;
  return {
    input: {
      memorized,
      last: (p) => (wait(p) == null ? null : shiftDay(TODAY, -wait(p)!)),
      since: () => shiftDay(TODAY, -since),
      today: TODAY,
      cycleDays,
      comesRound: new Map(memorized.map((p) => [p, shiftDay(TODAY, 3)])),
    },
    perDay: 20,
    firstRoundUntil: '2026-09-22',
    todayLeft: true,
    ...rest,
  };
}
// Juz 18 by two of its pages, and all of Juz 27; Juz 30 is the first half of it.
const some = data([...juz(17, 18, 27, 29), ...juz(30).slice(0, 10)], (p) => (p === 345 || p === 346 ? 40 : p >= 522 && p < 542 ? 25 : p < 400 ? 8 : 1));
const all = data(range(1, 604), (p) => p % 20);
const props = { onReviseTomorrow: jest.fn(), onStartToday: jest.fn() };
let dims: jest.SpyInstance | undefined;
const phone = (width: number, height = 956, fontScale = 1) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale });
};
const draw = (d: ShelfData, o: Partial<React.ComponentProps<typeof ShelfPage>> = {}) => render(<ShelfPage data={d} {...props} {...o} />);
const read = () => plainText(screen.getByTestId('shelf-words').props.accessibilityLabel);
const book = (n: number) => screen.getByTestId(`shelf-book-${n}`);
const label = (id: string) => plainText(screen.getByTestId(id).props.accessibilityLabel);
const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
const books = () => screen.getAllByTestId(/^shelf-book-/).map((b) => Number(b.props.testID.slice(11)));
beforeEach(() => {
  jest.clearAllMocks();
  phone(440);
});
afterEach(async () => {
  cleanup();
  dims?.mockRestore();
  dims = undefined;
  I18nManager.isRTL = false;
  await i18n.changeLanguage('en');
});

it('a book for each juz they have, each saying its days and its juz; late ones pulled out, with an edge and the word', () => {
  draw(some);
  expect(books()).toEqual([17, 18, 27, 29, 30]);
  expect([17, 18, 27, 30].map((n) => within(screen.getByTestId(`shelf-cover-${n}`)).getAllByText(/./, { exact: false }).map((t) => t.props.children))).toEqual([
    ['8 days', 'juz', '17'],
    ['late', '40 days', 'juz', '18'],
    ['late', '25 days', 'juz', '27'],
    ['1 day', 'juz', '30'],
  ]);
  expect(style('shelf-book-18').paddingBottom).toBeGreaterThan(style('shelf-book-17').paddingBottom);
  expect([18, 17].map((n) => style(`shelf-cover-${n}`).borderWidth)).toEqual([1.5, undefined]);
  // Part of a juz is a thinner book.
  expect(style('shelf-cover-30').width).toBeLessThan(style('shelf-cover-29').width);
  expect(read()).toBe('2 juz are late. Juz 18 has waited longest, 40 days.');
});

it('a tap picks a book: its own sentence, the others dim, its surahs under it; again, and it is put back', () => {
  draw(some);
  fireEvent.press(book(18));
  expect(read()).toBe('Juz 18 was revised 40 days ago. 2 of its 20 pages are late. It comes round on Friday 4 December.');
  expect([17, 18].map((n) => style(`shelf-cover-${n}`).opacity)).toEqual([0.45, 1]);
  expect(book(18).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getAllByTestId(/^shelf-surah-\d/).map((s) => s.props.testID)).toEqual(['shelf-surah-23', 'shelf-surah-24', 'shelf-surah-25']);
  expect(screen.queryByTestId('shelf-first-tomorrow')).toBeNull();
  fireEvent.press(book(18));
  expect(read()).toMatch(/^2 juz are late/);
  expect(screen.queryByTestId('shelf-surahs')).toBeNull();
});

it('another book is picked straight from the one before, and the empty ground puts it back', () => {
  draw(some);
  fireEvent.press(book(18));
  fireEvent.press(book(30));
  expect(read()).toBe('Juz 30 was revised yesterday. It comes round on Friday 4 December. You have 10 of its 23 pages.');
  fireEvent.press(screen.getByTestId('insights-coverage'));
  expect(read()).toMatch(/^2 juz are late/);
});

it('a surah has its own days, and every book it is in stays lit', () => {
  draw(data([...juz(1, 2, 3)], (p) => (p <= 21 ? 5 : p === 30 ? 12 : 3)));
  fireEvent.press(book(1));
  expect(label('shelf-surah-1')).toBe('Al-Fatihah, revised 5 days ago');
  fireEvent.press(screen.getByTestId('shelf-surah-2'));
  expect(read()).toMatch(/^Al-Baqarah was revised 12 days ago/);
  expect([1, 2, 3].map((n) => book(n).props.accessibilityState.selected)).toEqual([true, true, true]);
  // Its surahs stay Juz 1's, so the next one is where the finger is.
  expect(screen.getByTestId('shelf-surah-1')).toBeTruthy();
  fireEvent.press(screen.getByTestId('shelf-surah-2'));
  expect(read()).toMatch(/^Juz 1 was revised 5 days ago/);
});

describe('a finger slid along them', () => {
  const slide = (...xs: number[]) =>
    act(() => {
      const of = screen.getByTestId('shelf').props.style.width / 5;
      fireGestureHandler(getByGestureTestId('shelf-slide'), [
        { state: State.BEGAN, x: xs[0] * of, y: 100 },
        ...xs.map((x) => ({ state: State.ACTIVE, x: x * of, y: 100 })),
        { state: State.END, x: xs[xs.length - 1] * of, y: 100 },
      ]);
    });
  beforeEach(() => jest.spyOn(Date, 'now').mockImplementation(() => (clock += 100)));
  afterEach(() => jest.restoreAllMocks());
  let clock = 1;
  // Five books 64 points wide, in the middle of 424: each is a fifth of 320 from 52.
  const at = (i: number) => (52 + 64 * (i + 0.5)) / (424 / 5);

  it('picks each in turn, a tick a book, and stays on the last', () => {
    draw(some);
    slide(at(0), at(0) + 0.05, at(1), at(2));
    expect(read()).toMatch(/^Juz 27 was revised 25 days ago/);
    expect(mockTick).toHaveBeenCalledTimes(3);
  });
  it('past the last there is none, and the last stays', () => {
    draw(some);
    slide(at(3), at(4), 5.2);
    expect(read()).toMatch(/^Juz 30 was/);
  });
  it('in Arabic the first is at the right', () => {
    I18nManager.isRTL = true;
    draw(some);
    slide(at(4));
    expect(read()).toMatch(/^Juz 17 was/);
  });
  it('slid off and on the same one is one tick; a slide never puts back what is picked', () => {
    draw(some);
    fireEvent.press(book(17));
    slide(at(0));
    expect(read()).toMatch(/^Juz 17 was/);
  });
});

describe('the one action', () => {
  it('these pages first tomorrow, exactly the late ones; done, it says so and can’t be tapped', () => {
    draw(some);
    fireEvent.press(screen.getByTestId('shelf-first-tomorrow'));
    const pages = [345, 346, ...juz(27)];
    expect(props.onReviseTomorrow).toHaveBeenCalledWith(pages);
    screen.unmount();
    const add = jest.fn();
    draw(some, { firstTomorrow: new Set(pages), onAddToPlan: add });
    expect(screen.queryByTestId('shelf-first-tomorrow')).toBeNull();
    expect(screen.getByTestId('shelf-first-tomorrow-done')).toBeTruthy();
    fireEvent.press(screen.getByTestId('shelf-first-tomorrow-add-to-plan'));
    expect(add).toHaveBeenCalledWith(pages);
    screen.unmount();
    // Some of them already first: the button is still for the rest.
    draw(some, { firstTomorrow: new Set([345]) });
    expect(screen.getByTestId('shelf-first-tomorrow')).toBeTruthy();
  });
  it('over half late: today’s pages, while today has some and there is somewhere to go', () => {
    const away = data(range(1, 604), () => 36);
    draw(away);
    fireEvent.press(screen.getByTestId('shelf-start-today'));
    expect(props.onStartToday).toHaveBeenCalledTimes(1);
    screen.unmount();
    draw({ ...away, todayLeft: false });
    expect(screen.queryByTestId('shelf-start-today')).toBeNull();
    screen.unmount();
    draw(away, { onStartToday: undefined });
    expect(screen.queryByTestId('shelf-start-today')).toBeNull();
  });
  it('nothing late: none', () => {
    draw(all);
    expect(read()).toMatch(/^Nothing is late\. Juz \d+ has waited longest, 19 days\.$/);
    expect(screen.queryByTestId(/^shelf-(first-tomorrow|start-today)/)).toBeNull();
  });
});

it('nothing memorized: it says what will be here, with no shelf and nothing to find', () => {
  draw(data([], () => 0), { finding: true });
  expect(read()).toBe('Nothing memorized yet. Each juz you memorize stands here, with how long since you revised it.');
  expect(screen.queryAllByTestId(/^shelf-book-/)).toEqual([]);
  expect(screen.queryAllByTestId(/^find-surah-row-/)).toEqual([]);
});

it('a book not revised yet is plain, says so, and isn’t late', () => {
  draw(data(juz(29, 30), (p) => (p < 582 ? 1 : null), { since: 5 }));
  expect(within(screen.getByTestId('shelf-cover-30')).getByText('not yet')).toBeTruthy();
  expect(within(screen.getByTestId('shelf-cover-30')).queryByText('late')).toBeNull();
  expect(read()).toBe('20 of 43 pages so far. The rest come round by Friday 4 December.');
});

it('what is picked is let go when it is no longer memorized', () => {
  draw(some);
  fireEvent.press(book(30));
  screen.rerender(<ShelfPage data={data(juz(17, 18), () => 1)} {...props} />);
  expect(read()).toMatch(/^Nothing is late/);
});

describe('[ACT-62] as of an earlier day', () => {
  const revised = [
    { day: '2026-10-20', pages: juz(29) },
    { day: '2026-10-28', pages: juz(30) },
    { day: '2026-11-30', pages: juz(29, 30) },
  ];
  const now = data(juz(29, 30), () => 1, { since: 90 });
  const asOf = () => screen.queryByTestId('shelf-as-of');
  const choose = (key: string) => {
    act(() => void fireEvent.press(asOf()!));
    act(() => void fireEvent.press(screen.getByTestId(`sheet-action-${key}`)));
    // Its action runs once the sheet has gone (iOS: the modal's onDismiss).
    act(() => screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.()));
  };

  it('today at first; another day is the shelf as it stood then, with no late and no action; today again is today', () => {
    draw(now, { revised });
    expect(asOf()!.props.accessibilityLabel).toBe('As of today');
    choose('2026-11-01');
    expect(asOf()!.props.accessibilityLabel).toBe('As of 1 November');
    expect(read()).toBe('Juz 29 had waited longest, 12 days');
    expect([29, 30].map((n) => label(`shelf-book-${n}`))).toEqual(['Juz 29 had waited 12 days', 'Juz 30 had waited 4 days']);
    fireEvent.press(book(30));
    expect(read()).toBe('Juz 30 had waited 4 days');
    expect(asOf()!.props.accessibilityLabel).toBe('As of 1 November');
    fireEvent.press(book(30));
    choose('today');
    expect(read()).toBe('Nothing is late. Juz 29 has waited longest, 1 day.');
  });
  it('late now, and its button, aren’t of another day', () => {
    draw(data(juz(29, 30), (p) => (p < 582 ? 42 : 1), { since: 90 }), { revised: [{ day: '2026-10-20', pages: juz(29) }, { day: '2026-11-30', pages: juz(30) }] });
    expect(screen.getByTestId('shelf-first-tomorrow')).toBeTruthy();
    choose('2026-11-24');
    expect(screen.queryByTestId('shelf-first-tomorrow')).toBeNull();
    expect(read()).not.toMatch(/late/);
  });
  it('until what was revised is in, or where it isn’t all of it, there is no other day; and none while a book is picked today', () => {
    draw(now);
    expect(asOf()).toBeNull();
    screen.rerender(<ShelfPage data={now} {...props} revised={revised.slice(0, 2)} />);
    expect(asOf()).toBeNull();
    screen.rerender(<ShelfPage data={now} {...props} revised={revised} />);
    expect(asOf()).toBeTruthy();
    fireEvent.press(book(30));
    expect(asOf()).toBeNull();
  });
});

describe('[ACT-61] the magnifier', () => {
  it('the thirty juz, those they have nothing of faded, and every surah they have with its days; a tap picks it and closes', () => {
    const onFound = jest.fn();
    draw(some, { finding: true, onFound });
    expect(range(1, 30).filter((n) => !screen.getByTestId(`find-juz-${n}`).props.accessibilityState.disabled)).toEqual([17, 18, 27, 29, 30]);
    expect(label('find-juz-18')).toBe('Juz 18, revised 40 days ago, late');
    expect(label('find-surah-row-67')).toBe('Al-Mulk, revised yesterday');
    expect(screen.queryByTestId('find-surah-row-12')).toBeNull();
    fireEvent.press(screen.getByTestId('find-juz-27'));
    expect(onFound).toHaveBeenCalledTimes(1);
    expect(read()).toMatch(/^Juz 27 was revised 25 days ago/);
  });
  it('typing finds one, and a surah found is picked with its book open under it', () => {
    draw(some, { finding: true });
    fireEvent.changeText(screen.getByTestId('find-input'), 'mulk');
    expect(screen.getAllByTestId(/^find-surah-row-/)).toHaveLength(1);
    expect(screen.queryByTestId('find-juz')).toBeNull();
    fireEvent.press(screen.getByTestId('find-surah-row-67'));
    expect(read()).toMatch(/^Al-Mulk was revised yesterday/);
    expect(screen.getByTestId('shelf-surah-67').props.accessibilityState).toEqual({ selected: true });
  });
  it('nothing by that name says so', () => {
    draw(some, { finding: true });
    fireEvent.changeText(screen.getByTestId('find-input'), 'yusuf');
    expect(screen.getByTestId('find-none')).toBeTruthy();
    fireEvent.press(screen.getByTestId('find-clear'));
    expect(screen.queryByTestId('find-none')).toBeNull();
  });
});

describe('room: whatever the phone, the text and the number of books', () => {
  const cases = [320, 375, 402, 440].flatMap((width) => [1, 1.4, 3.1].flatMap((scale) => [1, 2, 5, 15, 16, 30].map((n) => [width, scale, n] as const)));
  it.each(cases)('%s pt, text ×%s, %s juz: no word on a book is wider than its place, and the shelf is as high as it says', (width, scale, n) => {
    phone(width, width < 400 ? 667 : 956, scale);
    draw(data(juz(...range(31 - n, 30)), (p) => (p % 3 ? 25 : 200), { cycleDays: 300 }));
    expect(books()).toHaveLength(n);
    const inside = style('shelf').width as number;
    expect(inside).toBe(width - 16);
    for (const j of books()) {
      const cover = style(`shelf-cover-${j}`);
      const days = screen.getByTestId(`shelf-days-${j}`);
      const s = StyleSheet.flatten(days.props.style);
      expect(days.props.allowFontScaling).toBe(false);
      expect(textWidth('200 days', 'figure@16') * (s.fontSize / 16)).toBeLessThanOrEqual(s.width);
      expect(s.width).toBeLessThanOrEqual(cover.height);
      expect(s.fontSize).toBeGreaterThanOrEqual(13.5);
      const place = style(`shelf-book-${j}`);
      expect(place.start).toBeGreaterThanOrEqual(0);
      expect(place.start + place.width).toBeLessThanOrEqual(inside + 1e-6);
      expect(cover.width).toBeLessThanOrEqual(place.width);
    }
  });

  it('the words keep their room whatever they say, so the shelf never moves under a finger', () => {
    draw(some);
    const before = StyleSheet.flatten(screen.getByTestId('shelf-words').parent!.parent!.props.style ?? {});
    fireEvent.press(book(18));
    expect(StyleSheet.flatten(screen.getByTestId('shelf-words').parent!.parent!.props.style ?? {})).toEqual(before);
  });

  it('a place to touch is as tall as the shelf over it, and each book has its own', () => {
    phone(375, 667);
    draw(all);
    expect(books()).toEqual(range(1, 30));
    for (const j of books()) expect(style(`shelf-book-${j}`)).toMatchObject({ top: 0, bottom: 0 });
  });
});

it('in Arabic every book says its days in Arabic, and no digit is Latin', async () => {
  await i18n.changeLanguage('ar');
  draw(some);
  expect(within(screen.getByTestId('shelf-cover-18')).getAllByText(/./).map((t) => t.props.children)).toEqual(['متأخر', '٤٠ يومًا', 'جزء', '١٨']);
  expect(read()).not.toMatch(/[0-9a-z]/i);
});
