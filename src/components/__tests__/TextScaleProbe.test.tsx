// The phone is asked how large it draws each size, out of sight (lib/textScale, WORD-3): before the first screen, and again when
// the text size changes while the app runs.
import React from 'react';
import { Dimensions, Platform, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PROBE_WAIT_MS, TextScaleProbe } from '../TextScaleProbe';
import { drawnSize, PROBE_SIZES, setMeasuredTextScale, textScaleKnown, useTextScale, useTextScaleKnown } from '../../lib/textScale';

const textSize = (fontScale: number) => {
  const window = { width: 411, height: 914, scale: 2.625, fontScale };
  Dimensions.set({ window, screen: window });
};
const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 4, height } } });
// The screen reader is kept off it, so the library is asked for what it hides too.
const line = (size: number) => screen.getByTestId(`text-scale-${size}`, { includeHiddenElements: true });
const answer = (add: number) => PROBE_SIZES.forEach((size) => fireEvent(line(size), 'layout', layout(size + add)));

beforeEach(() => {
  jest.useFakeTimers();
  jest.replaceProperty(Platform, 'OS', 'android');
  textSize(1);
  setMeasuredTextScale(null);
  textSize(2);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('[WORD-3] once every size has been drawn, the answer is kept', () => {
  render(<TextScaleProbe />);
  PROBE_SIZES.forEach((size, i) => {
    expect(textScaleKnown()).toBe(false);
    fireEvent(line(size), 'layout', layout(size + 10));
    if (i === 0) fireEvent(line(size), 'layout', layout(size + 10));
  });
  expect(textScaleKnown()).toBe(true);
  expect(drawnSize(20, 2)).toBe(30);
  act(() => jest.advanceTimersByTime(PROBE_WAIT_MS + 1));
  expect(drawnSize(20, 2)).toBe(30);
});

it('[WORD-3] a phone that doesn’t answer doesn’t hold the app: it shows as it did', () => {
  render(<TextScaleProbe />);
  fireEvent(line(8), 'layout', layout(16));
  act(() => jest.advanceTimersByTime(PROBE_WAIT_MS - 1));
  expect(textScaleKnown()).toBe(false);
  act(() => jest.advanceTimersByTime(2));
  expect(textScaleKnown()).toBe(true);
  expect(drawnSize(20, 2)).toBe(40);
});

it('[WORD-3] it is out of sight and out of VoiceOver’s and TalkBack’s way, its letters smaller than any line', () => {
  render(<TextScaleProbe />);
  const root = screen.getByTestId('text-scale-probe', { includeHiddenElements: true });
  expect(root.props).toMatchObject({ pointerEvents: 'none', accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
  expect(root.props.style).toMatchObject({ position: 'absolute', opacity: 0 });
  for (const size of PROBE_SIZES) expect(Object.assign({}, ...[line(size).props.style].flat())).toMatchObject({ fontSize: 1, lineHeight: size });
});

it('[WORD-3] another text size while the app runs is asked about then, and what is drawn is drawn again with the answer', () => {
  let drawn = 0;
  function Screen() {
    const known = useTextScaleKnown();
    useTextScale();
    drawn += 1;
    return known ? <Text>{drawnSize(20, Dimensions.get('window').fontScale)}</Text> : <TextScaleProbe />;
  }
  render(<Screen />);
  answer(10);
  expect(screen.getByText('30')).toBeTruthy();
  act(() => textSize(1.5));
  // Not the old answer, at a size it wasn't given for.
  expect(screen.queryByText('30')).toBeNull();
  answer(6);
  expect(screen.getByText('26')).toBeTruthy();
  // Back to normal: nothing to ask.
  act(() => textSize(1));
  expect(screen.getByText('20')).toBeTruthy();
  expect(drawn).toBeGreaterThan(3);
});
