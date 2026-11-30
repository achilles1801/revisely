// The Activity page's panel as rendered (BEHAVIOUR.md ACT-45, ACT-46; Majd's pick, Nov 29 2026, "The week opens into the day";
// "ui should never break on edge data", Nov 27): with nothing, one, a few and many days; every kind of day's card; the picked
// day's column running into the card; and the swipe: one week back at a time, the same weekday, never past this week or before
// the first, nothing rendered while it moves, and the tab pager waiting for it. What fits where: weekPanel.property.
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

// Springs that finish when the test says so, the value staying where it was until then, and shared values that last across
// renders, as on a device (PagerTabs.settle.test). Animated styles are read when asked.
type Value = { value: number };
type Spring = { to: number; done?: (finished: boolean) => void; over?: boolean; of?: Value };
const mockSprings: Spring[] = [];
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useRef } = require('react');
  return {
    ...mock,
    useSharedValue: (init: number) => {
      const ref = useRef(null);
      if (!ref.current) {
        let v = init;
        const shared = {
          get value() {
            return v;
          },
          set value(next: unknown) {
            const spring = (next as { spring?: Spring } | null)?.spring;
            if (spring) spring.of = shared as Value;
            else v = next as number;
          },
        };
        ref.current = shared;
      }
      return ref.current;
    },
    useDerivedValue: (fn: () => unknown) => ({
      get value() {
        return fn();
      },
    }),
    withTiming: (to: number) => to,
    Extrapolation: { CLAMP: 'clamp' },
    interpolate: (x: number, [a, b]: number[], [from, to]: number[]) => from + (Math.min(1, Math.max(0, (x - a) / (b - a))) || 0) * (to - from),
    withSpring: (to: number, _config: unknown, done?: (finished: boolean) => void) => {
      const spring: Spring = { to, done };
      mockSprings.push(spring);
      return { spring };
    },
    cancelAnimation: () => {
      const s = mockSprings[mockSprings.length - 1];
      if (s && !s.over) {
        s.over = true;
        s.done?.(false);
      }
    },
  };
});
require('react-native-gesture-handler/jestSetup');
jest.mock('../../../navigation/PagerTabs', () => ({ ...jest.requireActual('../../../navigation/PagerTabs'), usePagerGesture: () => null }));
let mockHijri: string | null = null;
jest.mock('../../ramadan/useRamadanHijri', () => ({ useRamadanHijri: () => mockHijri }));

import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { fireEvent } from '@testing-library/react-native';
import { panelNarrow, WeekPanel, type WeekPanelProps } from '../WeekPanel';
import { landedDay, weekBack } from '../../../lib/weekPanel';
import { weeksDrawn } from '../useWeekSwipe';
import { paletteV2, typeV2 } from '../../../theme/v2';
import { i18n } from '../../../i18n';

const mockPalette = paletteV2(true, 'crimson');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: true }) }));

const TODAY = '2026-11-25'; // A Wednesday.
type Over = Omit<Partial<WeekPanelProps>, 'data'> & { data?: Partial<WeekPanelProps['data']> };
const onBack = jest.fn();
const onPick = jest.fn();
const onOpen = jest.fn();
const onToday = jest.fn();
const onMonth = jest.fn();
let renders = 0;
function Counted(p: WeekPanelProps) {
  renders += 1;
  return <WeekPanel {...p} />;
}
const element = (over: Over = {}) => {
  const data = { revised: [], memorized: [], read: [], noteDays: new Set<string>(), ...over.data };
  return <Counted today={TODAY} day={TODAY} back={0} most={40} onBack={onBack} onToday={onToday} onPick={onPick} onOpen={onOpen} onMonth={onMonth} {...over} data={data} />;
};
const show = (over: Over = {}) => render(element(over));
/** A day revised: its plan of `of`, `done` of them. */
const revised = (day: string, done: number, of: number, minutes: number | null = null, first = 582) => ({
  day,
  countsFor: day,
  pages: Array.from({ length: done }, (_, i) => first + i),
  assigned: Array.from({ length: of }, (_, i) => first + i),
  minutes,
});
const HIDDEN = { includeHiddenElements: true };
const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id, HIDDEN).props.style) as Record<string, number | string | undefined>;
const text = (id: string) => screen.queryByTestId(id)?.props.children as string | undefined;

