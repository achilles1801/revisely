// [RECITE-37] A mark's card with the page's own line: what it draws, at every size of text and phone, and that it stays off
// its word and can be scrolled. How far its letters' ink reaches: letterPlace.test; whose ink the line shows: lineInk.test.
import React from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MarkCard } from '../MarkCard';
import { forgetWordWidthsForTests, setWordWidthForTests } from '../wordWidths';
import { setMarkCardLineForTests } from '../../../lib/release/markCardLine';
import { clippedArabic, arabicLines } from '../../../../jest/arabicLines';
import { touchHandlingAncestor } from '../../../../jest/scrollable';
import { drawnArabic } from '../../../lib/recite/drawn';
import { START_TEXT } from '../../../i18n/direction';
import type { Mark } from '../../../lib/reciteLive/contract';

let mockDark = false;
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => {
    const palette = require('../../../theme/v2').paletteV2(mockDark, 'indigo');
    return { palette, theme: palette, isDark: mockDark };
  },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-linear-gradient', () => {
  const { View } = jest.requireActual('react-native');
  return { LinearGradient: (p: object) => <View {...p} /> };
});
const mockUri: { now: string | null; later: string | null } = { now: 'file:///page.png', later: null };
jest.mock('../../../lib/pageCache', () => ({
  getCachedPageUri: () => mockUri.now,
  cachePage: async () => mockUri.later,
}));

const native = require('react-native/jest/MockNativeMethods');
const methods = native.default ?? native;
const words = require('../../../lib/recite/__fixtures__/quranWords').quranWords();
const text = (...points: number[]) => String.fromCodePoint(...points);
let W = words.verseFirstWord(18, 33) as number;
while (!words.uthmani(W).includes(text(0x62c, 0x64e, 0x646))) W++;
const HEARD = text(0x644, 0x62c, 0x64e, 0x646, 0x651, 0x64e, 0x62a, 0x650, 0x64a, 0x646, 0x650);
const haraka: Mark = { id: 'a', w: W, ayah: [18, 33], kind: 'harakat', sure: 'clear', slip: { expected: text(0x64e), heard: text(0x650) }, heard: HEARD, heardExact: false };
const wrong: Mark = { id: 'b', w: W, ayah: [18, 33], kind: 'word', detail: 'lookalike', sure: 'clear', heard: text(0x62c, 0x64e, 0x646, 0x651, 0x64e, 0x62a, 0x64c, 0x6ed), heardExact: true };

const style = (id: string, i = 0) => StyleSheet.flatten(screen.getAllByTestId(id)[i].props.style);
const PHONE = { max: { width: 440, height: 956, top: 62, bottom: 34 }, se: { width: 375, height: 667, top: 20, bottom: 0 } };
const calls = { dismiss: jest.fn(), close: jest.fn(), hear: jest.fn(), similar: jest.fn() };

let dims: jest.SpyInstance | null = null;
function show(marks: Mark[], { phone = 'max' as keyof typeof PHONE, fontScale = 1, y = 520, similar = false } = {}) {
  const p = PHONE[phone];
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: p.width, height: p.height, scale: 3, fontScale });
  const metrics = { frame: { x: 0, y: 0, width: p.width, height: p.height }, insets: { top: p.top, left: 0, right: 0, bottom: p.bottom } };
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MarkCard
        marks={marks}
        words={words}
        anchor={{ x: 120, y, width: 70, height: 40 }}
        onDismiss={calls.dismiss}
        onHear={calls.hear}
        onYours={() => undefined}
        onSimilar={calls.similar}
        hasSimilar={similar}
        onClose={calls.close}
      />
    </SafeAreaProvider>,
  );
  fireEvent(screen.getByTestId('mark-card-layer'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: p.width, height: p.height } } });
}
const tall = (height: number) => fireEvent(screen.getByTestId('mark-card-inside'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 380, height } } });

beforeEach(() => {
  setMarkCardLineForTests(true);
  forgetWordWidthsForTests();
  mockDark = false;
  mockUri.now = 'file:///page.png';
  mockUri.later = null;
  jest.useFakeTimers();
  Object.values(calls).forEach((f) => f.mockClear());
});
afterEach(() => {
  jest.useRealTimers();
  dims?.mockRestore();
  methods.measure.mockReset();
  setMarkCardLineForTests(undefined);
});

