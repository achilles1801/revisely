// The whole sentence of the bar's line, opened by a tap on it (RECITE-31): what it looks like and what it takes.
import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { BarNotePopup, NOTE_FADE_MS, NOTE_MAX_SCALE } from '../BarNotePopup';
import { reciteLive as en } from '../../../i18n/en/reciteLive';
import { reciteLive as ar } from '../../../i18n/ar/reciteLive';
import { textWidth } from '../../../../jest/textWidth';
import { paletteV2 } from '../../../theme/v2';

let mockIsDark = false;
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2: palette } = jest.requireActual('../../../theme/v2');
  return { useTheme: () => ({ palette: palette(mockIsDark, 'indigo'), isDark: mockIsDark }) };
});
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

const NOTE = { text: en.bar.amberNote, colour: '#F0C05A' };
const popup = (open: boolean, over: Partial<React.ComponentProps<typeof BarNotePopup>> = {}) => (
  <BarNotePopup note={NOTE} open={open} bottom={68} onClose={jest.fn()} {...over} />
);

beforeEach(() => {
  mockIsDark = false;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

it('closed: nothing is drawn', () => {
  expect(render(popup(false)).toJSON()).toBeNull();
});

it('open: the whole sentence, as long as it is, with its dot, for VoiceOver too', () => {
  render(popup(true));
  const card = screen.getByTestId('recite-note-popup');
  const text = within(card).getByText(NOTE.text);
  expect(text.props.numberOfLines).toBeUndefined();
  expect(text.props.ellipsizeMode).toBeUndefined();
  expect(card.props.accessibilityLabel).toBe(NOTE.text);
  expect(card.findAllByType(View).some((v: { props: { style?: StyleProp<ViewStyle> } }) => StyleSheet.flatten(v.props.style)?.backgroundColor === NOTE.colour)).toBe(true);
});

it.each([false, true])('looks as the app’s other small cards do (dark %s): the sheet’s ground, the outline, 16 pt corners', (dark) => {
  mockIsDark = dark;
  const palette = paletteV2(dark, 'indigo');
  render(popup(true));
  const styles = screen.UNSAFE_getAllByType(View).map((v) => StyleSheet.flatten(v.props.style) ?? {});
  expect(styles).toContainEqual(expect.objectContaining({ backgroundColor: palette.sheet, borderColor: palette.outline, borderRadius: 16 }));
  expect(StyleSheet.flatten(screen.UNSAFE_getByType(Text).props.style)).toMatchObject({ color: palette.text, fontSize: 15 });
});

it('it sits above the bar and takes no touch but its own', () => {
  const view = render(popup(true));
  const root = view.UNSAFE_getAllByType(View)[0];
  expect(StyleSheet.flatten(root.props.style)).toMatchObject({ position: 'absolute', bottom: 68 });
  expect(root.props.pointerEvents).toBe('box-none');
});

it('a tap on it closes it; VoiceOver’s escape too', () => {
  const onClose = jest.fn();
  render(popup(true, { onClose }));
  fireEvent.press(screen.getByTestId('recite-note-popup'));
  expect(onClose).toHaveBeenCalledTimes(1);
  act(() => screen.getByTestId('recite-note-popup').props.onAccessibilityEscape());
  expect(onClose).toHaveBeenCalledTimes(2);
});

it('closing, it fades with the sentence still there, taking no touch, and is gone by a timer', () => {
  const view = render(popup(true));
  view.rerender(popup(false, { note: null }));
  expect(screen.getByText(NOTE.text)).toBeTruthy();
  expect(view.UNSAFE_getAllByType(View).some((v) => v.props.pointerEvents === 'none')).toBe(true);
  act(() => jest.advanceTimersByTime(NOTE_FADE_MS));
  expect(view.toJSON()).toBeNull();
});

it('opened again while it fades, it stays', () => {
  const view = render(popup(true));
  view.rerender(popup(false));
  act(() => jest.advanceTimersByTime(NOTE_FADE_MS / 2));
  view.rerender(popup(true));
  act(() => jest.advanceTimersByTime(NOTE_FADE_MS * 2));
  expect(screen.getByText(NOTE.text)).toBeTruthy();
});

// Its room at the largest text: the screen less the gutters (10 each side), the padding (14 each side), the dot and its gap.
describe.each([
  ['an iPhone SE', 375, 667],
  ['a 320 pt phone', 320, 568],
])('on %s at the largest text', (_, width, height) => {
  const room = width - 20 - 28 - 19;
  const size = 15 * NOTE_MAX_SCALE;

  it('no word is wider than the card, and the sentence ends above the bar and under the header', () => {
    const space = textWidth(' ', 'title@17', size / 17);
    const wide = (w: string) => textWidth(w, 'title@17', size / 17); // semibold, a little wider than it is drawn
    let lines = 1;
    let x = 0;
    for (const word of en.bar.amberNote.split(' ')) {
      expect(wide(word)).toBeLessThanOrEqual(room);
      if (x > 0 && x + space + wide(word) > room) {
        lines += 1;
        x = 0;
      }
      x += (x > 0 ? space : 0) + wide(word);
    }
    const tall = lines * 20 * NOTE_MAX_SCALE + 24;
    expect(tall).toBeLessThan(height - 68 - 20 - 48);
  });
});

it('the Arabic sentence is its own, whole', () => {
  render(popup(true, { note: { ...NOTE, text: ar.bar!.amberNote! } }));
  expect(screen.getByText(ar.bar!.amberNote!).props.numberOfLines).toBeUndefined();
});