let dims: jest.SpyInstance | null = null;
const at = (width: number, fontScale = 1) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 956, scale: 3, fontScale });
};
beforeEach(() => {
  jest.clearAllMocks();
  mockSprings.length = 0;
  mockHijri = null;
  renders = 0;
  at(440);
});
afterAll(() => dims?.mockRestore());

describe('[ACT-45] the week opens into the day', () => {
  it('the picked day’s column stands on the panel’s grey and runs into the card: the same colour, no gap, the card’s corner square under it', () => {
    show({ day: '2026-11-22' });
    const column = style('calendar-column');
    const card = style('calendar-preview');
    expect([column.backgroundColor, card.backgroundColor]).toEqual([mockPalette.panel, mockPalette.panel]);
    expect(card.marginTop ?? 0).toBe(0);
    // Sunday, the first column: the card's first corner is square, the other round.
    expect([card.borderTopStartRadius, card.borderTopEndRadius]).toEqual([0, 16]);
    expect(screen.getByTestId('calendar-day-2026-11-22').props.accessibilityState).toEqual({ selected: true });
    // The column's edge is the card's: the days' row and the card stand in from the screen by the same margin.
    expect([card.marginHorizontal, style('week-days').paddingHorizontal]).toEqual([12, 12]);
    screen.unmount();
    show({ day: '2026-11-28' });
    expect([style('calendar-preview').borderTopStartRadius, style('calendar-preview').borderTopEndRadius]).toEqual([16, 0]);
    screen.unmount();
    show();
    expect([style('calendar-preview').borderTopStartRadius, style('calendar-preview').borderTopEndRadius]).toEqual([16, 16]);
    // Only one day's column.
    expect(screen.getAllByTestId('calendar-column')).toHaveLength(1);
  });

  it('the whole card opens the day; a tap on a day picks it; Month opens the month', () => {
    show({ data: { revised: [revised(TODAY, 9, 20, 15)] } });
    fireEvent.press(screen.getByTestId('preview-open'));
    expect(onOpen).toHaveBeenCalledWith(TODAY);
    fireEvent.press(screen.getByTestId('calendar-day-2026-11-23'));
    expect(onPick).toHaveBeenCalledWith('2026-11-23');
    fireEvent.press(screen.getByTestId('calendar-month-link'));
    expect(onMonth).toHaveBeenCalledTimes(1);
  });

  it('a day part done: its ring, "9 of 20 revised", where, the time and the takes; never a note', () => {
    show({
      data: { revised: [revised(TODAY, 9, 20, 15)], noteDays: new Set([TODAY]) },
      recited: new Map([[TODAY, { takes: 2, pages: [] }]]),
    });
    expect(screen.getByTestId('preview-ring-figure')).toHaveTextContent('9 of 20 revised');
    expect(text('preview-place')).toMatch(/^An.Naba to /);
    expect(text('preview-time-text')).toBe('15 min');
    expect(text('preview-extra-recited-text')).toBe('2 takes');
    expect(screen.queryByTestId('progress-ring-check')).toBeNull();
    expect(screen.queryByText(/note/i)).toBeNull();
    expect(screen.getByTestId('preview-open').props.accessibilityLabel).toMatch(/^Wednesday 25 November\. 9 of 20 revised, An.Naba to .*\. 15 min\. 2 takes$/);
  });

  it('a full day: the check, and everything done in the one card', () => {
    show({
      data: { revised: [revised(TODAY, 20, 20, 41)], memorized: [{ day: TODAY, pages: [1, 2] }], read: [{ day: TODAY, pages: [3, 4], minutes: 22 }] },
      recited: new Map([[TODAY, { takes: 4, pages: [] }]]),
      spotTests: new Map([[TODAY, { tests: 3, stopped: 1, pages: [] }]]),
    });
    expect(screen.getByTestId('progress-ring-check')).toBeTruthy();
    expect(['preview-time-text', 'preview-extra-memorized-text', 'preview-extra-read-text', 'preview-extra-recited-text', 'preview-extra-spot-text'].map(text)).toEqual([
      '41 min',
      '2 pages memorized',
      '22 min read',
      '4 takes',
      'Spot test · 3 tests · 1 stopped early',
    ]);
    expect(style('preview-extras').flexWrap).toBe('wrap');
  });

  it('pages logged with no plan: how many, the ring full (ACT-32: never "2 of 0")', () => {
    show({ data: { revised: [revised(TODAY, 2, 0)] } });
    expect(screen.getByTestId('preview-ring-figure')).toHaveTextContent('2 pages revised');
  });

  it('today before anything: "0 of 20 revised" and where to start, its ring empty in the strip too; another day with nothing says so', () => {
    const start = { total: 20, lines: ['Starts at Ash-Shuraa', 'Ash-Shuraa'] };
    show({ start });
    expect(screen.getByTestId('preview-ring-figure')).toHaveTextContent('0 of 20 revised');
    expect(text('preview-place')).toBe('Starts at Ash-Shuraa');
    expect(screen.queryByTestId('preview-nothing')).toBeNull();
    // The empty ring is its track alone: an arc of no length leaves a dot at the top (the first Android pictures, Nov 30 2026).
    expect(screen.queryByTestId('progress-ring-arc')).toBeNull();
    screen.unmount();
    show({ start, day: '2026-11-23' });
    expect(screen.queryByTestId('preview-ring')).toBeNull();
    expect(text('preview-nothing')).toBe('Nothing logged this day.');
    screen.unmount();
    // A rest day, or nothing memorized: no plan to start.
    show({ start: null });
    expect(text('preview-nothing')).toBe('Nothing logged this day.');
  });

  it('[ACT-36] until the days’ items are in it says nothing of them: no count, no "nothing", no "0 of 20"', () => {
    // Its takes are known before its items: alone they would read as all of the day (the first Android pictures, Nov 30 2026).
    show({ start: { total: 20, lines: ['Starts at Ash-Shuraa'] }, data: { waiting: true }, recited: new Map([[TODAY, { takes: 2 } as never]]) });
    expect(text('calendar-week-line')).toBe(' ');
    expect(screen.queryByTestId('preview-nothing')).toBeNull();
    expect(screen.queryByTestId('preview-extras')).toBeNull();
    expect(screen.queryByTestId('preview-ring')).toBeNull();
    expect(screen.getByTestId('preview-open').props.accessibilityLabel).toBe('Wednesday 25 November');
    // The room the ring takes is kept, so the card doesn't grow and push the sections down as the items come in.
    const waiting = StyleSheet.flatten(screen.getByTestId('preview-waiting').props.style);
    screen.unmount();
    show({ data: { revised: [revised(TODAY, 9, 20, 15)] } });
    const ring = StyleSheet.flatten(screen.getByTestId('preview-ring').props.style);
    expect([waiting.minHeight, waiting.marginTop]).toEqual([ring.minHeight, ring.marginTop]);
  });

  it('[THEME-6] where the Hijri date is on the quiet line, it is there while the day’s items are still to come', () => {
    mockHijri = '12 Ramadan';
    at(375);
    show({ data: { waiting: true }, recited: new Map([[TODAY, { takes: 2 } as never]]) });
    expect(text('preview-hijri-text')).toBe('12 Ramadan');
    expect(screen.queryByTestId('preview-extra-recited')).toBeNull();
  });

  it('[ACT-31] the count: 0, 1, a few and every day, from the first revision, with the time read', () => {
    const week = weekBack(TODAY, 0);
    const days = (n: number) => week.slice(0, n).map((d) => revised(d, 5, 5));
    for (const [n, said] of [[0, '0 of 4 days revised'], [1, '1 of 4 days revised'], [3, '3 of 4 days revised'], [4, '4 of 4 days revised']] as const) {
      show({ data: { revised: days(n) } });
      expect(text('calendar-week-line')).toBe(said);
      screen.unmount();
    }
    show({ countedFrom: TODAY, data: { revised: [revised(TODAY, 5, 5)], read: [{ day: TODAY, pages: [1], minutes: 65 }] } });
    expect(text('calendar-week-line')).toBe('1 of 1 day revised · 1 h 5 min read');
    screen.unmount();
    show({ back: 1, day: '2026-11-18', data: { revised: weekBack(TODAY, 1).map((d) => revised(d, 5, 5)) } });
    expect(text('calendar-week-line')).toBe('7 of 7 days revised');
  });

  it('[ACT-52] where it opens how long today takes, the line says the week’s time of every kind and the whole of it is one button', () => {
    const onTime = jest.fn();
    const minutesOn = (days: readonly string[]) => days.length * 10;
    show({ onTime, minutesOn, data: { revised: [revised(TODAY, 5, 5)], read: [{ day: TODAY, pages: [1], minutes: 65 }] } });
    expect(text('calendar-week-line')).toBe('1 of 4 days revised · 1 h 10 min');
    const line = screen.getByTestId('calendar-week-time');
    expect(line.props).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: '1 of 4 days revised · 1 h 10 min', accessibilityHint: 'Opens how long today takes' });
    const { top, bottom } = line.props.hitSlop;
    expect(top + bottom + 18).toBeGreaterThanOrEqual(44);
    fireEvent.press(line);
    expect(onTime).toHaveBeenCalledTimes(1);
    screen.unmount();
    // No minutes that week: the days alone, and it opens all the same.
    show({ onTime, minutesOn: () => 0 });
    expect(text('calendar-week-line')).toBe('0 of 4 days revised');
    expect(screen.getByTestId('calendar-week-time')).toBeTruthy();
    screen.unmount();
    // Until the items are in, it says nothing (ACT-36); without it, the line is as it was.
    show({ onTime, minutesOn, data: { waiting: true } });
    expect([text('calendar-week-line'), screen.queryByTestId('calendar-week-time')]).toEqual([' ', null]);
    screen.unmount();
    show({ data: { revised: [revised(TODAY, 5, 5)] } });
    expect(screen.queryByTestId('calendar-week-time')).toBeNull();
  });

  it('in Ramadan the Hijri date is beside the date, or with little room one of the quiet facts; off, there is none', () => {
    mockHijri = '23 Ramadan';
    show({ data: { revised: [revised(TODAY, 9, 20, 15)] } });
    expect(screen.getByTestId('preview-hijri')).toBeTruthy();
    expect(screen.queryByTestId('preview-hijri-text')).toBeNull();
    expect(screen.getByTestId('preview-open').props.accessibilityLabel).toMatch(/^Wednesday 25 November, 23 Ramadan\. /);
    screen.unmount();
    for (const [width, scale] of [[375, 1], [440, 1.4]]) {
      at(width, scale);
      show({ data: { revised: [revised(TODAY, 9, 20, 15)] } });
      expect(text('preview-hijri-text')).toBe('23 Ramadan');
      screen.unmount();
    }
    mockHijri = null;
    show();
    expect(screen.queryByTestId('preview-hijri')).toBeNull();
  });

  it('a day with nothing but Ramadan’s date, a take or a reading shows them with no ring', () => {
    show({ day: '2026-11-23', data: { read: [{ day: '2026-11-23', pages: [1, 2], minutes: 12 }] } });
    expect(screen.queryByTestId('preview-ring')).toBeNull();
    expect(screen.queryByTestId('preview-nothing')).toBeNull();
    expect(text('preview-extra-read-text')).toBe('12 min read');
  });

  it('every line is one line, at an SE’s largest text too', () => {
    at(320, 3.1);
    show({ back: 3, day: '2026-11-04', data: { revised: [revised('2026-11-04', 9, 20, 15)] } });
    for (const id of ['calendar-strip-title', 'calendar-week-line', 'preview-date', 'preview-place', 'preview-ring-figure', 'preview-time-text']) expect({ id, lines: screen.getByTestId(id).props.numberOfLines }).toEqual({ id, lines: 1 });
    // Today goes beside the count, so the week's name keeps its line.
    expect(screen.getByTestId('calendar-today')).toBeTruthy();
  });

  it('in Arabic every number is in Arabic-Indic digits, the week’s name and the day’s too', async () => {
    await act(() => i18n.changeLanguage('ar').then(() => undefined));
    try {
      show({ back: 1, day: '2026-11-18', data: { revised: [revised('2026-11-18', 9, 20, 15)] } });
      for (const id of ['calendar-strip-title', 'calendar-week-line', 'preview-date', 'preview-place', 'preview-time-text']) expect({ id, text: text(id) }).toEqual({ id, text: expect.not.stringMatching(/[0-9]/) });
      expect(text('calendar-strip-title')).toBe('١٥–٢١ نوفمبر');
    } finally {
      await act(() => i18n.changeLanguage('en').then(() => undefined));
    }
  });
});