describe('[RECITE-37] the card', () => {
  it('shows the page’s line and the one letter, as heard and as it should be', () => {
    show([haraka]);
    expect(screen.getByTestId('mark-line-image').props.source).toEqual({ uri: 'file:///page.png' });
    const letters = screen.getAllByTestId('mark-side-letter').map((n) => n.props.children);
    expect(letters).toEqual([text(0x62a, 0x650), text(0x62a, 0x64e)]);
    expect(screen.getAllByTestId('mark-side-name').map((n) => n.props.children)).toEqual(['Kasra', 'Fatha']);
    expect(screen.getAllByTestId('mark-side').map((n) => n.props.accessibilityLabel)).toEqual([`Heard: Kasra, ${text(0x62a, 0x650)}`, `Should be: Fatha, ${text(0x62a, 0x64e)}`]);
    // The line is read as its words.
    expect(screen.getByTestId('mark-line').props.accessibilityLabel).toContain(words.uthmani(W));
    expect(screen.queryByText('Expected')).toBeNull();
  });

  it('is today’s card where it isn’t released: the words around it, expected and as heard', () => {
    setMarkCardLineForTests(false);
    show([haraka]);
    expect(screen.queryByTestId('mark-line')).toBeNull();
    expect(screen.getByText('Expected')).toBeTruthy();
    expect(screen.getByText('As heard')).toBeTruthy();
  });

  it('the word is in the middle of the strip, and the ink waits for the image: nothing drawn one way and then another', () => {
    show([haraka]);
    const page = style('mark-line-page');
    const wash = style('mark-line-wash');
    const strip = style('mark-line');
    const mid = (page.left as number) + (wash.left as number) + (wash.width as number) / 2;
    expect(Math.abs(mid - (strip.width as number) / 2)).toBeLessThan(1);
    expect(page.opacity).toBe(0);
    fireEvent(screen.getByTestId('mark-line-image'), 'load');
    expect(style('mark-line-page').opacity).toBe(1);
    // Every cover is the strip's own ground, the wash drawn again in it.
    expect(screen.getAllByTestId('mark-line-cover').length).toBeGreaterThan(1);
    // Left is left in every language.
    expect(strip.direction).toBe('ltr');
  });

  it('fades at each end by itself: one fade across, clear in its middle, took Android’s emulator down in Arabic', () => {
    show([haraka]);
    const fades = screen.getAllByTestId('mark-line-fade');
    expect(fades.map((f) => [f.props.colors.length, StyleSheet.flatten(f.props.style).width])).toEqual([
      [2, '16%'],
      [2, '16%'],
    ]);
    const ends = fades.map((f) => StyleSheet.flatten(f.props.style));
    expect([ends[0].left, ends[1].right]).toEqual([0, 0]);
    // The page's colour at the strip's own end, nothing of it inward.
    expect(fades.map((f) => f.props.colors.map((c: string) => c.length))).toEqual([
      [7, 9],
      [9, 7],
    ]);
  });

  it('without the page’s image, its words are in the app’s Arabic', async () => {
    mockUri.now = null;
    show([haraka]);
    expect(screen.queryByTestId('mark-line-image')).toBeNull();
    await act(async () => undefined);
    expect(within(screen.getByTestId('mark-line-words')).getByTestId('mark-card-expected')).toBeTruthy();
    expect(clippedArabic(screen.root as never)).toEqual([]);
  });

  it('an image that won’t draw gives the words too', () => {
    show([haraka]);
    fireEvent(screen.getByTestId('mark-line-image'), 'error');
    expect(screen.getByTestId('mark-line-words')).toBeTruthy();
  });

  it.each([1, 1.3, 2, 3.5])('no letter or sign is cut at text size %s, light or dark, on a Pro Max or an SE', (fontScale) => {
    for (const phone of ['max', 'se'] as const) {
      for (const dark of [false, true]) {
        mockDark = dark;
        for (const marks of [[haraka], [wrong], [haraka, wrong]]) {
          show(marks, { phone, fontScale });
          act(() => void jest.advanceTimersByTime(200));
          expect(clippedArabic(screen.root as never)).toEqual([]);
          expect(arabicLines(screen.root as never).length).toBeGreaterThan(1);
          // Every box's Arabic is drawn at its own size whatever the text size, so it stays in its box.
          for (const id of ['mark-side-letter', 'mark-side-word']) for (const n of screen.queryAllByTestId(id)) expect(n.props.allowFontScaling).toBe(false);
          screen.unmount();
          dims?.mockRestore();
        }
      }
    }
  });

  it('its words start where the language does: right in Arabic (a Text with no side stays left on iOS)', () => {
    for (const marks of [[haraka], [{ ...wrong, corrected: true }], [{ ...wrong, heard: undefined, detail: undefined }]] as Mark[][]) {
      show(marks);
      tall(300);
      const said = screen.UNSAFE_getAllByType(Text).filter((el) => {
        const above: (string | undefined)[] = [];
        for (let up = el.parent; up; up = up.parent) above.push(up.props.testID, up.props.accessibilityRole);
        const own = above.includes('mark-card') && !above.includes('button') && !/^mark-side-(word|letter)$/.test(String(el.props.testID));
        return own && typeof el.props.children === 'string';
      });
      expect(said.length).toBeGreaterThanOrEqual(3);
      for (const el of said) expect([el.props.children, StyleSheet.flatten(el.props.style).textAlign]).toEqual([el.props.children, START_TEXT.textAlign]);
      screen.unmount();
    }
  });
  it('draws no small meem the page doesn’t have', () => {
    show([wrong]);
    act(() => void jest.advanceTimersByTime(200));
    const all = arabicLines(screen.root as never).map((l) => l.text).join(' ');
    expect(all).toBe(drawnArabic(all));
  });
});

