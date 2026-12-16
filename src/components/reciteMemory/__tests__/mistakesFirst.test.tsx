// [RECITE-40] After a take, a take is shown by its mistakes (Revisely Dev; Settings → Testing "Takes by their mistakes", off
// unless turned on: the percentage stays the default until Majd picks): the summary's head, a day's Recited, All activity's Recitations and a shown take's card. Never a percentage
// coloured like a mistake: amber and red are the marks' own (RECITE-2), and "97.7%" read as nearly perfect for 12 mistakes.
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { TakeRecord } from '../../../lib/reciteMemory/record';
import type { Mark } from '../../../lib/reciteLive/contract';

const mockPalette = require('../../../theme/v2').paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('../../../lib/variant', () => ({ ...jest.requireActual('../../../lib/variant'), isDevVariant: () => true }));
jest.mock('../../../lib/reciteMemory/takeAudio', () => ({ useTakeRecording: () => null }));

import { TakeSummarySheet } from '../../reciteLive/TakeSummarySheet';
import { TakeDayRow, TakeListRow } from '../TakeRows';
import { ShownTakeBar } from '../ShownTakeBar';
import { PassageProgressSheet } from '../PassageProgressSheet';
import { mistakesTop } from '../AccuracyChart';
import { RECITE_CHECK_DEFAULTS, setMistakesFirstForTests, setReciteCheckSettings, resetReciteCheckSettingsForTests } from '../../../lib/reciteCheck/settings';

const words = require('../../../lib/recite/__fixtures__/quranWords').quranWords();
const A23 = words.verseFirstWord(27, 23);
const METRICS = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };
const AT = new Date(2026, 11, 9, 19, 51).getTime();
const flat = (el: { props: { style: unknown } }) => StyleSheet.flatten(el.props.style) as { color?: string };
const text = (testID: string) => {
  const el = screen.getByTestId(testID);
  return ([el.props.children].flat() as unknown[]).join('');
};

const take = (over: Partial<TakeRecord> = {}): TakeRecord => ({
  id: 'take1',
  kind: 'take',
  take: 'srv1',
  createdAt: AT,
  rev: AT,
  day: '2026-12-09',
  level: 'words',
  hidden: true,
  from: A23,
  to: A23 + 40,
  secs: 100,
  mistakes: 2,
  tajweed: 0,
  unclear: 0,
  accuracy: 0.985,
  marks: [],
  passed: [],
  recordingId: null,
  ...over,
});

const wrong = (w: number): Mark => ({ id: `m${w}`, w, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false });

function summary(marks: Mark[], byMistakes: boolean, to = A23 + 20) {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1 });
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <TakeSummarySheet
        visible
        check
        words={words}
        from={A23}
        to={to}
        seconds={102}
        marks={marks}
        score={{ text: '98.5%', level: 'warn' }}
        byMistakes={byMistakes}
        checkOwned
        onFinding={() => undefined}
        onCheck={() => undefined}
        onAgain={() => undefined}
        onDone={() => undefined}
      />
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  resetReciteCheckSettingsForTests();
  setMistakesFirstForTests(true);
  setReciteCheckSettings('u1', { mistakesFirst: true });
});
afterEach(() => {
  setMistakesFirstForTests(false);
  jest.restoreAllMocks();
});

describe('[RECITE-40] the summary’s head', () => {
  it('two mistakes: "2 mistakes", large, in ink; no percentage', () => {
    summary([wrong(A23 + 3), wrong(A23 + 5)], true);
    expect(text('take-summary-score')).toBe('2 mistakes');
    expect(flat(screen.getByTestId('take-summary-score')).color).toBe(mockPalette.text);
    expect(screen.queryByText('98.5%')).toBeNull();
  });

  it('none: "No mistakes" in the clean colour', () => {
    summary([], true);
    expect(text('take-summary-score')).toBe('No mistakes');
    expect(flat(screen.getByTestId('take-summary-score')).color).toBe(mockPalette.good);
  });

  it('a take of pages: its mistakes a page under them (RECITE-24)', () => {
    const end = words.pageRange(words.pageOf(A23) + 2)[0] + 30;
    summary([wrong(A23 + 3), wrong(A23 + 5), wrong(A23 + 60)], true, end);
    expect(text('take-summary-score')).toBe('3 mistakes');
    expect(text('take-summary-mistakes')).toMatch(/^[\d.]+ a page$/);
  });

  it('switched off: the percentage, as before', () => {
    summary([wrong(A23 + 3)], false);
    expect(text('take-summary-score')).toBe('98.5%');
    expect(text('take-summary-mistakes')).toBe('1 mistake');
  });
});

