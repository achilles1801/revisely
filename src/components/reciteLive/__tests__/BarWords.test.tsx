// The last words said, in the take's bar (RECITE-35): both or the newest alone, whole, and calm as they come.
import React from 'react';
import { I18nManager, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BAR_WORDS, BarWords, forgetBarWidthsForTests, MEASURE_WAIT_MS } from '../BarWords';
import { BarWord } from '../../../lib/reciteLive/view';
import { paletteV2 } from '../../../theme/v2';
import { clippedArabic } from '../../../../jest/arabicLines';

let mockIsDark = false;
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2: palette } = jest.requireActual('../../../theme/v2');
  return { useTheme: () => ({ palette: palette(mockIsDark, 'indigo'), isDark: mockIsDark }) };
});

const all = { includeHiddenElements: true };
const YASJUDUN = 'يَسْجُدُونَ';
const SHAMS = 'لِلشَّمْسِ';
const WIDEST = 'وَٱلْمُسْتَضْعَفِينَ';
const MIN = 'مِنْ';
// CoreText's widths at the bar's size.
const W: Record<string, number> = { [YASJUDUN]: 53.76, [SHAMS]: 49.78, [WIDEST]: 82.92, [MIN]: 21.4 };
const width = (text: string) => text.split(' ').reduce((sum, w) => sum + W[w], 0) + 5.84 * (text.split(' ').length - 1);
const word = (w: number, text: string, tone: BarWord['tone'] = 'said'): BarWord => ({ w, text, tone });

const place = (px: number) => fireEvent(screen.getByTestId('recite-words-place', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: px, height: 50 } } });
/** Every hidden text asked for is laid out, together, as the phone does in the next frame. */
const frame = () =>
  act(() => {
    for (const m of screen.queryAllByTestId('recite-measure', all)) {
      m.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: width(m.props.children as string), height: 50 } } });
    }
  });
/** What is drawn: the words, oldest first. */
const drawn = () => {
  const text = screen.getByTestId('recite-words', all);
  return React.Children.toArray(text.props.children).map((c) => (c as React.ReactElement<{ children: unknown[] }>).props.children[1] as string);
};
const size = () => StyleSheet.flatten(screen.getByTestId('recite-words', all).props.style).fontSize as number;

beforeEach(() => {
  forgetBarWidthsForTests();
  jest.useFakeTimers();
  mockIsDark = false;
});
afterEach(() => jest.useRealTimers());

const PAIR = [word(1, YASJUDUN), word(2, SHAMS, 'current')];

it('[WORD-2] an open tanween is measured as it is drawn: without the small meem the page doesn’t have', () => {
  const MARAD = 'مَرَضٌۭ';
  const DRAWN = 'مَرَضٌ';
  W[DRAWN] = 40;
  render(<BarWords words={[word(1, MIN), word(2, MARAD, 'current')]} />);
  place(50);
  expect(screen.queryAllByTestId('recite-measure', all).map((m) => m.props.children)).toEqual([`${MIN} ${DRAWN}`, DRAWN]);
  frame();
  expect(drawn()).toEqual([DRAWN]);
});

describe('what is drawn', () => {
  it.each([
    ['a Pro Max, hidden', 69, [SHAMS], 20],
    ['a Pixel 6, hidden', 50.5, [SHAMS], 20],
    ['an SE, hidden (the clock aside)', 56.5, [SHAMS], 20],
    ['an SE, shown', 78.5, [SHAMS], 20],
    ['a Pixel 6, shown', 126, [YASJUDUN, SHAMS], 20],
    ['a Pro Max, shown, before a score', 218, [YASJUDUN, SHAMS], 20],
  ])('%s: both words when both fit, else the newest', (_, px, words, fontSize) => {
    render(<BarWords words={PAIR} />);
    place(px);
    frame();
    expect(drawn()).toEqual(words);
    expect(size()).toBe(fontSize);
  });

  it('the widest word is whole, smaller only as much as it must be, with its harakat', () => {
    render(<BarWords words={[word(1, YASJUDUN), word(2, WIDEST, 'current')]} />);
    place(69);
    frame();
    expect(drawn()).toEqual([WIDEST]);
    expect(size()).toBe(16.5);
    expect((W[WIDEST] * size()) / (BAR_WORDS.fontSize as number)).toBeLessThanOrEqual(69);
    expect(clippedArabic(screen.UNSAFE_root)).toEqual([]);
  });

  it('before the bar is laid out it draws what it has (the size as ever)', () => {
    render(<BarWords words={PAIR} />);
    expect(drawn()).toEqual([YASJUDUN, SHAMS]);
    expect(size()).toBe(20);
  });

  it('a mistake keeps its highlight and the newest its ink, in both themes', () => {
    for (const dark of [false, true]) {
      mockIsDark = dark;
      const palette = paletteV2(dark, 'indigo');
      const view = render(<BarWords words={[word(1, YASJUDUN, 'wrong'), word(2, SHAMS, 'current')]} />);
      place(218);
      frame();
      expect(StyleSheet.flatten(screen.getByTestId('recite-word-current', all).props.style).color).toBe(palette.followInk);
      expect(StyleSheet.flatten(screen.getByTestId('recite-word-wrong', all).props.style).backgroundColor).toBeTruthy();
      view.unmount();
    }
  });

  it('a word said again beside itself is two words', () => {
    render(<BarWords words={[word(5, MIN), word(5, MIN, 'current')]} />);
    place(126);
    frame();
    expect(drawn()).toEqual([MIN, MIN]);
  });

  it('it is right aligned, so a line starts by the pause', () => {
    render(<BarWords words={PAIR} />);
    expect(StyleSheet.flatten(screen.getByTestId('recite-words', all).props.style)).toMatchObject({ textAlign: 'right', writingDirection: 'rtl' });
    expect(I18nManager.isRTL).toBe(false);
  });
});