describe('[RECITE-37] a word’s size', () => {
  const share = (heard: number, should: number) => {
    setWordWidthForTests(drawnArabic(wrong.heard as string), heard);
    setWordWidthForTests(drawnArabic(words.uthmani(W)), should);
  };
  const sizes = () => screen.getAllByTestId('mark-side-word').map((n) => StyleSheet.flatten(n.props.style));

  it('is beside its label when it can be large there, both the same', () => {
    share(2, 2.4);
    show([wrong]);
    expect(screen.getByTestId('mark-sides')).toBeTruthy();
    const [a, b] = sizes();
    expect(a.fontSize).toBe(b.fontSize);
    expect(a.fontSize).toBeGreaterThanOrEqual(22);
  });

  it('is under its label, whole in the box, when it can’t: the widest word of the Qur’an, and a wider one heard', () => {
    for (const phone of ['max', 'se'] as const) {
      for (const wide of [4.146, 5.377]) {
        share(wide, 4.146);
        show([wrong], { phone });
        expect(screen.getByTestId('mark-sides-under')).toBeTruthy();
        const inner = (PHONE[phone].width - 24 - 32 - 8) / 2 - 24;
        for (const s of sizes()) {
          expect((s.fontSize as number) * wide * 1.06).toBeLessThanOrEqual(inner + 1);
          expect(s.fontSize).toBeGreaterThanOrEqual(20);
        }
        screen.unmount();
        dims?.mockRestore();
      }
    }
  });

  it('waits to be measured before it shows, and is drawn anyway if it never is', () => {
    const opacity = () => style('mark-card').opacity;
    show([wrong]);
    tall(250);
    expect(opacity()).toBe(0);
    for (const [i, width] of [80, 120].entries()) {
      fireEvent(screen.getAllByTestId('mark-word-measure', { includeHiddenElements: true })[0], 'layout', { nativeEvent: { layout: { width, height: 100 } } });
      expect(screen.queryAllByTestId('mark-word-measure', { includeHiddenElements: true })).toHaveLength(1 - i);
    }
    tall(250);
    expect(opacity()).toBe(1);
    screen.unmount();
    forgetWordWidthsForTests();
    show([wrong]);
    tall(250);
    expect(opacity()).toBe(0);
    act(() => void jest.advanceTimersByTime(200));
    tall(250);
    expect(opacity()).toBe(1);
  });
});