describe('[RECITE-40] past takes: Recited, All activity, the shown take', () => {
  const day = (t: TakeRecord) =>
    render(<TakeDayRow take={t} words={words} cleared={0} playable={false} onShow={() => undefined} onPlay={() => undefined} />);

  it('a day’s Recited: the mistakes where the percentage was, in ink; the line doesn’t say them again', () => {
    day(take());
    expect(text('activity-take-score')).toBe('2 mistakes');
    expect(flat(screen.getByTestId('activity-take-score')).color).toBe(mockPalette.text);
    expect(text('activity-take-line')).not.toMatch(/mistake/);
    expect(text('activity-take-line')).toMatch(/page hidden/);
  });

  it('none: "No mistakes" in the clean colour; never a mistake’s amber or red', () => {
    day(take({ mistakes: 0, accuracy: 1 }));
    expect(text('activity-take-score')).toBe('No mistakes');
    expect(flat(screen.getByTestId('activity-take-score')).color).toBe(mockPalette.good);
    screen.unmount();
    day(take({ mistakes: 6, accuracy: 0.95 }));
    expect([mockPalette.warn, mockPalette.onRedSubtle]).not.toContain(flat(screen.getByTestId('activity-take-score')).color);
  });

  it('unfinished: its line still says so', () => {
    day(take({ unfinished: true }));
    expect(text('activity-take-line')).toMatch(/unfinished/);
  });

  it('All activity’s Recitations: the mistakes alone on the right', () => {
    render(<TakeListRow take={take()} words={words} now={AT} playable={false} onPress={() => undefined} onPlay={() => undefined} first />);
    expect(text('activity-all-take-score')).toBe('2 mistakes');
    expect(screen.queryByText('98.5%')).toBeNull();
    expect(screen.getAllByText('2 mistakes')).toHaveLength(1);
  });

  it('the shown take’s card: "2 mistakes · page hidden", no percentage', () => {
    render(<ShownTakeBar take={take()} now={AT} onDone={() => undefined} surface={{ background: mockPalette.fill, border: mockPalette.separator }} />);
    expect(text('shown-take-line')).toBe('2 mistakes · page hidden');
  });

  it('switched off in Settings → Testing: the percentage, as before', () => {
    setReciteCheckSettings('u1', { mistakesFirst: false });
    day(take());
    expect(text('activity-take-score')).toBe('98.5%');
    expect(text('activity-take-line')).toMatch(/2 mistakes/);
  });

  it('off unless turned on: the percentage is the default', () => {
    expect(RECITE_CHECK_DEFAULTS.mistakesFirst).toBe(false);
    resetReciteCheckSettingsForTests();
    day(take());
    expect(text('activity-take-score')).toBe('98.5%');
  });
});

describe('[RECITE-40] the passage’s progress page follows it', () => {
  const DAY = 86_400_000;
  const sheet = (takes: TakeRecord[]) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1 });
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PassageProgressSheet visible words={words} from={A23} to={A23 + 40} takes={takes} memories={new Map()} now={AT} sameStretch onClose={() => undefined} />
      </SafeAreaProvider>,
    );
  };
  // An SVG text's words: react-native-svg's host keeps them as `content`.
  // An SVG text's words: react-native-svg's host holds them in a TSpan element of its own.
  const labels = () =>
    screen.getAllByTestId('progress-grid-label', { includeHiddenElements: true }).map((el) => String((el.props.children as { props: { children: unknown } }).props.children));
  const dotYs = () => screen.getAllByTestId('progress-dot', { includeHiddenElements: true }).map((el) => el.props.cy as number);

  it('its head is the latest take’s mistakes and its line compares them; its chart counts them up from 0', () => {
    sheet([take({ id: 'a', createdAt: AT - 2 * DAY, mistakes: 4, accuracy: 0.97 }), take({ id: 'b', createdAt: AT - DAY, mistakes: 2, accuracy: 0.985 }), take({ id: 'c', mistakes: 0, accuracy: 1 })]);
    expect(text('progress-latest')).toBe('No mistakes');
    expect(flat(screen.getByTestId('progress-latest')).color).toBe(mockPalette.good);
    expect(text('progress-line')).toMatch(/^From 4 mistakes/);
    expect(labels()).toEqual(['4', '2', '0']);
    // Fewer is lower: the last take (none) on the 0 line, the first (4) on the top one.
    const ys = dotYs();
    expect(ys[0]).toBeLessThan(ys[1]);
    expect(ys[1]).toBeLessThan(ys[2]);
  });

  it('two equal takes are level on a chart from 0, never a percentage axis zoomed to them (98% on 96–100%)', () => {
    sheet([take({ id: 'a', createdAt: AT - DAY, mistakes: 1, accuracy: 0.99 }), take({ id: 'b', mistakes: 1, accuracy: 0.99 })]);
    expect(text('progress-latest')).toBe('1 mistake');
    expect(labels()).toEqual(['2', '1', '0']);
    const ys = dotYs();
    expect(ys[0]).toBe(ys[1]);
  });

  it('“Your takes here” gives each its mistakes where its percentage was; its line doesn’t say them again', () => {
    sheet([take({ id: 'a', createdAt: AT - DAY, mistakes: 3, accuracy: 0.98 }), take({ id: 'b', mistakes: 1, accuracy: 0.99 })]);
    const figures = screen.getAllByTestId('progress-take-figure').map((el) => ([el.props.children].flat() as unknown[]).join(''));
    expect(figures).toEqual(['1 mistake', '3 mistakes']);
    for (const el of screen.getAllByTestId('progress-take-line')) expect(([el.props.children].flat() as unknown[]).join('')).not.toMatch(/mistake/);
    expect(screen.queryByText('99%')).toBeNull();
  });

  it('switched off: the percentage, its zoomed axis and the rows as before', () => {
    setReciteCheckSettings('u1', { mistakesFirst: false });
    sheet([take({ id: 'a', createdAt: AT - DAY, mistakes: 1, accuracy: 0.98 }), take({ id: 'b', mistakes: 1, accuracy: 0.98 })]);
    expect(text('progress-latest')).toBe('98.0%');
    expect(labels()[0]).toBe('100%');
    expect(screen.getAllByTestId('progress-take-line')[0]).toHaveTextContent(/1 mistake/);
  });

  it('the chart’s top: the most mistakes up to an even number, 2 at least', () => {
    expect(mistakesTop([0, 0])).toBe(2);
    expect(mistakesTop([1])).toBe(2);
    expect(mistakesTop([3, 1])).toBe(4);
    expect(mistakesTop([12])).toBe(12);
  });
});
