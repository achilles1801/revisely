// The phone is asked how large it draws each size, off the screen and once (lib/textScale, WORD-3).
import React from 'react';
import { PixelRatio, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PROBE_WAIT_MS, TextScaleProbe } from '../TextScaleProbe';
import { drawnSize, PROBE_SIZES, setMeasuredTextScale } from '../../lib/textScale';

const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 4, height } } });
// The screen reader is kept off it, so the library is asked for what it hides too.
const line = (size: number) => screen.getByTestId(`text-scale-${size}`, { includeHiddenElements: true });

beforeEach(() => {
  jest.useFakeTimers();
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(2);
  jest.spyOn(PixelRatio, 'get').mockReturnValue(2.625);
});
afterEach(() => {
  setMeasuredTextScale(null);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('[WORD-3] once every size has been drawn, the answer is kept and the app goes on, once', () => {
  const done = jest.fn();
  render(<TextScaleProbe onDone={done} />);
  PROBE_SIZES.forEach((size, i) => {
    expect(done).not.toHaveBeenCalled();
    fireEvent(line(size), 'layout', layout(size + 10));
    if (i === 0) fireEvent(line(size), 'layout', layout(size + 10));
  });
  expect(done).toHaveBeenCalledTimes(1);
  expect(drawnSize(20, 2)).toBe(30);
  act(() => jest.advanceTimersByTime(PROBE_WAIT_MS + 1));
  expect(done).toHaveBeenCalledTimes(1);
  expect(drawnSize(20, 2)).toBe(30);
});

it('[WORD-3] a phone that doesn’t answer doesn’t hold the app: it shows as it did', () => {
  const done = jest.fn();
  render(<TextScaleProbe onDone={done} />);
  fireEvent(line(8), 'layout', layout(16));
  act(() => jest.advanceTimersByTime(PROBE_WAIT_MS - 1));
  expect(done).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(2));
  expect(done).toHaveBeenCalledTimes(1);
  expect(drawnSize(20, 2)).toBe(40);
});

it('[WORD-3] it is off the screen and out of VoiceOver’s and TalkBack’s way, its letters smaller than any line', () => {
  render(<TextScaleProbe onDone={() => undefined} />);
  const root = screen.getByTestId('text-scale-probe', { includeHiddenElements: true });
  expect(root.props).toMatchObject({ pointerEvents: 'none', accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
  expect(root.props.style).toMatchObject({ position: 'absolute', opacity: 0 });
  for (const size of PROBE_SIZES) expect(Object.assign({}, ...[line(size).props.style].flat())).toMatchObject({ fontSize: 1, lineHeight: size });
});