describe('[RECITE-37] its place on the screen', () => {
  const word = { top: 520, bottom: 560 };
  const card = () => style('mark-card');

  it('shows once it knows where it goes, and never on its word', () => {
    show([haraka]);
    expect(card().opacity).toBe(0);
    tall(250);
    expect(card().opacity).toBe(1);
    expect(card().top).toBe(word.bottom + 8);
  });

  it('goes over the line near the bottom, and the same card keeps its size', () => {
    show([haraka], { y: 760 });
    tall(279);
    const { top } = card();
    expect((top as number) + 279 + 28).toBeLessThanOrEqual(760 - 8 + 1);
  });

  it('gives up its place’s line, then the line and the letters get smaller, before it would scroll', () => {
    show([haraka], { phone: 'se', y: 310 });
    tall(280);
    expect(screen.queryByTestId('mark-card-place')).toBeNull();
    expect(style('mark-line').height).toBeLessThan(100);
    expect(style('mark-side-letter').fontSize).toBeLessThan(36);
    expect(style('mark-side-letter').fontSize).toBeGreaterThanOrEqual(23);
    expect(card().opacity).toBe(0);
    tall(225);
    expect(card().opacity).toBe(1);
    expect(screen.queryByTestId('mark-card-fade')).toBeNull();
  });

  it('past that it scrolls inside, and the scroll is free to take a drag', () => {
    show([haraka, wrong], { phone: 'se', y: 310, fontScale: 3.5 });
    act(() => void jest.advanceTimersByTime(200));
    tall(640);
    tall(560);
    const scroll = screen.getByTestId('mark-card-scroll');
    expect(scroll.props.scrollEnabled).toBe(true);
    const max = StyleSheet.flatten(scroll.props.style).maxHeight as number;
    expect(max).toBeLessThan(300);
    const top = card().top as number;
    expect(top >= 350 + 8 || top + max + 28 <= 310 - 8 + 1).toBe(true);
    expect(screen.getByTestId('mark-card-fade')).toBeTruthy();
    expect(touchHandlingAncestor(scroll as never)).toBeNull();
    fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 560 - max }, contentSize: { height: 560 }, layoutMeasurement: { height: max } } });
    expect(screen.queryByTestId('mark-card-fade')).toBeNull();
  });

  it('several marks on one word share the line, each with its own Not a mistake', () => {
    show([haraka, wrong]);
    act(() => void jest.advanceTimersByTime(200));
    expect(screen.getAllByTestId('mark-line')).toHaveLength(1);
    const off = screen.getAllByTestId('mark-card-dismiss');
    expect(off).toHaveLength(2);
    fireEvent.press(off[1]);
    expect(calls.dismiss).toHaveBeenCalledWith('b');
  });

  it('shows with no layout event at all: it asks for its sizes after each commit', () => {
    // What Android did (E2E, Nov 30 2026): a card drawn before its screen's size was known was never told its own, and stayed
    // hidden. And what any phone does when a size stays the same: nothing is said.
    const sizes = { height: 250 };
    methods.measure.mockImplementation((cb: (x: number, y: number, w: number, h: number, px: number, py: number) => void) => cb(0, 0, 440, sizes.height, 0, 0));
    const draw = (marks: Mark[]) => (
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 440, height: 956 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <MarkCard
          marks={marks}
          words={words}
          anchor={{ x: 120, y: 20, width: 70, height: 40 }}
          onDismiss={calls.dismiss}
          onHear={calls.hear}
          onYours={() => undefined}
          onSimilar={calls.similar}
          hasSimilar={false}
          onClose={calls.close}
        />
      </SafeAreaProvider>
    );
    const { rerender } = render(draw([haraka]));
    expect(card().opacity).toBe(1);
    // Another mark on the word while it is open, as tall; then a word, measured the same way.
    rerender(draw([{ ...haraka, id: 'z' }]));
    expect(card().opacity).toBe(1);
    rerender(draw([wrong]));
    expect(card().opacity).toBe(1);
    expect(screen.queryByTestId('mark-word-measure', { includeHiddenElements: true })).toBeNull();
    // A card made smaller to fit, whose height then doesn't change.
    screen.unmount();
    sizes.height = 400;
    render(draw([haraka]));
    expect(card().opacity).toBe(1);
    expect(screen.queryByTestId('mark-card-place')).toBeNull();
  });

  it('a touch outside closes it; its buttons are the card’s own', () => {
    show([haraka], { similar: true });
    fireEvent(screen.getByTestId('mark-card-backdrop'), 'responderGrant');
    expect(calls.close).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('mark-card-hear'));
    expect(calls.hear).toHaveBeenCalledWith(haraka);
    expect(screen.getByTestId('mark-card-yours')).toBeTruthy();
    fireEvent.press(screen.getByTestId('mark-card-similar'));
    expect(calls.similar).toHaveBeenCalledWith(haraka);
  });
});