describe('calm, frame by frame', () => {
  it('a new word shows only once it has been measured: the words before it stay until then', () => {
    const view = render(<BarWords words={PAIR} />);
    place(126);
    frame();
    expect(drawn()).toEqual([YASJUDUN, SHAMS]);
    // The next word comes: the frame it comes in, nothing has changed on the screen.
    view.rerender(<BarWords words={[word(2, SHAMS), word(3, WIDEST, 'current')]} />);
    expect(drawn()).toEqual([YASJUDUN, SHAMS]);
    frame();
    expect(drawn()).toEqual([WIDEST]);
  });

  it('a word already measured shows in the frame it comes in', () => {
    const view = render(<BarWords words={PAIR} />);
    place(126);
    frame();
    view.rerender(<BarWords words={[word(2, SHAMS), word(3, MIN, 'current')]} />);
    frame();
    // The first pair again (the ayah recited again): no wait, nothing to measure.
    view.rerender(<BarWords words={PAIR} />);
    expect(drawn()).toEqual([YASJUDUN, SHAMS]);
    expect(screen.queryAllByTestId('recite-measure', all)).toHaveLength(0);
  });

  it('through a whole ayah, each word is drawn one way only, from the frame it first shows', () => {
    const ayah = [YASJUDUN, SHAMS, MIN, WIDEST, MIN, SHAMS, YASJUDUN, MIN, MIN, WIDEST, SHAMS];
    for (const px of [50.5, 56.5, 69, 78.5, 126, 145, 218]) {
      forgetBarWidthsForTests();
      const view = render(<BarWords words={[word(0, ayah[0], 'current')]} />);
      place(px);
      frame();
      const seen: Record<number, Set<string>> = {};
      for (let i = 1; i < ayah.length; i++) {
        const words = [word(i - 1, ayah[i - 1]), word(i, ayah[i], 'current')];
        const states: string[] = [];
        const look = () => states.push(`${drawn().join(' ')}@${size()}`);
        view.rerender(<BarWords words={words} />);
        look();
        frame();
        look();
        // The score's digits and the clock's, under the same word.
        for (const wobble of [5, 0, 5, -0.4]) {
          place(px + wobble);
          look();
        }
        // The frames after the new word first shows hold one state: never both words and then one, or the other way.
        const after = states.filter((x) => !x.startsWith(`${[ayah[i - 2], ayah[i - 1]].filter(Boolean).join(' ')}@`) && !x.startsWith(`${ayah[i - 1]}@`));
        seen[i] = new Set(after.length ? after : [states[states.length - 1]]);
        expect(seen[i].size).toBe(1);
      }
      view.unmount();
    }
  });

  it('a change of tone or colour doesn’t wait, or change what is drawn', () => {
    const view = render(<BarWords words={PAIR} />);
    place(126);
    frame();
    view.rerender(<BarWords words={[PAIR[0], word(2, SHAMS, 'slip')]} />);
    expect(drawn()).toEqual([YASJUDUN, SHAMS]);
    expect(screen.getByTestId('recite-word-slip', all)).toBeTruthy();
    expect(screen.queryAllByTestId('recite-measure', all)).toHaveLength(0);
  });

  it('the page hidden or shown shows as many words as fit then', () => {
    render(<BarWords words={PAIR} />);
    place(145);
    frame();
    expect(drawn()).toEqual([YASJUDUN, SHAMS]);
    place(69);
    expect(drawn()).toEqual([SHAMS]);
    place(145);
    expect(drawn()).toEqual([YASJUDUN, SHAMS]);
  });

  it('a phone that never says how wide a word is still shows it, the newest, in a moment', () => {
    const view = render(<BarWords words={PAIR} />);
    place(126);
    frame();
    view.rerender(<BarWords words={[word(2, SHAMS), word(3, WIDEST, 'current')]} />);
    act(() => jest.advanceTimersByTime(MEASURE_WAIT_MS - 1));
    expect(drawn()).toEqual([YASJUDUN, SHAMS]);
    act(() => jest.advanceTimersByTime(1));
    expect(drawn()).toEqual([WIDEST]);
    expect(screen.getByTestId('recite-words', all).props.numberOfLines).toBe(1);
  });

  it('the first word of a bar whose room is known waits for its width, so it isn’t drawn twice', () => {
    render(<BarWords words={PAIR} room={69} />);
    expect(drawn()).toEqual([]);
    frame();
    expect(drawn()).toEqual([SHAMS]);
  });
});