// ── The swipe ───────────────────────────────────────────────────────────────

/** A swipe of `dx` points; `late`: every move handed over with the release, as on a busy Android frame. */
function swipe(dx: number, { velocityX = 0, late = false } = {}) {
  act(() => {
    fireGestureHandler(getByGestureTestId('week-swipe'), [
      { state: State.BEGAN },
      { state: State.ACTIVE, translationX: Math.sign(dx) * 14 },
      ...(late ? [] : [{ state: State.ACTIVE, translationX: dx }]),
      { state: State.END, translationX: dx, velocityX },
    ]);
  });
}
const last = () => mockSprings[mockSprings.length - 1];
const settle = () =>
  act(() => {
    const s = last();
    s.over = true;
    if (s.of) s.of.value = s.to;
    s.done?.(true);
  });

describe('[ACT-46] the week swipes', () => {
  it('a swipe right shows last week: nothing renders while it moves, the week lands once it is still', () => {
    show();
    renders = 0;
    swipe(300);
    expect(last().to).toBe(-1);
    expect([renders, onBack.mock.calls.length]).toEqual([0, 0]);
    settle();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledWith(1);
    expect(renders).toBe(0);
  });

  it('the moves handed over with the release count (Android)', () => {
    show();
    swipe(300, { late: true });
    expect(last().to).toBe(-1);
  });

  it('never past this week: it gives a little and comes back, whatever the fling', () => {
    show();
    swipe(-300, { velocityX: -3000 });
    expect(last().to).toBe(0);
    settle();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('never before the account’s first week', () => {
    show({ most: 0 });
    swipe(400, { velocityX: 3000 });
    expect(last().to).toBe(0);
    screen.unmount();
    show({ most: 2, back: 2, day: '2026-11-11' });
    swipe(400, { velocityX: 3000 });
    expect(last().to).toBe(-2);
  });

  it('one week a swipe, and forward again; a small one goes nowhere', () => {
    show({ back: 3, day: '2026-11-04' });
    swipe(900, { velocityX: 5000 });
    expect(last().to).toBe(-4);
    screen.unmount();
    show({ back: 3, day: '2026-11-04' });
    swipe(-300);
    expect(last().to).toBe(-2);
    settle();
    expect(onBack).toHaveBeenCalledWith(2);
    onBack.mockClear();
    screen.unmount();
    show({ back: 3, day: '2026-11-04' });
    swipe(60);
    expect(last().to).toBe(-3);
    settle();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('a second swipe takes over the first: its page is there, only the last lands', () => {
    show();
    swipe(300, { velocityX: 900 });
    const first = last();
    // Half way to last week when the finger comes back.
    first.of!.value = -0.6;
    swipe(300, { velocityX: 900 });
    expect(first.over).toBe(true);
    expect(last().to).toBe(-2);
    expect(onBack).not.toHaveBeenCalled();
    settle();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledWith(2);
  });

  it('the weeks drawn are beside each other, the one shown alone for VoiceOver, and keep their views as they land', () => {
    show({ back: 1, day: '2026-11-18' });
    expect(screen.getByTestId('calendar-day-2026-11-18')).toBeTruthy();
    for (const d of ['2026-11-25', '2026-11-11', '2026-11-04']) {
      expect(screen.queryByTestId(`calendar-day-${d}`)).toBeNull();
      expect(screen.getByTestId(`calendar-day-${d}`, HIDDEN)).toBeTruthy();
    }
    expect(screen.queryByTestId('calendar-day-2026-10-28', HIDDEN)).toBeNull();
    const beside = screen.getByTestId('calendar-day-2026-11-11', HIDDEN);
    screen.rerender(element({ back: 2, day: '2026-11-11' }));
    expect(screen.getByTestId('calendar-day-2026-11-11')).toBe(beside);
  });

  it('while the days move the card lets go of its day and dims; it is back once the new week is drawn', () => {
    const view = show();
    const open = () => style('preview-dim');
    expect(open().opacity).toBe(1);
    swipe(300);
    last().of!.value = -0.5;
    view.rerender(element());
    expect(open().opacity).toBeLessThan(0.5);
    expect(style('calendar-column').opacity).toBe(0);
    settle();
    view.rerender(element({ back: 1, day: '2026-11-18' }));
    view.rerender(element({ back: 1, day: '2026-11-18' }));
    expect(open().opacity).toBe(1);
    expect(style('calendar-column').opacity).toBe(1);
  });

  // Android's accessibility tree leaves out what is outside its parent's box: after a swipe none of the week's days were in it
  // (run 46354143813, Nov 30 2026: TalkBack could reach none of them, and the pictures looked right).
  it.each([[0, 0], [0, 1], [0, 13], [1, 1], [1, 13], [2, 13], [12, 13], [13, 13], [520, 520]])('the row holds every week it draws, each at its own place: %i of %i weeks back', (back, most) => {
    at(440);
    const weekday = landedDay(TODAY, TODAY, back);
    show({ back, most, day: weekday });
    const row = style('week-row') as { width: number; marginStart: number };
    for (const b of weeksDrawn(back, most)) {
      const s = style(b === back ? 'calendar-week-shown' : `calendar-week-beside-${weekBack(TODAY, b)[0]}`) as { width: number; marginStart?: number; start?: number };
      const from = b === back ? s.marginStart! : s.start!;
      expect(from).toBeGreaterThanOrEqual(0);
      expect(from + s.width).toBeLessThanOrEqual(row.width);
      // Its place on the screen before the swipe's shift: a screen to the start for each week back.
      expect(row.marginStart + from).toBeCloseTo(-b * 440, 5);
    }
  });

  // Nothing may move as Today comes and goes: its box, margins and all, is no taller than what its line has without it.
  it.each([[320, 1], [375, 1], [375, 1.4], [440, 1], [440, 1.2], [440, 1.4]])('Today changes no height: %i pt, text %f', (width, scale) => {
    at(width, scale);
    show({ back: 1, day: '2026-11-18' });
    const chip = style('calendar-today') as { minHeight: number; marginTop?: number; marginBottom?: number };
    const tall = Math.max(chip.minHeight, typeV2.meta.lineHeight * scale) + (chip.marginTop ?? 0) + (chip.marginBottom ?? 0);
    const line = panelNarrow(width, scale) ? typeV2.meta.lineHeight * scale : 30; // the count's line, or the title's 38 less its 8 above
    expect(tall).toBeLessThanOrEqual(line + 0.01);
  });

  it('a day has its ring and no marks: the picked picture has none, its card says them and Month has them', () => {
    show({ data: { revised: [revised(TODAY, 9, 20, 15)], memorized: [{ day: TODAY, pages: [1, 2] }], read: [{ day: TODAY, pages: [1], minutes: 22 }], noteDays: new Set([TODAY]) } as never });
    const column = screen.getByTestId(`calendar-day-${TODAY}`);
    const round = column.findAll((n: { type: unknown; props: { style?: never } }) => typeof n.type === 'string' && (StyleSheet.flatten(n.props.style) as { width?: number } | undefined)?.width === 5);
    expect(round).toHaveLength(0);
    expect(text('preview-extra-memorized-text')).toMatch(/2 pages/);
    expect(column.props.accessibilityLabel).toMatch(/memorized/i);
  });

  it('Today shows on an earlier week only, beside Month, and comes back; its week slides in a page at most', () => {
    show();
    expect(screen.queryByTestId('calendar-today')).toBeNull();
    screen.unmount();
    const view = show({ back: 30, day: '2026-04-29' });
    fireEvent.press(screen.getByTestId('calendar-today'));
    expect(onToday).toHaveBeenCalledTimes(1);
    view.rerender(element());
    expect(last().to).toBe(0);
    expect(last().of!.value).toBe(-1);
  });

  it('with VoiceOver the week’s name steps the weeks by its actions, only where there is one', () => {
    show();
    const title = () => screen.getByTestId('calendar-strip-title');
    const names = () => (title().props.accessibilityActions as { name: string; label: string }[]).map((a) => a.label);
    expect(names()).toEqual(['Previous week']);
    fireEvent(title(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onBack).toHaveBeenCalledWith(1);
    screen.unmount();
    show({ back: 2, day: '2026-11-11' });
    expect(names()).toEqual(['Previous week', 'Next week']);
    fireEvent(title(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onBack).toHaveBeenLastCalledWith(1);
    screen.unmount();
    show({ back: 40, day: weekBack(TODAY, 40)[3] });
    expect(names()).toEqual(['Next week']);
  });
});

describe('[MEM-19] a day worked on with nothing marked, in the week', () => {
  const worked = (...days: [string, number][]) => new Map(days);
  const label = (day: string) => screen.getByTestId(`calendar-day-${day}`).props.accessibilityLabel as string;
  const marks = () => screen.queryAllByTestId('calendar-worked', HIDDEN).length;
  it('its number has the timeline’s outline, VoiceOver hears it, and the card says it with its time', () => {
    show({ day: '2026-11-23', data: { worked: worked(['2026-11-23', 7]) } });
    expect(marks()).toBe(1);
    expect(label('2026-11-23')).toBe('Monday 23 November, worked on');
    expect(text('preview-extra-worked-text')).toBe('Worked on · 7 min');
    expect(screen.queryByTestId('preview-nothing')).toBeNull();
    expect(screen.getByTestId('preview-open').props.accessibilityLabel).toBe('Monday 23 November. Worked on · 7 min');
  });
  it('is the timeline’s size, and grows with its number, never past the disc', () => {
    for (const [scale, size] of [[1, 26], [1.2, 31.2], [2, 36], [3.12, 36]] as const) {
      at(375, scale);
      show({ day: '2026-11-23', data: { worked: worked(['2026-11-23', 7]) } });
      expect([scale, Number(screen.getByTestId('calendar-worked-ring', HIDDEN).props.width ?? screen.getByTestId('calendar-worked-ring', HIDDEN).props.bbWidth)]).toEqual([scale, size]);
      screen.unmount();
    }
  });
  it('a day with a revision’s ring, part or whole, or today’s empty one, keeps only that: the card and VoiceOver say the rest', () => {
    show({
      day: '2026-11-23',
      data: { revised: [revised('2026-11-23', 2, 5), revised('2026-11-24', 5, 5)], worked: worked(['2026-11-23', 7], ['2026-11-24', 12], [TODAY, 3]) },
    });
    expect(marks()).toBe(0);
    expect(label('2026-11-23')).toBe('Monday 23 November, revised 40 percent, worked on');
    expect(label(TODAY)).toBe('Wednesday 25 November, worked on');
    expect(text('preview-extra-worked-text')).toBe('Worked on · 7 min');
  });
  it('something marked that day is what it says, and no mark of its own', () => {
    show({ day: '2026-11-23', data: { memorized: [{ day: '2026-11-23', pages: [582] }], worked: worked(['2026-11-23', 7]) } });
    expect(marks()).toBe(0);
    expect(label('2026-11-23')).toBe('Monday 23 November, memorized');
    expect(screen.queryByTestId('preview-extra-worked')).toBeNull();
  });
  it('none, one, every past day; with no time it says no time; the longest fits or says less', () => {
    show({ data: {} });
    expect(marks()).toBe(0);
    screen.unmount();
    show({ data: { worked: worked(...[22, 23, 24].map((d): [string, number] => [`2026-11-${d}`, 1439])) }, day: '2026-11-24' });
    expect(marks()).toBe(3);
    expect(text('preview-extra-worked-text')).toBe('Worked on · 23 h 59 min');
    screen.unmount();
    show({ day: '2026-11-24', data: { worked: worked(['2026-11-24', 0]) } });
    expect(text('preview-extra-worked-text')).toBe('Worked on');
  });
});
